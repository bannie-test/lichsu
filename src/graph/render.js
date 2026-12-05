// Vẽ đồ thị lên canvas 2D. Bước 3: kiểu Obsidian — chấm tròn theo màu loại, cạnh mảnh,
// nhãn hiện dần khi phóng to, rê chuột thì làm mờ phần không liên quan.
import { TYPES } from '../lib/types.js';

const INK = '74 44 32';
const SON = '168 67 46';
const PAGE = '239 226 198';

const LABEL_FONT = { overview: 19, period: 16, dynasty: 12.5, ruler: 11 };
/** Cỡ nhãn (đơn vị thế giới): thời kỳ lớn > giai đoạn con / triều đại > vua chúa > còn lại. */
export const labelSize = (d) => (d.type === 'period' && d.depth > 1 ? 12.5 : (LABEL_FONT[d.type] ?? 10.5));
const isMajor = (n) => n.type === 'overview' || (n.type === 'period' && n.depth === 1);
/**
 * Ngưỡng hiện nhãn theo cỡ chữ "tự nhiên" (cỡ thế giới × mức phóng): nhãn tổng quan và thời kỳ
 * lớn luôn được vẽ ≥ 11px nên hiện rõ từ rất sớm; nhãn khác chỉ hiện khi đã đủ lớn để đọc.
 */
const labelFade = (n) => (isMajor(n) ? [2.5, 4.5] : [6.5, 10.5]);
/**
 * Cỡ chữ thật sự trên màn hình (px): nhãn khung xương không nhỏ hơn mức đọc được khi nhìn toàn
 * cảnh, và không nhãn nào phình quá to khi phóng gần — chữ luôn vẽ sắc nét ở toạ độ màn hình.
 */
export const labelScreenSize = (n, k) => {
  const min = n.type === 'overview' ? 13 : isMajor(n) ? 11 : 0;
  const max = n.type === 'overview' ? 24 : n.type === 'period' ? 19 : 16;
  return Math.min(max, Math.max(min, n.font * k));
};
const labelWeight = (type) => (type === 'overview' || type === 'period' ? 500 : 400);

export const smoothstep = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/**
 * Chia nhãn thành 1–3 dòng cân nhau (đo bằng font của chính nhãn, ở cỡ chữ thế giới) và lưu
 * sẵn trên node cùng bề rộng từng dòng. Không mở đầu dòng bằng dấu gạch nối "–".
 */
function labelLines(ctx, n) {
  if (n._lines) return n._lines;
  const words = n.data.title.split(' ');
  const max = n.font * 12;
  const W = (from, to) => ctx.measureText(words.slice(from, to).join(' ')).width;
  const canBreak = (i) => !/^[–-]$/.test(words[i]);
  let cuts = [];
  if (words.length > 1 && W(0) > max) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      if (!canBreak(i)) continue;
      const w = Math.max(W(0, i), W(i));
      if (w < best) [best, cuts] = [w, [i]];
    }
    if (best > max * 1.25 && words.length > 2) {
      best = Infinity;
      for (let i = 1; i < words.length - 1; i++) {
        for (let j = i + 1; j < words.length; j++) {
          if (!canBreak(i) || !canBreak(j)) continue;
          const w = Math.max(W(0, i), W(i, j), W(j));
          if (w < best) [best, cuts] = [w, [i, j]];
        }
      }
    }
  }
  const edges = [0, ...cuts, words.length];
  const lines = edges.slice(1).map((e, i) => words.slice(edges[i], e).join(' '));
  n._lines = lines;
  n._widths = lines.map((l) => ctx.measureText(l).width);
  return lines;
}

const fontOf = (n, px = n.font) => `${labelWeight(n.type)} ${px}px Alegreya, Georgia, serif`;

/**
 * @param s.view  { width, height, dpr, transform }
 * @param s.focus { id, neighbors:Set, t (0..1), strength }
 */
export function drawGraph(ctx, s) {
  const { width, height, dpr, transform: tr } = s.view;
  const k = tr.k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tr.x, dpr * tr.y);

  // khung nhìn trong toạ độ thế giới (để bỏ qua phần ngoài màn hình)
  const x0 = -tr.x / k - 60;
  const y0 = -tr.y / k - 60;
  const x1 = (width - tr.x) / k + 60;
  const y1 = (height - tr.y) / k + 60;
  const inView = (n) => n.x > x0 - n.r && n.x < x1 + n.r && n.y > y0 - n.r && n.y < y1 + n.r;

  const { id: fid, neighbors, t: ft, strength } = s.focus;
  const lit = (id) => !fid || id === fid || neighbors.has(id);
  const dim = (id) => (lit(id) ? 1 : 1 - 0.8 * ft * strength);

  // —— cạnh
  ctx.lineCap = 'round';
  for (const l of s.links) {
    const a = l.source;
    const b = l.target;
    if (a.hidden || b.hidden) continue;
    if ((a.x < x0 && b.x < x0) || (a.x > x1 && b.x > x1) || (a.y < y0 && b.y < y0) || (a.y > y1 && b.y > y1)) continue;
    const on = fid && (a.id === fid || b.id === fid);
    const base = l.kind === 'parent' ? 0.36 : l.kind === 'seq' ? 0.3 : 0.15;
    const alpha = on ? base + (0.85 - base) * ft : base * Math.min(dim(a.id), dim(b.id));
    ctx.strokeStyle = on ? `rgb(${SON} / ${alpha})` : `rgb(${INK} / ${alpha})`;
    ctx.lineWidth = Math.max(l.kind === 'ref' ? 0.8 : 1.15, 0.6 / k) * (on ? 1 + 0.6 * ft : 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // —— node: vẽ node mờ trước, node được chiếu sáng sau
  const order = [];
  const front = [];
  for (const n of s.nodes) {
    if (n.hidden || !inView(n)) continue;
    (lit(n.id) && fid ? front : order).push(n);
  }
  order.push(...front);
  for (const n of order) {
    const a = dim(n.id);
    const r = n.r * (n.id === s.hover ? 1.15 : 1);
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fillStyle = TYPES[n.type].color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.7 / k);
    ctx.strokeStyle = `rgb(${INK} / 0.55)`;
    ctx.stroke();
    if (n.id === s.selected) {
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 3.5, 0, Math.PI * 2);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = `rgb(${SON})`;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // —— nhãn: hiện dần theo cỡ chữ trên màn hình; node đang chú ý luôn có nhãn.
  // Vẽ ở toạ độ màn hình để chữ luôn sắc và giữ cỡ trong khoảng dễ đọc. Nhãn quan trọng đặt
  // trước; nhãn sau mà đè lên nhãn đã đặt thì thử lật lên trên node, không được thì bỏ qua.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  const cands = [];
  for (const n of order) {
    const [lo, hi] = labelFade(n);
    let a = smoothstep(lo, hi, n.font * k) * dim(n.id);
    if (fid && lit(n.id)) a = Math.max(a, ft * (n.id === fid ? 1 : 0.9));
    const forced = n.id === s.selected || n.id === s.hover;
    if (forced) a = Math.max(a, n.id === s.selected ? 1 : ft);
    if (a < 0.03) continue;
    cands.push({ n, a, prio: forced ? 0 : fid && lit(n.id) ? 1 : 2 });
  }
  cands.sort(
    (p, q) =>
      p.prio - q.prio ||
      TYPES[p.n.type].rank - TYPES[q.n.type].rank ||
      p.n.depth - q.n.depth ||
      q.n.degree - p.n.degree,
  );
  const placed = [];
  const free = (b) => !placed.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]);
  for (const { n, a, prio } of cands) {
    ctx.font = fontOf(n);
    const lines = labelLines(ctx, n);
    const px = labelScreenSize(n, k);
    const w = (Math.max(...n._widths) * px) / n.font;
    const lh = px * 1.12;
    const h = lines.length * lh;
    const x = tr.x + n.x * k;
    const cy = tr.y + n.y * k;
    const rr = n.r * (n.id === s.hover ? 1.15 : 1) * k;
    let top = cy + rr + 3;
    let box = [x - w / 2 - 3, top, x + w / 2 + 3, top + h];
    if (!free(box)) {
      const up = cy - rr - 3 - h;
      const alt = [box[0], up, box[2], up + h];
      if (free(alt)) [top, box] = [up, alt];
      else if (prio > 0) continue;
    }
    placed.push(box);
    ctx.font = fontOf(n, px);
    ctx.lineWidth = px * 0.3;
    let y = top;
    for (const line of lines) {
      ctx.strokeStyle = `rgb(${PAGE} / ${0.85 * a})`;
      ctx.strokeText(line, x, y);
      ctx.fillStyle = n.id === s.selected ? `rgb(${SON} / ${a})` : `rgb(${INK} / ${a})`;
      ctx.fillText(line, x, y);
      y += lh;
    }
  }
}
