// Thang thời gian cho bố cục "Dòng thời gian" và thanh "Đến năm".
// Lịch sử Việt Nam trải từ khoảng 400.000 TCN đến 1975: một trục tuyến tính sẽ dồn gần hết các
// trang sử vào mép phải. Thang ở đây chia trục theo chuỗi các thời kỳ lớn nối tiếp nhau; mỗi
// thời kỳ được bề rộng theo số trang sử bên trong (có mức tối thiểu để nhãn đọc được). Trong một
// thời kỳ, năm chạy tuyến tính — riêng thời kỳ dài hàng chục nghìn năm (tiền sử) dùng thang log
// theo "số năm trước mốc cuối" để các nền văn hoá cổ không dồn vào một điểm.
// Hàm thuần, không đụng DOM — dùng chung cho đồ thị, thanh thời gian và kiểm thử.
import { MAX_YEAR } from './types.js';
import { formatYear } from './text.js';

export const yearOf = (n) => n.start ?? n.year ?? null;
const LOG_SPAN = 5000; // thời kỳ dài hơn thế này thì dùng thang log bên trong

/**
 * Tên ngắn cho dải thời kỳ: trường `short` trong ghi chú (vd. "Lý – Trần – Hồ"); không có thì tên
 * gốc nếu đủ ngắn, rồi đến tên khác đầu tiên đủ ngắn, cuối cùng là tên ngắn nhất trong số đó.
 */
export function shortTitle(n, max = 20) {
  if (n.short) return n.short;
  if (n.title.length <= max) return n.title;
  const aliases = n.aliases || [];
  return aliases.find((a) => a.length <= max) ?? [n.title, ...aliases].reduce((a, b) => (b.length < a.length ? b : a));
}

/** Chuỗi các thời kỳ lớn nối tiếp nhau (theo liên kết kế tục prev → next), từ thời kỳ sớm nhất. */
export function mainChain(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const tops = nodes.filter((n) => n.type === 'period' && n.depth === 1 && yearOf(n) != null).sort((a, b) => yearOf(a) - yearOf(b));
  const head = tops.find((n) => !n.prev && n.next) ?? tops[0];
  const chain = [];
  for (let n = head; n && !chain.includes(n); n = byId.get(n.next)) chain.push(n);
  return chain;
}

/**
 * @param nodes  danh sách node (đủ trường type, depth, start, end, year, prev, next, aliases)
 * @returns {
 *   pos(year) → 0..1, year(p) → năm, anchors, bands[{id,title,short,start,end,p0,p1}],
 *   parallel[…] (thời kỳ lớn chạy song song, vd. các quốc gia cổ phương Nam), ticks(minGap)
 * }
 */
export function createTimeScale(nodes, { minShare = 0.035, exponent = 0.8 } = {}) {
  const chain = mainChain(nodes);
  const years = nodes.map(yearOf).filter((y) => y != null);
  const first = Math.min(...years, chain.length ? yearOf(chain[0]) : MAX_YEAR - 1);
  const last = MAX_YEAR; // nhiệm kỳ kéo qua năm 1975 được cắt ở mép phải trục

  // mốc: đầu mỗi thời kỳ trong chuỗi + cuối trục; luôn tăng ngặt
  const anchors = [first];
  for (const n of chain.slice(1)) if (yearOf(n) > anchors.at(-1) && yearOf(n) < last) anchors.push(yearOf(n));
  anchors.push(last);
  // đoạn log: t = 1 − ln(1 + (b − y)/c) / ln(1 + (b − a)/c), c = 1/1000 độ dài đoạn — giãn đều
  // các mốc 300.000, 30.000, 3.000 năm trước, không dồn hết vào sát mép cuối
  const segs = anchors.slice(0, -1).map((a, i) => {
    const b = anchors[i + 1];
    return { a, b, log: b - a > LOG_SPAN, c: Math.max(1, (b - a) / 1000) };
  });

  // bề rộng mỗi đoạn theo số trang sử bên trong
  const counts = segs.map(() => 0);
  for (const y of years) {
    let i = segs.findIndex((s) => y >= s.a && y < s.b);
    if (i < 0) i = segs.length - 1;
    counts[i]++;
  }
  let share = counts.map((c) => Math.pow(2 + c, exponent));
  const norm = () => {
    const total = share.reduce((s, w) => s + w, 0);
    share = share.map((w) => w / total);
  };
  norm();
  for (let pass = 0; pass < 4; pass++) {
    share = share.map((w) => Math.max(w, minShare));
    norm();
  }
  const cum = [0];
  for (const w of share) cum.push(cum.at(-1) + w);

  function pos(year) {
    if (year == null || Number.isNaN(year)) return null;
    if (year <= anchors[0]) return 0;
    if (year >= last) return 1;
    let i = 0;
    while (i < segs.length - 1 && year >= segs[i].b) i++;
    const { a, b, log, c } = segs[i];
    const t = log ? 1 - Math.log1p((b - year) / c) / Math.log1p((b - a) / c) : (year - a) / (b - a);
    return cum[i] + share[i] * t;
  }

  /** Ngược lại của pos: vị trí 0..1 → năm (làm tròn; thời tiền sử lấy 3 chữ số có nghĩa). */
  function year(p) {
    if (p <= 0) return anchors[0];
    if (p >= 1) return last;
    let i = 0;
    while (i < segs.length - 1 && p >= cum[i + 1]) i++;
    const { a, b, log, c } = segs[i];
    const t = (p - cum[i]) / share[i];
    let y = log ? b - c * Math.expm1((1 - t) * Math.log1p((b - a) / c)) : a + t * (b - a);
    if (Math.abs(y) >= 10000) {
      const mag = Math.pow(10, Math.floor(Math.log10(Math.abs(y))) - 2);
      y = Math.round(y / mag) * mag;
    }
    return Math.min(last, Math.max(anchors[0], Math.round(y)));
  }

  const bands = chain.map((n, i) => {
    const start = i === 0 ? anchors[0] : yearOf(n);
    const end = i + 1 < chain.length ? yearOf(chain[i + 1]) : last;
    return { id: n.id, title: n.title, short: shortTitle(n), start, end, p0: pos(start), p1: pos(end) };
  });
  const inChain = new Set(chain.map((n) => n.id));
  const parallel = nodes
    .filter((n) => n.type === 'period' && n.depth === 1 && !inChain.has(n.id) && yearOf(n) != null)
    .map((n) => ({ id: n.id, title: n.title, short: shortTitle(n), start: yearOf(n), end: n.end ?? yearOf(n), p0: pos(yearOf(n)), p1: pos(n.end ?? yearOf(n)) }));

  const NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const PREHISTORY = [-300000, -100000, -50000, -30000, -20000, -10000, -5000, -3000, -2000, -1000];

  /**
   * Vạch chia trục: các mốc thời kỳ (vạch chính) rồi các năm tròn trong từng thời kỳ, sao cho hai
   * vạch cạnh nhau cách ít nhất `minGap` (đơn vị 0..1 của trục).
   */
  function ticks(minGap = 0.04) {
    const out = anchors.map((y) => ({ year: y, p: pos(y), major: true }));
    const candidates = [];
    segs.forEach((s, i) => {
      if (s.log) {
        for (const y of PREHISTORY) if (y > s.a && y < s.b) candidates.push(y);
        return;
      }
      const span = s.b - s.a;
      const step = NICE.find((st) => (share[i] * st) / span >= minGap);
      if (!step) return;
      for (let y = Math.ceil(s.a / step) * step; y < s.b; y += step) if (y > s.a) candidates.push(y);
    });
    // vạch chính trước; vạch phụ chỉ thêm nếu không chen vào vạch đã có
    const kept = [];
    for (const t of out.sort((x, y) => x.p - y.p)) if (!kept.some((k) => Math.abs(k.p - t.p) < minGap)) kept.push(t);
    for (const y of candidates) {
      const p = pos(y);
      if (!kept.some((k) => Math.abs(k.p - p) < minGap)) kept.push({ year: y, p, major: false });
    }
    return kept.sort((x, y) => x.p - y.p).map((t) => ({ ...t, label: formatYear(t.year) }));
  }

  return { pos, year, anchors, first: anchors[0], last, bands, parallel, ticks, shares: share };
}
