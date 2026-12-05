// Tìm kiếm ghi chú — không phân biệt dấu ("tran hung dao" khớp "Trần Hưng Đạo"), theo tên,
// tên khác (aliases), nhiều từ, tóm tắt; gõ một năm ("1288", "179 TCN") để xem những gì đang
// diễn ra năm đó. Hàm thuần, không đụng DOM — dùng chung cho giao diện và kiểm thử.
import { fold } from './text.js';
import { TYPES } from './types.js';

/**
 * Bỏ dấu từng ký tự, giữ nguyên độ dài để vị trí khớp trên chuỗi gập trùng với chuỗi gốc (dạng
 * NFC — trình dựng dữ liệu đã chuẩn hoá mọi tên và nội dung về NFC).
 */
export function foldKeep(s) {
  return [...String(s ?? '').normalize('NFC')]
    .map((c) => {
      const f = fold(c);
      return f.length === 1 ? f : (f[0] ?? ' ');
    })
    .join('');
}

/** "1288" → 1288 · "179 TCN" / "179 tcn" / "-179" → -179 · "năm 938" → 938; không phải năm → null. */
export function parseYear(q) {
  const m = /^(?:nam\s+)?(-?)(\d{1,6})\s*(tcn)?$/.exec(fold(q).trim().replace(/\./g, ''));
  if (!m) return null;
  const y = Number(m[2]);
  return m[1] || m[3] ? -y : y;
}

const isWordStart = (s, i) => i === 0 || s[i - 1] === ' ' || s[i - 1] === '-' || s[i - 1] === '–';

/**
 * Vị trí khớp của `fq` trong `s`, ưu tiên đầu một từ ("an" khớp "An Dương Vương" chứ không phải
 * giữa "Trần"); khớp giữa từ chỉ tính khi đã gõ từ 3 ký tự. Không khớp → -1.
 */
function findAt(s, fq) {
  let mid = -1;
  for (let i = s.indexOf(fq); i >= 0; i = s.indexOf(fq, i + 1)) {
    if (isWordStart(s, i)) return i;
    if (mid < 0 && fq.length >= 3) mid = i;
  }
  return mid;
}

/**
 * Các đoạn [đầu, cuối) của `text` khớp với `q` để tô sáng: cả cụm nếu có, không thì từng từ
 * (ưu tiên đầu từ). Vị trí tính trên chính `text` (NFC).
 */
export function matchRanges(text, q) {
  const ft = foldKeep(text);
  const fq = fold(q).trim().replace(/\s+/g, ' ');
  if (!fq) return [];
  const whole = findAt(ft, fq);
  if (whole >= 0) return [[whole, whole + fq.length]];
  const out = [];
  for (const w of new Set(fq.split(' '))) {
    const i = findAt(ft, w);
    if (i >= 0) out.push([i, i + w.length]);
  }
  out.sort((a, b) => a[0] - b[0]);
  // gộp các đoạn chồng nhau
  return out.reduce((acc, r) => {
    const last = acc.at(-1);
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else acc.push([...r]);
    return acc;
  }, []);
}

const inSpan = (n, y) => {
  const a = n.start ?? n.year;
  const b = n.end ?? n.year ?? a;
  return a != null && a <= y && y <= (b ?? a);
};

/**
 * @returns { query(q, {limit}) → [{ n, score, hit }] } — hit.field: 'title' | 'alias' | 'words' |
 *          'summary' | 'year'; với 'title' có start/end trên tên gốc; 'alias' có text; 'summary' có
 *          snippet {before, match, after}.
 */
export function createSearch(nodes) {
  const docs = nodes.map((n) => {
    const title = foldKeep(n.title);
    const aliases = (n.aliases || []).map((a) => ({ raw: a, f: fold(a) }));
    return {
      n,
      title,
      aliases,
      // các từ của tên và tên khác — để khớp nhiều từ không liền nhau theo đầu từ
      words: [title, ...aliases.map((a) => a.f)].join(' ').split(/[\s–-]+/).filter(Boolean),
      summaryRaw: n.summary || '',
      summary: foldKeep(n.summary || ''),
    };
  });

  const rankOf = (n) => TYPES[n.type]?.rank ?? 9;
  const timeOf = (n) => n.start ?? n.year ?? -Infinity;

  function byYear(y, limit) {
    return docs
      .filter((d) => d.n.type !== 'overview' && inSpan(d.n, y))
      .map((d) => {
        const span = (d.n.end ?? d.n.start ?? y) - (d.n.start ?? y);
        return { n: d.n, score: 100 - Math.min(90, Math.log10(1 + Math.max(0, span)) * 20), hit: { field: 'year', year: y } };
      })
      .sort((a, b) => b.score - a.score || rankOf(a.n) - rankOf(b.n) || timeOf(a.n) - timeOf(b.n))
      .slice(0, limit);
  }

  function query(q, { limit = 50 } = {}) {
    const raw = String(q ?? '').trim();
    if (!raw) return [];
    const year = parseYear(raw);
    if (year != null) return byYear(year, limit);

    const fq = fold(raw).replace(/\s+/g, ' ');
    const words = fq.split(' ').filter(Boolean);
    const out = [];
    for (const d of docs) {
      let score = 0;
      let hit = null;
      const i = findAt(d.title, fq);
      if (i >= 0) {
        score = d.title === fq ? 100 : i === 0 ? 85 : isWordStart(d.title, i) ? 70 : 45;
        hit = { field: 'title', start: i, end: i + fq.length };
      } else {
        let best = null;
        for (const a of d.aliases) {
          const j = findAt(a.f, fq);
          if (j < 0) continue;
          const sc = a.f === fq ? 75 : j === 0 ? 60 : isWordStart(a.f, j) ? 50 : 40;
          if (!best || sc > best.sc) best = { a, sc };
        }
        if (best) {
          score = best.sc;
          hit = { field: 'alias', text: best.a.raw };
        } else if (words.length > 1 && words.every((w) => d.words.some((x) => x.startsWith(w)))) {
          score = 35;
          hit = { field: 'words' };
        } else if (fq.length >= 3) {
          const j = d.summary.indexOf(fq);
          if (j >= 0) {
            score = 15;
            const from = Math.max(0, d.summaryRaw.lastIndexOf(' ', Math.max(0, j - 28)) + 1);
            const to = d.summaryRaw.indexOf(' ', Math.min(d.summaryRaw.length, j + fq.length + 36));
            const end = to < 0 ? d.summaryRaw.length : to;
            hit = {
              field: 'summary',
              snippet: {
                before: (from > 0 ? '…' : '') + d.summaryRaw.slice(from, j),
                match: d.summaryRaw.slice(j, j + fq.length),
                after: d.summaryRaw.slice(j + fq.length, end) + (end < d.summaryRaw.length ? '…' : ''),
              },
            };
          }
        }
      }
      if (score) out.push({ n: d.n, score, hit });
    }
    out.sort((a, b) => b.score - a.score || rankOf(a.n) - rankOf(b.n) || timeOf(a.n) - timeOf(b.n));
    return out.slice(0, limit);
  }

  return { query };
}
