// Hàm xử lý chữ dùng chung cho trình dựng dữ liệu (Node) và trình duyệt — không đụng DOM.

/** Bỏ dấu tiếng Việt + chữ thường: "Trần Hưng Đạo" → "tran hung dao". Dùng cho tìm kiếm. */
export function fold(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Slug cho URL: "Trận Bạch Đằng năm 938" → "tran-bach-dang-nam-938". */
export function slugify(s) {
  return fold(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const nf = new Intl.NumberFormat('vi-VN');

/** Năm âm là trước Công nguyên: -257 → "257 TCN"; -28000 → "28.000 TCN". */
export function formatYear(y) {
  if (y == null || Number.isNaN(y)) return '';
  if (y < 0) return `${nf.format(-y)} TCN`;
  return y >= 10000 ? nf.format(y) : String(y);
}

/** Khoảng năm: (1279, 1293) → "1279 – 1293"; (-257, -179) → "257 – 179 TCN"; (-179, 938) → "179 TCN – 938". */
export function formatRange(start, end, { approx = false } = {}) {
  const pre = approx ? 'khoảng ' : '';
  if (start == null && end == null) return '';
  if (start == null) return `${pre}? – ${formatYear(end)}`;
  if (end == null || end === start) return pre + formatYear(start);
  if (start < 0 && end < 0) return `${pre}${nf.format(-start)} – ${nf.format(-end)} TCN`;
  return `${pre}${formatYear(start)} – ${formatYear(end)}`;
}

/** [[Đích]] · [[Đích|Nhãn]] · [[Đích#Mục|Nhãn]] — cú pháp liên kết của Obsidian. */
export const WIKILINK_RE = /\[\[([^\]|#]+)(#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;

export function parseWikilinks(text) {
  const out = [];
  for (const m of String(text).matchAll(WIKILINK_RE)) {
    out.push({ target: m[1].trim(), heading: m[2] ? m[2].slice(1) : null, label: (m[3] || m[1]).trim() });
  }
  return out;
}

/** Thay [[Đích|Nhãn]] bằng chữ thuần "Nhãn" (dùng cho tóm tắt). */
export function stripWikilinks(text) {
  return String(text).replace(WIKILINK_RE, (_, t, h, l) => (l || t).trim());
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
