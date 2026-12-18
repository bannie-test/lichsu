#!/usr/bin/env node
/**
 * Dựng dữ liệu: vault/ (Obsidian) → public/data/graph.json (chỉ mục) + public/data/notes/<id>.json (thân bài)
 *               Natural Earth → public/data/basemap.json (nền cho hộp bản đồ)
 *   node scripts/build-data.mjs [--quiet] [--allow-errors]
 * Thất bại (exit 1) nếu vault có lỗi cấu trúc: liên kết hỏng, thiếu cha, kiểu sai...
 */
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { readVault, buildGraph } from './lib/vault.mjs';
import { buildBasemap } from './lib/basemap.mjs';
import { TYPES, TYPE_ORDER, MAX_YEAR } from '../src/lib/types.js';

const args = new Set(process.argv.slice(2));
const quiet = args.has('--quiet');

const notes = await readVault('vault');
const { nodes, links, errors, warnings } = buildGraph(notes);

for (const n of nodes) if (n.image && !existsSync(`public/${n.image.src}`)) errors.push(`${n.file}: không thấy tệp ảnh public/${n.image.src}`);

if (errors.length) {
  console.error(`✗ Vault có ${errors.length} lỗi:\n  - ` + errors.join('\n  - '));
  if (!args.has('--allow-errors')) process.exit(1);
}
if (warnings.length && !quiet) console.warn(`! ${warnings.length} cảnh báo niên đại:\n  - ` + warnings.join('\n  - '));

const years = nodes.map((n) => n.year).filter((y) => y != null);
const graph = {
  meta: {
    title: 'Sơ đồ Lịch sử Việt Nam',
    built: new Date().toISOString(),
    nodes: nodes.length,
    links: links.length,
    range: [Math.min(...years), Math.max(...years, MAX_YEAR)],
  },
  // chỉ mục nhẹ: thân bài (html) và danh sách nguồn của từng ghi chú tách ra tệp riêng
  // data/notes/<id>.json, chỉ tải khi mở (hoặc tải trước khi rê chuột) — trang mở nhanh hơn nhiều
  nodes: nodes.map(({ html, sources, ...rest }) => ({ ...rest, nsrc: sources?.length || 0 })),
  links,
};

await mkdir('public/data', { recursive: true });
await rm('public/data/notes', { recursive: true, force: true });
await mkdir('public/data/notes', { recursive: true });
await Promise.all(nodes.map((n) => writeFile(`public/data/notes/${n.id}.json`, JSON.stringify({ html: n.html, sources: n.sources || [] }))));
await writeFile('public/data/graph.json', JSON.stringify(graph));
const basemap = await buildBasemap();
await writeFile('public/data/basemap.json', JSON.stringify(basemap));

if (!quiet) {
  const count = Object.fromEntries(TYPE_ORDER.map((t) => [TYPES[t].label, nodes.filter((n) => n.type === t).length]));
  const kinds = links.reduce((a, l) => ((a[l.kind] = (a[l.kind] || 0) + 1), a), {});
  console.log(`✓ public/data/graph.json — ${nodes.length} node, ${links.length} cạnh, ${(JSON.stringify(graph).length / 1024).toFixed(0)} KB (+ ${nodes.length} tệp data/notes/*.json)`, kinds);
  console.table(count);
  const located = nodes.filter((n) => n.loc).length;
  console.log(`✓ public/data/basemap.json — ${basemap.width}×${basemap.height}, ${(JSON.stringify(basemap).length / 1024).toFixed(0)} KB · ${located}/${nodes.length} ghi chú có toạ độ`);
}
