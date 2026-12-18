// Bước 10 — chú thích nguồn kiểu Obsidian ([^khóa] trong bài, "[^khóa]: …" cuối bài), vị trí (where/loc),
// liên kết ra ngoài, bảng số liệu. Dùng ghi chú giả lập + kiểm tra cả hai ghi chú mẫu trong vault thật.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVault, buildGraph, splitFootnotes } from '../../scripts/lib/vault.mjs';
import { TYPES } from '../../src/lib/types.js';

const note = (title, data, body = 'Một đoạn tóm tắt đủ dài để qua kiểm tra.') => ({
  file: `${TYPES[data.type]?.folder ? TYPES[data.type].folder + '/' : ''}${title}.md`,
  title,
  data,
  body,
});
const base = () => [
  note('Gốc', { type: 'overview' }),
  note('Thời A', { type: 'period', parent: '[[Gốc]]', start: 1000, end: 1100 }),
  note('Nhà B', { type: 'dynasty', parent: '[[Thời A]]', start: 1010, end: 1090 }),
  note('Sách C', { type: 'work', parent: '[[Nhà B]]', start: 1050 }),
];
const build = (...extra) => buildGraph([...base(), ...extra]);
const get = (r, id) => r.nodes.find((n) => n.id === id);

test('splitFootnotes: tách định nghĩa nguồn (kể cả dòng nối tiếp thụt lề) khỏi thân bài', () => {
  const { text, defs, dupes } = splitFootnotes(
    ['Đoạn đầu[^a].', '', 'Đoạn hai[^b].', '', '[^a]: Nguồn A,', '  dòng hai của A.', '[^b]: Nguồn B.', 'Dòng thường sau đó.'].join('\n'),
  );
  assert.equal(text, 'Đoạn đầu[^a].\n\nĐoạn hai[^b].\n\nDòng thường sau đó.');
  assert.deepEqual([...defs], [
    ['a', 'Nguồn A, dòng hai của A.'],
    ['b', 'Nguồn B.'],
  ]);
  assert.deepEqual(dupes, []);
  assert.deepEqual(splitFootnotes('x\n[^a]: 1\n[^a]: 2').dupes, ['a']);
});

test('đánh số nguồn theo lần trích dẫn đầu tiên; trích lại dùng lại số cũ', () => {
  const r = build(
    note(
      'Vua D',
      { type: 'ruler', parent: '[[Nhà B]]', start: 1020, end: 1030 },
      'Vua D lên ngôi năm 1020[^sau], dời đô năm 1025[^truoc] và mất năm 1030[^sau].\n\n[^truoc]: Sách thứ nhất.\n[^sau]: Sách thứ hai.',
    ),
  );
  assert.deepEqual(r.errors, []);
  const n = get(r, 'vua-d');
  assert.deepEqual(n.sources, ['Sách thứ hai.', 'Sách thứ nhất.']);
  const nums = [...n.html.matchAll(/data-fn="(\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(nums, ['1', '2', '1']);
  assert.match(n.html, /<sup class="fn"><a class="fn-ref" href="#\/n\/vua-d" data-fn="1" aria-label="Nguồn 1">1<\/a><\/sup>/);
  // tóm tắt không chứa dấu trích dẫn
  assert.equal(n.summary, 'Vua D lên ngôi năm 1020, dời đô năm 1025 và mất năm 1030.');
});

test('bắt lỗi chú thích: trích dẫn chưa có nguồn, nguồn không được dùng, nguồn trống, nguồn trùng', () => {
  const r = build(
    note('Vua E', { type: 'ruler', parent: '[[Nhà B]]', start: 1020, end: 1030 }, 'Một đoạn tóm tắt đủ dài[^thieu].\n\n[^thua]: Không ai trích.'),
    note('Vua F', { type: 'ruler', parent: '[[Nhà B]]', start: 1031, end: 1040 }, 'Một đoạn tóm tắt đủ dài[^rong][^lap].\n\n[^rong]:\n[^lap]: 1\n[^lap]: 2'),
  );
  const all = r.errors.join('\n');
  assert.match(all, /Vua E\.md: trích dẫn \[\^thieu\] chưa có dòng nguồn/);
  assert.match(all, /Vua E\.md: nguồn \[\^thua\] không được trích dẫn/);
  assert.match(all, /Vua F\.md: nguồn \[\^rong\] để trống/);
  assert.match(all, /Vua F\.md: nguồn \[\^lap\] được định nghĩa hai lần/);
});

test('wikilink trong nguồn bấm được nhưng không thành cạnh đồ thị; nguồn web mở thẻ mới', () => {
  const r = build(
    note(
      'Vua G',
      { type: 'ruler', parent: '[[Nhà B]]', start: 1020, end: 1030 },
      'Vua G được chép trong sử[^c][^web].\n\n[^c]: *[[Sách C]]*, quyển 2.\n[^web]: Báo X, [bao.vn/bai-1](https://bao.vn/bai-1).',
    ),
  );
  assert.deepEqual(r.errors, []);
  const n = get(r, 'vua-g');
  assert.match(n.sources[0], /^<em><a class="wikilink" href="#\/n\/sach-c" data-id="sach-c">Sách C<\/a><\/em>, quyển 2\.$/);
  assert.ok(!n.refs.includes('sach-c'), 'nguồn không tạo cạnh tham chiếu');
  assert.ok(!r.links.some((l) => l.kind === 'ref' && [l.source, l.target].includes('sach-c')));
  assert.match(
    n.sources[1],
    /<a class="ext" href="https:\/\/bao\.vn\/bai-1" target="_blank" rel="noopener noreferrer">bao\.vn\/bai-1<span class="visually-hidden"> \(mở trong thẻ mới\)<\/span><\/a>/,
  );
});

test('vị trí: where / where_label / loc được xuất; loc sai hoặc thiếu where là lỗi', () => {
  const ok = build(
    note('Trận H', { type: 'battle', parent: '[[Thời A]]', start: 1050, where: 'Sông Như Nguyệt', loc: [21.2345678, 105.98765] }),
    note('Nhà I', { type: 'dynasty', parent: '[[Thời A]]', start: 1010, end: 1020, where: 'Hoa Lư', where_label: 'Đóng đô' }),
  );
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(get(ok, 'tran-h').loc, [21.235, 105.988]);
  assert.equal(get(ok, 'tran-h').where, 'Sông Như Nguyệt');
  assert.equal(get(ok, 'nha-i').whereLabel, 'Đóng đô');
  assert.equal(get(ok, 'nha-i').loc, undefined);

  const bad = build(
    note('Trận J', { type: 'battle', parent: '[[Thời A]]', start: 1050, where: 'X', loc: [105.9, 21.2] }),
    note('Trận K', { type: 'battle', parent: '[[Thời A]]', start: 1051, where: 'X', loc: '21,105' }),
    note('Trận L', { type: 'battle', parent: '[[Thời A]]', start: 1052, loc: [21, 105] }),
  );
  const all = bad.errors.join('\n');
  assert.match(all, /Trận J\.md: loc phải là \[vĩ độ, kinh độ\]/);
  assert.match(all, /Trận K\.md: loc phải là/);
  assert.match(all, /Trận L\.md: có loc thì cần where/);
});

test('bài viết: "## Mục" thành h3 (tên ghi chú đã là h2), bảng được bọc vùng cuộn có nhãn', () => {
  const r = build(
    note(
      'Vua M',
      { type: 'ruler', parent: '[[Nhà B]]', start: 1020, end: 1030 },
      'Một đoạn tóm tắt đủ dài để qua kiểm tra.\n\n## Niên biểu\n\n| Năm | Việc |\n|---|---|\n| 1020 | Lên ngôi |',
    ),
  );
  const { html } = get(r, 'vua-m');
  assert.match(html, /<h3>Niên biểu<\/h3>/);
  assert.match(html, /<div class="prose__table" role="region" tabindex="0" aria-label="Bảng số liệu"><table>[\s\S]*<\/table><\/div>/);
});

// —— Hai ghi chú mẫu trong vault thật
const real = buildGraph(await readVault('vault'));
const byId = new Map(real.nodes.map((n) => [n.id, n]));

test('ghi chú mẫu "Hùng Vương": kinh đô, toạ độ, bảng 18 đời, đủ nguồn', () => {
  const n = byId.get('hung-vuong');
  assert.equal(n.whereLabel, 'Kinh đô');
  assert.match(n.where, /Phong Châu/);
  assert.deepEqual(n.loc, [21.32, 105.4]);
  assert.ok(n.sources.length >= 10, `chỉ có ${n.sources.length} nguồn`);
  assert.match(n.sources[0], /Đại Việt sử ký toàn thư/);
  // bảng 18 đời: đủ 18 hàng, cộng lại đúng 2.622 năm như Toàn thư
  const rows = [...n.html.matchAll(/<tr>\s*<td align="right">(\d+)<\/td>\s*<td>([^<]+)<\/td>\s*<td>(\d+) – (\d+)<\/td>/g)];
  assert.equal(rows.length, 18);
  assert.deepEqual(rows.map((m) => Number(m[1])), Array.from({ length: 18 }, (_, i) => i + 1));
  const years = rows.reduce((s, m) => s + (Number(m[3]) - Number(m[4]) + 1), 0);
  assert.equal(years, 2622);
  for (let i = 1; i < rows.length; i++) assert.equal(Number(rows[i][3]), Number(rows[i - 1][4]) - 1, 'các đời nối liền nhau');
  assert.match(n.html, /<h3>Những điểm chưa được khẳng định<\/h3>/);
});

test('ghi chú mẫu "Chiến tranh cục bộ": tính chất, mục đích, cách đánh, số liệu có nguồn', () => {
  const n = byId.get('chong-chien-luoc-chien-tranh-cuc-bo-1965-1968');
  for (const h of ['Tính chất và mục đích của Mỹ', 'Cách đánh của quân dân miền Nam', 'Tội ác chiến tranh', 'Lưu ý về số liệu'])
    assert.match(n.html, new RegExp(`<h3>${h}</h3>`));
  assert.match(n.html, /3\.243 máy bay/);
  assert.ok(n.sources.length >= 10);
  // mọi số trích dẫn trong bài đều trỏ tới một nguồn có thật
  const max = Math.max(...[...n.html.matchAll(/data-fn="(\d+)"/g)].map((m) => Number(m[1])));
  assert.equal(max, n.sources.length);
  assert.ok(n.sources.some((s) => /class="ext"/.test(s)), 'có nguồn web bấm được');
});

test('ảnh ghi chú: image + alt + credit được xuất; thiếu alt/credit hoặc đường dẫn lạ là lỗi', () => {
  const ok = build(
    note('Người M', {
      type: 'person', parent: '[[Nhà B]]', start: 1020,
      image: 'images/nguoi-m.jpg', image_alt: 'Chân dung người M', image_caption: 'Người M', image_credit: 'Ảnh tư liệu',
    }),
  );
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(get(ok, 'nguoi-m').image, { src: 'images/nguoi-m.jpg', alt: 'Chân dung người M', caption: 'Người M', credit: 'Ảnh tư liệu' });

  const bad = build(
    note('Người N', { type: 'person', parent: '[[Nhà B]]', start: 1021, image: 'images/n.jpg' }),
    note('Người O', { type: 'person', parent: '[[Nhà B]]', start: 1022, image: 'https://x.vn/o.jpg', image_alt: 'O', image_credit: 'X' }),
  );
  assert.equal(bad.errors.filter((e) => /image_alt/.test(e)).length, 1);
  assert.equal(bad.errors.filter((e) => /image_credit/.test(e)).length, 1);
  assert.equal(bad.errors.filter((e) => /image phải là/.test(e)).length, 1);
  assert.equal(get(bad, 'nguoi-o').image, undefined);
});

test('vault thật: ảnh của Lý Thường Kiệt và Hồ Chí Minh có tệp, mô tả và nguồn', async () => {
  const { existsSync } = await import('node:fs');
  const r = buildGraph(await readVault('vault'));
  for (const id of ['ly-thuong-kiet', 'ho-chi-minh']) {
    const im = get(r, id).image;
    assert.ok(im && im.alt && im.credit, id);
    assert.ok(existsSync(`public/${im.src}`), im.src);
  }
});
