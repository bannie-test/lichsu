// Đọc vault Obsidian (thư mục markdown + frontmatter YAML + [[wikilink]])
// và dựng thành đồ thị node/cạnh cho trang web.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { Marked } from 'marked';
import { slugify, stripWikilinks, escapeHtml, WIKILINK_RE } from '../../src/lib/text.js';
import { TYPES, PARENT_RULES, MAX_YEAR } from '../../src/lib/types.js';

const IMAGE_RE = /^images\/[a-z0-9-]+\.(jpe?g|png|webp)$/;

// Ký tự Obsidian không cho phép trong tên tệp
const FORBIDDEN = /[*"\\/<>:|?#^[\]]/;
const marked = new Marked({ gfm: true, breaks: false });
marked.use({
  renderer: {
    // trong tấm ghi chú, tên ghi chú đã là h2 → "## Mục" của bài viết thành h3, "### …" thành h4
    heading({ tokens, depth }) {
      const level = Math.min(6, depth + 1);
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
    // liên kết ra ngoài (nguồn web): mở thẻ mới, không mang theo trang hiện tại (noopener), báo trước
    // cho trình đọc màn hình. Liên kết nội bộ ([[wikilink]]) đã thành HTML trước khi tới đây.
    link({ href, title, tokens }) {
      if (!/^https?:\/\//i.test(href)) return false;
      const t = title ? ` title="${escapeHtml(title)}"` : '';
      return (
        `<a class="ext" href="${escapeHtml(href)}"${t} target="_blank" rel="noopener noreferrer">` +
        `${this.parser.parseInline(tokens)}<span class="visually-hidden"> (mở trong thẻ mới)</span></a>`
      );
    },
  },
});

// Bảng số liệu: bọc trong vùng cuộn ngang (tấm ghi chú hẹp) — vùng cuộn phải nhận được focus
// bàn phím để người không dùng chuột vẫn cuộn được.
const wrapTables = (html) =>
  html
    .replace(/<table>/g, '<div class="prose__table" role="region" tabindex="0" aria-label="Bảng số liệu"><table>')
    .replace(/<\/table>/g, '</table></div>');

// —— Chú thích nguồn kiểu Obsidian ——
// Trong bài:      … năm 938[^toanthu].
// Cuối bài:       [^toanthu]: Ngô Sĩ Liên…, *Đại Việt sử ký toàn thư*, Bản kỷ, quyển 1.
// Định nghĩa có thể dài nhiều dòng: các dòng sau thụt vào ≥ 2 dấu cách (hoặc tab).
// Số thứ tự [1], [2]… đánh theo lần trích dẫn đầu tiên trong bài.
const FN_DEF = /^\[\^([^\]\s]+)\]:[ \t]?(.*)$/;
export const FN_REF = /\[\^([^\]\s]+)\]/g;

/** Tách các định nghĩa chú thích khỏi thân bài: { text, defs: Map(id → văn bản), dupes }. */
export function splitFootnotes(body) {
  const defs = new Map();
  const dupes = [];
  const keep = [];
  let cur = null;
  for (const line of String(body).split('\n')) {
    const m = FN_DEF.exec(line);
    if (m) {
      cur = m[1];
      if (defs.has(cur)) dupes.push(cur);
      defs.set(cur, m[2].trim());
      continue;
    }
    if (cur && /^( {2,}|\t)\S/.test(line)) {
      defs.set(cur, `${defs.get(cur)} ${line.trim()}`.trim());
      continue;
    }
    cur = null;
    keep.push(line);
  }
  return { text: keep.join('\n').trim(), defs, dupes };
}

// Toạ độ: [vĩ độ, kinh độ] (độ thập phân, như Google Maps). Kiểm tra cả việc đảo nhầm thứ tự.
const validLoc = (v) =>
  Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) && Math.abs(v[0]) <= 75 && Math.abs(v[1]) <= 180;

async function walk(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue; // bỏ qua .obsidian
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(p)));
    else if (ent.name.endsWith('.md')) out.push(p);
  }
  return out.sort();
}

/** Đọc mọi ghi chú: { file, title, data (frontmatter), body }. */
export async function readVault(dir) {
  const files = await walk(dir);
  const notes = [];
  for (const file of files) {
    // chuẩn hoá Unicode NFC: tên tệp trên macOS thường ở dạng tổ hợp (NFD) — "ầ" thành "a" + dấu —
    // làm lệch so khớp [[liên kết]] và vị trí tô sáng khi tìm kiếm
    const raw = (await readFile(file, 'utf8')).normalize('NFC');
    const { data, content } = matter(raw);
    notes.push({
      file: path.relative(dir, file).split(path.sep).join('/').normalize('NFC'),
      title: path.basename(file, '.md').normalize('NFC'),
      data: data || {},
      body: content.trim(),
    });
  }
  return notes;
}

const isInt = (v) => Number.isInteger(v);
const linkTarget = (v) => {
  const m = /^\s*\[\[([^\]|#]+)/.exec(String(v ?? ''));
  return (m ? m[1] : String(v ?? '')).trim();
};

/** Năm neo trên dòng thời gian: `year` nếu có; danh nhân ≈ năm sinh + 35; còn lại = năm bắt đầu. */
export function anchorYear(type, start, end, year) {
  if (isInt(year)) return year;
  if (!isInt(start)) return isInt(end) ? end : null;
  if (type === 'person') return isInt(end) ? Math.min(start + 35, end) : start + 35;
  return start;
}

/**
 * Dựng đồ thị. Trả về { nodes, links, errors, warnings }.
 * errors: dữ liệu sai cấu trúc (thiếu cha, liên kết hỏng, kiểu sai...) — build thất bại.
 * warnings: dữ liệu đáng ngờ về niên đại (con nằm ngoài khoảng năm của cha) — test sẽ bắt.
 */
export function buildGraph(notes) {
  const errors = [];
  const warnings = [];
  const byTitle = new Map();
  const bySlug = new Map();
  const lower = new Map();

  for (const n of notes) {
    if (FORBIDDEN.test(n.title)) errors.push(`${n.file}: tên tệp chứa ký tự Obsidian không cho phép`);
    const lk = n.title.toLowerCase();
    if (lower.has(lk)) errors.push(`Trùng tiêu đề (không phân biệt hoa thường): "${n.title}" và "${lower.get(lk)}"`);
    lower.set(lk, n.title);
    byTitle.set(n.title, n);
    // slug lấy từ tiêu đề (bỏ dấu); khi hai tiêu đề chỉ khác dấu thanh (Lê Hiến Tông / Lê Hiển Tông)
    // thì ghi chú phải tự đặt `slug:` trong frontmatter để URL không trùng.
    const custom = n.data.slug;
    n.id = custom != null ? String(custom).trim() : slugify(n.title);
    if (custom != null && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(n.id))
      errors.push(`${n.file}: slug "${n.id}" chỉ được gồm a-z, 0-9 và dấu gạch nối`);
    if (!n.id) errors.push(`${n.file}: không tạo được slug`);
    if (bySlug.has(n.id)) errors.push(`Trùng slug "${n.id}": "${n.title}" và "${bySlug.get(n.id).title}" — đặt \`slug:\` riêng trong frontmatter`);
    bySlug.set(n.id, n);
  }

  // —— 1. Trường cơ bản, cha, năm
  for (const n of notes) {
    const d = n.data;
    n.type = d.type;
    if (!TYPES[n.type]) {
      errors.push(`${n.file}: type không hợp lệ "${d.type}"`);
      continue;
    }
    const folder = TYPES[n.type].folder;
    const dir = path.posix.dirname(n.file);
    if ((folder || '.') !== dir) errors.push(`${n.file}: loại "${n.type}" phải nằm trong thư mục "${folder || '(gốc)'}"`);

    n.parentNote = null;
    if (d.parent) {
      const t = linkTarget(d.parent);
      n.parentNote = byTitle.get(t) || null;
      if (!n.parentNote) errors.push(`${n.file}: parent không tồn tại [[${t}]]`);
      else if (!PARENT_RULES[n.type].includes(n.parentNote.data.type))
        errors.push(`${n.file}: "${n.type}" không thể là con của "${n.parentNote.data.type}" (${n.parentNote.title})`);
    } else if (n.type !== 'overview') errors.push(`${n.file}: thiếu parent`);

    for (const k of ['start', 'end', 'year']) {
      if (d[k] != null && !isInt(d[k])) errors.push(`${n.file}: "${k}" phải là số nguyên (năm âm = TCN), đang là ${JSON.stringify(d[k])}`);
    }
    n.start = isInt(d.start) ? d.start : null;
    n.end = isInt(d.end) ? d.end : n.start;
    if (n.start != null && n.end != null && n.end < n.start) errors.push(`${n.file}: end (${n.end}) < start (${n.start})`);
    n.year = anchorYear(n.type, n.start, isInt(d.end) ? d.end : null, d.year);
    if (n.type !== 'overview' && n.year == null) errors.push(`${n.file}: cần ít nhất start hoặc year`);
    if (n.year != null && n.year > MAX_YEAR) errors.push(`${n.file}: năm mốc ${n.year} vượt phạm vi (≤ ${MAX_YEAR})`);
    if (['period', 'dynasty', 'ruler'].includes(n.type) && n.start == null)
      errors.push(`${n.file}: ${TYPES[n.type].label} cần có start/end`);
  }

  // —— 2. Chuỗi cha không vòng lặp, độ sâu, thời kỳ gốc (era)
  for (const n of notes) {
    if (!TYPES[n.type]) continue;
    const seen = new Set();
    let p = n;
    let depth = 0;
    let era = null;
    while (p.parentNote) {
      if (seen.has(p)) {
        errors.push(`${n.file}: vòng lặp parent`);
        break;
      }
      seen.add(p);
      if (p.parentNote.type === 'overview') era = p;
      p = p.parentNote;
      depth++;
    }
    n.depth = depth;
    n.era = n.type === 'overview' ? null : (era || n).id;
  }

  // —— 3. Niên đại con phải khớp với cha (cảnh báo dữ liệu)
  const TOL = { ruler: 1, dynasty: 2, event: 3, battle: 3, place: 400, culture: 200, person: 15, work: 40, period: 50 };
  for (const n of notes) {
    const p = n.parentNote;
    if (!p || p.type === 'overview' || p.start == null || n.year == null) continue;
    const tol = TOL[n.type] ?? 10;
    const lo = p.start - tol;
    const hi = (p.end ?? p.start) + tol;
    const val = n.type === 'ruler' ? n.start : n.year;
    if (val < lo || val > hi) warnings.push(`${n.title}: năm ${val} nằm ngoài khoảng của cha "${p.title}" (${p.start}–${p.end})`);
  }

  // —— 4. Nội dung: wikilink → HTML, chú thích nguồn, tóm tắt, liên kết tham chiếu
  for (const n of notes) {
    if (!TYPES[n.type]) continue;
    const refs = new Set();
    // countRef = false: liên kết trong mục nguồn (vd. tới [[Đại Việt sử ký toàn thư]]) vẫn bấm
    // được nhưng không thành cạnh đồ thị — nếu không, cuốn sử được trích nhiều nhất sẽ thành
    // "trung tâm" giả của cả đồ thị.
    const linkify = (md, countRef) =>
      md.replace(WIKILINK_RE, (raw, target, heading, label) => {
        const t = byTitle.get(target.trim());
        const text = escapeHtml((label || target).trim());
        if (!t) {
          errors.push(`${n.file}: liên kết hỏng [[${target.trim()}]]`);
          return `<span class="wikilink is-missing">${text}</span>`;
        }
        if (countRef && t !== n) refs.add(t.id);
        return `<a class="wikilink" href="#/n/${t.id}" data-id="${t.id}">${text}</a>`;
      });

    const { text, defs, dupes } = splitFootnotes(n.body);
    for (const d of dupes) errors.push(`${n.file}: nguồn [^${d}] được định nghĩa hai lần`);
    const order = new Map(); // id chú thích → số thứ tự
    const md = linkify(text, true).replace(FN_REF, (raw, id) => {
      if (!defs.has(id)) {
        errors.push(`${n.file}: trích dẫn [^${id}] chưa có dòng nguồn tương ứng`);
        return '';
      }
      if (!order.has(id)) order.set(id, order.size + 1);
      const k = order.get(id);
      return `<sup class="fn"><a class="fn-ref" href="#/n/${n.id}" data-fn="${k}" aria-label="Nguồn ${k}">${k}</a></sup>`;
    });
    for (const [id, def] of defs) {
      if (!order.has(id)) errors.push(`${n.file}: nguồn [^${id}] không được trích dẫn ở đâu trong bài`);
      if (!def) errors.push(`${n.file}: nguồn [^${id}] để trống`);
    }
    n.html = wrapTables(marked.parse(md).trim());
    n.sources = [...order.keys()].map((id) => marked.parseInline(linkify(defs.get(id), false)).trim());

    const para = text.split(/\n\s*\n/).find((p) => {
      const s = p.trim();
      return s && !/^([-*>#|]|\d+\.)/.test(s);
    });
    n.summary = para ? stripWikilinks(para).replace(FN_REF, '').replace(/\s+/g, ' ').trim() : '';
    if (n.summary.length < 20) errors.push(`${n.file}: thiếu đoạn tóm tắt (đoạn văn đầu tiên)`);
    n.refs = [...refs];

    // vị trí: `where` (chữ) + `loc` ([vĩ độ, kinh độ]) để đặt lên bản đồ
    const d = n.data;
    if (d.loc != null && !validLoc(d.loc)) errors.push(`${n.file}: loc phải là [vĩ độ, kinh độ], đang là ${JSON.stringify(d.loc)}`);
    if (d.loc != null && !d.where) errors.push(`${n.file}: có loc thì cần where (tên nơi chốn)`);
    // ảnh trong ghi chú: tệp trong public/images/, bắt buộc có mô tả (alt) và nguồn ảnh (credit)
    if (d.image != null) {
      if (!IMAGE_RE.test(String(d.image))) errors.push(`${n.file}: image phải là images/<tên>.jpg|png|webp, đang là ${JSON.stringify(d.image)}`);
      if (!d.image_alt) errors.push(`${n.file}: có image thì cần image_alt (mô tả ảnh)`);
      if (!d.image_credit) errors.push(`${n.file}: có image thì cần image_credit (nguồn ảnh)`);
    }
  }

  // —— 5. Cạnh: cha-con, kế tiếp (vua nối ngôi / thời kỳ nối nhau), tham chiếu
  const valid = notes.filter((n) => TYPES[n.type]);
  const links = [];
  const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const seen = new Map();
  const RANK = { parent: 3, seq: 2, ref: 1 };
  const addLink = (source, target, kind) => {
    if (source === target) return;
    const k = pairKey(source, target);
    const prev = seen.get(k);
    if (prev) {
      if (RANK[kind] > RANK[prev.kind]) Object.assign(prev, { source, target, kind });
      return;
    }
    const l = { source, target, kind };
    seen.set(k, l);
    links.push(l);
  };
  for (const n of valid) if (n.parentNote) addLink(n.id, n.parentNote.id, 'parent');

  const chain = (list) => {
    list.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title, 'vi'));
    for (let i = 1; i < list.length; i++) {
      addLink(list[i - 1].id, list[i].id, 'seq');
      list[i - 1].next = list[i].id;
      list[i].prev = list[i - 1].id;
    }
  };
  const rulersBy = new Map();
  for (const n of valid) {
    if (n.type === 'ruler' && n.parentNote) {
      if (!rulersBy.has(n.parentNote.id)) rulersBy.set(n.parentNote.id, []);
      rulersBy.get(n.parentNote.id).push(n);
    }
  }
  rulersBy.forEach(chain);
  chain(valid.filter((n) => n.type === 'period' && n.parentNote?.type === 'overview' && !n.data.parallel));

  for (const n of valid) for (const r of n.refs) addLink(n.id, r, 'ref');

  // —— 6. Xuất node gọn
  const nodes = valid.map((n) => {
    const d = n.data;
    const node = {
      id: n.id,
      title: n.title,
      type: n.type,
      parent: n.parentNote ? n.parentNote.id : null,
      era: n.era,
      depth: n.depth,
      start: n.start,
      end: n.end,
      year: n.year,
      summary: n.summary,
      html: n.html,
      refs: n.refs,
      file: n.file,
    };
    if (d.approx) node.approx = true;
    if (d.parallel) node.parallel = true;
    if (d.date) node.date = String(d.date);
    if (d.role) node.role = String(d.role);
    if (Array.isArray(d.aliases) && d.aliases.length) node.aliases = d.aliases.map(String);
    if (d.short) node.short = String(d.short).normalize('NFC');
    if (Array.isArray(d.tags) && d.tags.length) node.tags = d.tags.map(String);
    if (n.sources.length) node.sources = n.sources;
    if (d.where) node.where = String(d.where).normalize('NFC');
    if (d.where_label) node.whereLabel = String(d.where_label).normalize('NFC');
    if (d.image && IMAGE_RE.test(String(d.image)))
      node.image = {
        src: String(d.image),
        alt: String(d.image_alt || '').normalize('NFC'),
        ...(d.image_caption ? { caption: String(d.image_caption).normalize('NFC') } : {}),
        credit: String(d.image_credit || '').normalize('NFC'),
        ...(d.image_href ? { href: String(d.image_href) } : {}),
      };
    if (validLoc(d.loc)) node.loc = d.loc.map((x) => Math.round(x * 1000) / 1000);
    if (n.prev) node.prev = n.prev;
    if (n.next) node.next = n.next;
    return node;
  });

  return { nodes, links, errors, warnings };
}
