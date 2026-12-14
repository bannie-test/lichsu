// Vẽ đồ thị lên canvas 2D theo phong cách giấy thủ công (papercraft).
//  · Nền: hoa văn mặt trống đồng in chìm — ngôi sao 14 cánh ở tâm, các vành răng lược đồng tâm.
//  · Cạnh: nét mực hơi cong như vẽ tay; quan hệ nối tiếp (vua trước → vua sau, thời kỳ trước →
//    thời kỳ sau) là đường chỉ khâu; liên kết tham chiếu là hàng chấm mảnh.
//  · Node: mảnh giấy cắt theo hình của loại — bóng đổ ấm hai lớp, mặt giấy màu có vân sợi,
//    mép mực, vệt sáng lõi giấy ở mép cắt trên-trái, và một lớp giấy nhỏ chồng bên trong.
//  · Rê chuột: mảnh giấy được "nhấc lên" (bóng dài ra, mặt giấy nhích lên). Node đang chọn có
//    vòng mực son vẽ tay. Phần không liên quan in chìm (blind print, alpha ≈ 0.3).
//  · Nhãn: tổng quan và thời kỳ lớn có thẻ giấy nhỏ; các nhãn khác là chữ mực viền màu giấy.
import { TYPES } from '../lib/types.js';
import { SHAPES } from '../lib/shapes.js';
import { fibreCanvas } from '../paper/fibre.js';
import { hashString } from '../paper/rng.js';
import { formatYear } from '../lib/text.js';

const INK = '74 44 32';
const SON = '168 67 46';
const PAGE = '239 226 198';
const CORE = '251 246 234';
const SHADE = '74 44 34';
const TAU = Math.PI * 2;

/** Các vành hoa văn của mặt trống (bội số của bán kính vòng thời kỳ). */
export const DRUM_BANDS = [0.62, 1.3, 2.05, 2.75];

// —————————————————————————— cỡ chữ, cỡ node

const LABEL_FONT = { overview: 19, period: 16, dynasty: 12.5, ruler: 11 };
/** Cỡ nhãn (đơn vị thế giới): thời kỳ lớn > giai đoạn con / triều đại > vua chúa > còn lại. */
export const labelSize = (d) => (d.type === 'period' && d.depth > 1 ? 12.5 : (LABEL_FONT[d.type] ?? 10.5));
export const isMajor = (n) => n.type === 'overview' || (n.type === 'period' && n.depth === 1);
/**
 * Ngưỡng hiện nhãn theo cỡ chữ "tự nhiên" (cỡ thế giới × mức phóng): nhãn tổng quan và thời kỳ
 * lớn luôn được vẽ ≥ 11px nên hiện rõ từ rất sớm; nhãn khác chỉ hiện khi đã đủ lớn để đọc.
 */
const labelFade = (n, bias = 0) => {
  // "mật độ nhãn" trong cài đặt: mỗi nấc dịch ngưỡng theo hệ số 2^(−bias/3) — nấc dương hiện nhãn
  // sớm hơn khi thu nhỏ, nấc âm chỉ hiện khi phóng gần
  const f = 2 ** (-bias / 3);
  const [lo, hi] = isMajor(n) ? [2.5, 4.5] : [6.5, 10.5];
  return [lo * f, hi * f];
};
/**
 * Cỡ chữ thật sự trên màn hình (px): nhãn khung xương không nhỏ hơn mức đọc được khi nhìn toàn
 * cảnh, và không nhãn nào phình quá to khi phóng gần — chữ luôn vẽ sắc nét ở toạ độ màn hình.
 */
export const labelScreenSize = (n, k, bias = 0) => {
  // khi người dùng tăng "mật độ nhãn", nhãn hiện sớm hơn nhưng không nhỏ quá mức đọc được
  const min = n.type === 'overview' ? 13 : isMajor(n) ? 11 : bias > 0 ? 9.5 : 0;
  const max = n.type === 'overview' ? 24 : n.type === 'period' ? 19 : 16;
  return Math.min(max, Math.max(min, n.font * k));
};
const labelWeight = (type) => (type === 'overview' || type === 'period' ? 500 : 400);
const fontOf = (n, px = n.font) => `${labelWeight(n.type)} ${px}px Alegreya, Georgia, serif`;

/**
 * Bán kính hiển thị (px): theo mức phóng, nhưng node khung xương không nhỏ hơn mức nhận ra hình;
 * `scale` = "cỡ node" trong cài đặt (chỉ đổi cách vẽ, không đổi bố cục).
 */
const MIN_R = { overview: 13, period: 7, dynasty: 5, ruler: 4 };
export const displayRadius = (n, k, scale = 1) =>
  Math.max(n.r * k, n.type === 'period' && n.depth > 1 ? 5.5 : (MIN_R[n.type] ?? 3.6)) * scale;

export const smoothstep = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// —————————————————————————— tài nguyên vẽ (tạo một lần)

let P = null;
/** Path2D đơn vị cho từng hình + lớp giấy nhỏ chồng bên trong mỗi hình. */
function paths() {
  if (P) return P;
  const unit = Object.fromEntries(Object.entries(SHAPES).map(([k, d]) => [k, new Path2D(d)]));
  const circle = (r, cx = 0, cy = 0) => {
    const p = new Path2D();
    p.arc(cx, cy, r, 0, TAU);
    return p;
  };
  const scaled = (p, s, deg = 0) => {
    const q = new Path2D();
    q.addPath(p, new DOMMatrix().rotate(deg).scale(s));
    return q;
  };
  const lines = (...segs) => {
    const p = new Path2D();
    for (const [x1, y1, x2, y2] of segs) {
      p.moveTo(x1, y1);
      p.lineTo(x2, y2);
    }
    return p;
  };
  // [path, cách vẽ] — tô = mảnh giấy dán chồng; nét = đường cắt/in trên mặt giấy
  const inner = {
    compass: [scaled(unit.compass, 0.5, 22.5), 'fill'],
    sun: [circle(0.42), 'fill'],
    octagon: [scaled(unit.octagon, 0.6), 'stroke'],
    scallop: [circle(0.34), 'fill'],
    medal: [circle(0.6), 'stroke'],
    diamond: [scaled(unit.diamond, 0.42), 'fill'],
    star4: [circle(0.26), 'fill'],
    hexagon: [scaled(unit.hexagon, 0.55), 'stroke'],
    scroll: [lines([-0.48, -0.18, 0.48, -0.18], [-0.48, 0.16, 0.26, 0.16]), 'stroke'],
    pin: [circle(0.3, 0, -0.24), 'fill'],
  };
  P = { unit, inner };
  return P;
}

const patterns = new WeakMap();
/** Vân sợi giấy dạng pattern, neo theo toạ độ màn hình (256px như vân giấy của trang). */
function fibrePattern(ctx) {
  if (!patterns.has(ctx)) {
    let p = null;
    try {
      p = ctx.createPattern(fibreCanvas(13, 0.9), 'repeat');
      p?.setTransform(new DOMMatrix().scale(0.5));
    } catch {
      p = null;
    }
    patterns.set(ctx, p);
  }
  return patterns.get(ctx);
}

// —————————————————————————— nền: mặt trống đồng in chìm

function drawDrum(ctx, { ring, sx, sy }, k) {
  ctx.lineWidth = 1 / k;
  // ngôi sao 14 cánh ở tâm mặt trống
  ctx.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = -Math.PI / 2 + (i / 28) * TAU;
    const r = (i % 2 ? 0.16 : 0.44) * ring;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * sx, Math.sin(a) * r * sy);
  }
  ctx.closePath();
  ctx.fillStyle = `rgb(${INK} / 0.045)`;
  ctx.fill();
  ctx.strokeStyle = `rgb(${INK} / 0.1)`;
  ctx.stroke();
  // các vành: hai đường chỉ, giữa là hàng vạch răng lược
  for (const f of DRUM_BANDS) {
    const r = f * ring;
    const w = 0.028 * ring;
    ctx.beginPath();
    for (const rr of [r - w, r + w]) {
      ctx.moveTo(rr * sx, 0);
      ctx.ellipse(0, 0, rr * sx, rr * sy, 0, 0, TAU);
    }
    ctx.strokeStyle = `rgb(${INK} / 0.085)`;
    ctx.stroke();
    const n = Math.round((TAU * r) / 13);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.moveTo(c * (r - w * 0.55) * sx, s * (r - w * 0.55) * sy);
      ctx.lineTo(c * (r + w * 0.55) * sx, s * (r + w * 0.55) * sy);
    }
    ctx.strokeStyle = `rgb(${INK} / 0.06)`;
    ctx.stroke();
  }
}

// —————————————————————————— nền: dòng thời gian

/**
 * Nền bố cục dòng thời gian (toạ độ thế giới): các thời kỳ lớn là những dải dọc đậm nhạt xen
 * kẽ, ngăn bằng nét đứt; các làn ngăn bằng hàng chấm như đường kẻ sổ.
 */
function drawTimeBands(ctx, d, k) {
  const { y0, y1, bands, lanes } = d;
  ctx.fillStyle = `rgb(${INK} / 0.035)`;
  bands.forEach((b, i) => i % 2 && ctx.fillRect(b.x0, y0, b.x1 - b.x0, y1 - y0));
  ctx.lineWidth = 1 / k;
  ctx.strokeStyle = `rgb(${INK} / 0.16)`;
  ctx.setLineDash([5 / k, 5 / k]);
  ctx.beginPath();
  for (const b of bands.slice(1)) {
    ctx.moveTo(b.x0, y0);
    ctx.lineTo(b.x0, y1);
  }
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5 / k;
  ctx.strokeStyle = `rgb(${INK} / 0.2)`;
  ctx.setLineDash([0.1 / k, 6 / k]);
  ctx.beginPath();
  const xa = bands[0]?.x0 ?? -d.width / 2;
  const xb = bands.at(-1)?.x1 ?? d.width / 2;
  lanes.forEach((l, i) => {
    if (!i) return;
    const y = (lanes[i - 1].y1 + l.y0) / 2;
    ctx.moveTo(xa, y);
    ctx.lineTo(xb, y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Phần dòng thời gian vẽ ở toạ độ màn hình: vạch "Đến năm", tên làn bên trái, trục năm dưới đáy. */
function drawTimeOverlay(ctx, d, s, pattern) {
  const { width, height, transform: tr } = s.view;
  const k = tr.k;
  const sx = (x) => tr.x + x * k;
  const sy = (y) => tr.y + y * k;
  ctx.textBaseline = 'top';

  // vạch "Đến năm": nét son chấm gạch dọc suốt các làn, thẻ năm ở đầu trên
  if (s.cap != null) {
    const x = sx(d.xOf(s.cap));
    if (x > -20 && x < width + 20) {
      const top = Math.max(sy(d.y0), 70);
      ctx.strokeStyle = `rgb(${SON} / 0.75)`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, Math.min(sy(d.y1), height - 34));
      ctx.stroke();
      ctx.setLineDash([]);
      const text = formatYear(s.cap);
      ctx.font = 'italic 500 13px Alegreya, Georgia, serif';
      const w = ctx.measureText(text).width + 12;
      drawPlaque(ctx, x - w / 2, top - 20, w, 19, pattern);
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgb(${SON})`;
      ctx.fillText(text, x, top - 17);
    }
  }

  // tên làn: nhãn giấy nhỏ dán ở mép trái, ngay trên đầu mỗi làn (như tab của sổ ghi chép)
  ctx.textAlign = 'left';
  ctx.font = '500 11.5px "Alegreya SC", Alegreya, Georgia, serif';
  const narrow = width < 600;
  for (const l of d.lanes) {
    const y = sy(l.y0) - 15;
    if (y < (narrow ? 66 : 78) || y > height - (narrow ? 96 : 56)) continue;
    const text = l.label.toUpperCase();
    const w = ctx.measureText(text).width;
    drawPlaque(ctx, 8, y - 3, w + 10, 17, pattern);
    ctx.fillStyle = `rgb(${INK} / 0.72)`;
    ctx.fillText(text, 13, y);
  }

  // trục năm ghim ở đáy khung nhìn: vạch chia + nhãn (mốc thời kỳ đậm hơn). Trục chỉ chạy giữa
  // các cụm nút ở đáy (nút phóng; trên điện thoại thêm nút phát bên trái) để không chữ nào bị che
  const base = height - 30;
  const ax0 = narrow ? 54 : 66;
  const ax1 = width - (narrow ? 60 : 12);
  ctx.strokeStyle = `rgb(${INK} / 0.35)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.max(ax0, sx(d.bands[0]?.x0 ?? 0)), base);
  ctx.lineTo(Math.min(ax1, sx(d.bands.at(-1)?.x1 ?? 0)), base);
  ctx.stroke();
  ctx.textAlign = 'center';
  let lastRight = -Infinity;
  for (const t of d.ticks(k)) {
    const x = sx(t.x);
    if (x < ax0 || x > ax1) continue;
    ctx.beginPath();
    ctx.moveTo(x, base - (t.major ? 6 : 4));
    ctx.lineTo(x, base + (t.major ? 4 : 2));
    ctx.stroke();
    ctx.font = `italic ${t.major ? 500 : 400} ${t.major ? 12.5 : 11.5}px Alegreya, Georgia, serif`;
    const w = ctx.measureText(t.label).width;
    // nhãn sát hai đầu trục được đẩy vào trong (vẫn chạm vạch của mình) thay vì bị bỏ
    const lx = Math.min(ax1 - w / 2, Math.max(ax0 + w / 2, x));
    if (lx - w / 2 < lastRight + 8 || Math.abs(lx - x) > w / 2 - 2) continue;
    lastRight = lx + w / 2;
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgb(${PAGE} / 0.9)`;
    ctx.strokeText(t.label, lx, base + 6);
    ctx.fillStyle = `rgb(${INK} / ${t.major ? 0.85 : 0.65})`;
    ctx.fillText(t.label, lx, base + 6);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgb(${INK} / 0.35)`;
  }
}

// —————————————————————————— nhãn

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

/** Thẻ giấy nhỏ dưới nhãn thời kỳ: bóng, mặt giấy có vân, vệt sáng mép trên-trái, mép mực. */
function drawPlaque(ctx, x0, y0, w, h, pattern) {
  ctx.fillStyle = `rgb(${SHADE} / 0.28)`;
  ctx.fillRect(x0 + 1.2, y0 + 1.8, w, h);
  ctx.fillStyle = `rgb(${PAGE})`;
  ctx.fillRect(x0, y0, w, h);
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(x0, y0, w, h);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgb(${CORE} / 0.9)`;
  ctx.beginPath();
  ctx.moveTo(x0 + 1, y0 + h - 1);
  ctx.lineTo(x0 + 1, y0 + 1);
  ctx.lineTo(x0 + w - 1, y0 + 1);
  ctx.stroke();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = `rgb(${INK} / 0.5)`;
  ctx.strokeRect(x0, y0, w, h);
}

// —————————————————————————— cạnh

/** Độ cong tất định của từng cạnh (±6% độ dài) — nét mực vẽ tay, không thẳng tắp. */
function bendOf(l) {
  if (l._bend === undefined) l._bend = ((hashString(`${l.source.id}>${l.target.id}`) % 1000) / 1000 - 0.5) * 0.12;
  return l._bend;
}

const LINK_STYLE = {
  parent: { alpha: 0.4, px: 1.15, dash: null },
  seq: { alpha: 0.5, px: 1.3, dash: [4.5, 3.5] }, // đường chỉ khâu
  ref: { alpha: 0.26, px: 1.4, dash: [0.1, 4] }, // hàng chấm
};

/**
 * @param s.view   { width, height, dpr, transform }
 * @param s.focus  { id, neighbors:Set, t (0..1), strength }
 * @param s.decor  { ring, sx, sy } — hoa văn mặt trống (bỏ qua nếu không có)
 * @param s.opts   { nodeSize, linkWidth, labels, drum, refs } — bảng cài đặt (tuỳ chọn)
 * Node có thể mang `lift` (0..1, có thể vượt 1 một chút do lò xo) khi được nhấc lên.
 */
export function drawGraph(ctx, s) {
  const { width, height, dpr, transform: tr } = s.view;
  const k = tr.k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tr.x, dpr * tr.y);

  // khung nhìn trong toạ độ thế giới (để bỏ qua phần ngoài màn hình)
  const m = 60 / k;
  const x0 = -tr.x / k - m;
  const y0 = -tr.y / k - m;
  const x1 = (width - tr.x) / k + m;
  const y1 = (height - tr.y) / k + m;
  const inView = (n) => n.x > x0 && n.x < x1 && n.y > y0 && n.y < y1;

  const { id: fid, neighbors, t: ft, strength } = s.focus;
  const lit = (id) => !fid || id === fid || neighbors.has(id);
  const dim = (id) => (lit(id) ? 1 : 1 - 0.7 * ft * strength);
  // khi camera đang chuyển động (s.fast) bỏ vân sợi phủ toàn khung và vệt sáng mép cắt (mỗi node
  // một lần clip) — mắt không kịp thấy khi đang lướt; khung đứng yên vẽ lại đầy đủ
  const pattern = s.fast ? null : fibrePattern(ctx);
  const { unit, inner } = paths();
  const o = s.opts || {};
  const nodeScale = o.nodeSize ?? 1;
  const linkScale = o.linkWidth ?? 1;
  const showRefs = o.refs !== false;

  const timeline = s.decor?.mode === 'time';
  const capX = timeline && s.cap != null ? s.decor.xOf(s.cap) : Infinity;

  // —— nền: mặt trống đồng (mạng lưới) hoặc các dải thời kỳ (dòng thời gian)
  if (timeline) drawTimeBands(ctx, s.decor, k);
  else if (s.decor && o.drum !== false) drawDrum(ctx, s.decor, k);

  // —— cạnh: nét mực cong nhẹ; nối tiếp là chỉ khâu, tham chiếu là hàng chấm. Ở dòng thời gian
  // quan hệ cha – con đã hiện qua làn và năm, nên cạnh chỉ in mờ — rõ lên khi rê chuột / chọn node
  ctx.lineCap = 'round';
  const grow = Math.sqrt(Math.min(1.6, Math.max(0.7, k)));
  const quiet = timeline ? 0.3 : 1;
  for (const l of s.links) {
    const a = l.source;
    const b = l.target;
    if (a.hidden || b.hidden || a.future || b.future || (!showRefs && l.kind === 'ref')) continue;
    if ((a.x < x0 && b.x < x0) || (a.x > x1 && b.x > x1) || (a.y < y0 && b.y < y0) || (a.y > y1 && b.y > y1)) continue;
    const st = LINK_STYLE[l.kind] || LINK_STYLE.ref;
    const on = fid && (a.id === fid || b.id === fid);
    const alpha = on ? st.alpha + (0.9 - st.alpha) * ft : st.alpha * quiet * Math.min(dim(a.id), dim(b.id));
    ctx.strokeStyle = on ? `rgb(${SON} / ${alpha})` : `rgb(${INK} / ${alpha})`;
    ctx.lineWidth = (st.px * linkScale * grow * (on ? 1 + 0.5 * ft : 1)) / k;
    ctx.setLineDash(st.dash ? st.dash.map((d) => d / k) : []);
    const bend = bendOf(l);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2 - (b.y - a.y) * bend, (a.y + b.y) / 2 + (b.x - a.x) * bend, b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // —— node: vẽ node in chìm trước, node được chiếu sáng sau, node đang nhấc lên sau cùng;
  // node "chưa diễn ra" (sau năm Đến năm) chỉ còn nét viền in chìm, không nhãn, không bấm được
  const order = [];
  const front = [];
  const raised = [];
  const ghosts = [];
  for (const n of s.nodes) {
    if (n.hidden || !(inView(n) || (n.span && n.x - n.span / 2 < x1 && n.x + n.span / 2 > x0))) continue;
    if (n.future) ghosts.push(n);
    else if (n.lift > 0.001) raised.push(n);
    else (lit(n.id) && fid ? front : order).push(n);
  }
  order.push(...front, ...raised);

  // dải thời gian (bố cục dòng thời gian): mảnh giấy dài từ năm bắt đầu tới năm kết thúc;
  // phần sau năm "Đến năm" chỉ còn nét viền đứt
  if (timeline) {
    for (const n of [...ghosts, ...order]) {
      if (!n.span) continue;
      const t = TYPES[n.type];
      const h = Math.max(2.6, displayRadius(n, k, nodeScale) * 0.7) / k;
      const a = n.x - n.span / 2;
      const b = n.x + n.span / 2;
      const done = Math.min(b, capX);
      ctx.globalAlpha = n.future ? 1 : dim(n.id);
      if (done > a) {
        ctx.fillStyle = `rgb(${SHADE} / 0.3)`;
        ctx.fillRect(a + 0.8 / k, n.y - h / 2 + 1.2 / k, done - a, h);
        ctx.fillStyle = t.color;
        ctx.globalAlpha *= 0.62;
        ctx.fillRect(a, n.y - h / 2, done - a, h);
        ctx.globalAlpha = n.future ? 1 : dim(n.id);
        ctx.lineWidth = 0.8 / k;
        ctx.strokeStyle = `rgb(${INK} / 0.5)`;
        ctx.strokeRect(a, n.y - h / 2, done - a, h);
      }
      if (b > done) {
        const from = Math.max(a, done);
        ctx.lineWidth = 0.9 / k;
        ctx.strokeStyle = `rgb(${INK} / 0.22)`;
        ctx.setLineDash([3 / k, 3 / k]);
        ctx.strokeRect(from, n.y - h / 2, b - from, h);
        ctx.setLineDash([]);
      }
    }
    ctx.globalAlpha = 1;
  }

  // nét viền in chìm của node chưa diễn ra
  ctx.lineJoin = 'round';
  for (const n of ghosts) {
    if (!inView(n)) continue;
    const rd = displayRadius(n, k, nodeScale);
    ctx.setTransform(dpr * rd, 0, 0, dpr * rd, dpr * (tr.x + n.x * k), dpr * (tr.y + n.y * k));
    ctx.lineWidth = 1 / rd;
    ctx.strokeStyle = `rgb(${INK} / 0.24)`;
    ctx.stroke(unit[TYPES[n.type].shape]);
  }

  // lượt 1: bóng đổ, mặt giấy, lớp giấy chồng
  for (const n of order) {
    const t = TYPES[n.type];
    const lift = n.lift || 0;
    const rd = displayRadius(n, k, nodeScale) * (1 + 0.12 * lift);
    const fx = tr.x + n.x * k - 0.05 * rd * lift;
    const fy = tr.y + n.y * k - 0.1 * rd * lift;
    n._screen = { fx, fy, rd };
    const path = unit[t.shape];
    const sc = dpr * rd;
    const sh = 1 + 1.6 * lift;
    ctx.globalAlpha = dim(n.id);
    // bóng đổ rộng (khuất sáng) rồi bóng tiếp xúc sát mép
    ctx.fillStyle = `rgb(${SHADE} / ${0.12 + 0.06 * lift})`;
    ctx.setTransform(sc, 0, 0, sc, dpr * (fx + (1.4 + 0.2 * rd) * sh), dpr * (fy + (2.2 + 0.3 * rd) * sh));
    ctx.fill(path);
    ctx.fillStyle = `rgb(${SHADE} / 0.34)`;
    ctx.setTransform(sc, 0, 0, sc, dpr * (fx + (0.6 + 0.06 * rd) * sh), dpr * (fy + (0.9 + 0.09 * rd) * sh));
    ctx.fill(path);
    // mặt giấy màu
    ctx.setTransform(sc, 0, 0, sc, dpr * fx, dpr * fy);
    ctx.fillStyle = t.color;
    ctx.fill(path);
    // lớp giấy nhỏ chồng bên trong (chỉ khi đủ lớn để thấy)
    if (rd >= 5) {
      const [p, mode] = inner[t.shape];
      if (mode === 'fill') {
        ctx.setTransform(sc, 0, 0, sc, dpr * (fx + 0.5), dpr * (fy + 0.8));
        ctx.fillStyle = `rgb(${SHADE} / 0.35)`;
        ctx.fill(p);
        ctx.setTransform(sc, 0, 0, sc, dpr * fx, dpr * fy);
        ctx.fillStyle = t.accent;
        ctx.fill(p);
      } else {
        ctx.lineWidth = Math.max(0.08, 1.2 / rd);
        ctx.lineCap = 'round';
        ctx.strokeStyle = t.accent;
        ctx.stroke(p);
      }
    }
  }
  ctx.globalAlpha = 1;

  // vân sợi giấy phủ lên mọi thứ đã vẽ (chỉ ở chỗ đã có mực/giấy)
  if (pattern) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // lượt 2: vệt sáng lõi giấy ở mép cắt trên-trái + mép mực
  ctx.lineJoin = 'round';
  for (const n of order) {
    const { fx, fy, rd } = n._screen;
    const path = unit[TYPES[n.type].shape];
    const sc = dpr * rd;
    ctx.globalAlpha = dim(n.id);
    ctx.setTransform(sc, 0, 0, sc, dpr * fx, dpr * fy);
    if (rd >= 5 && !s.fast) {
      ctx.save();
      ctx.clip(path);
      ctx.setTransform(sc, 0, 0, sc, dpr * (fx + 1), dpr * (fy + 1));
      ctx.lineWidth = 1.5 / rd;
      ctx.strokeStyle = `rgb(${CORE} / 0.6)`;
      ctx.stroke(path);
      ctx.restore();
    }
    ctx.lineWidth = 1 / rd;
    ctx.strokeStyle = `rgb(${INK} / 0.75)`;
    ctx.stroke(path);
  }
  ctx.globalAlpha = 1;

  // —— node đang chọn: vòng mực son vẽ tay, hai đầu nét gối lên nhau
  const sel = s.selected && order.find((n) => n.id === s.selected);
  if (sel) {
    const { fx, fy, rd } = sel._screen;
    const R = rd * 1.45 + 4;
    const a0 = (hashString(sel.id) % 628) / 100;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    for (let i = 0; i <= 56; i++) {
      const t = i / 56;
      const a = a0 + t * (TAU + 0.55);
      const r = R * (1 + 0.08 * t) + Math.sin(t * 9 + a0) * 0.6;
      ctx[i ? 'lineTo' : 'moveTo'](fx + Math.cos(a) * r, fy + Math.sin(a) * r);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = `rgb(${SON} / 0.92)`;
    ctx.stroke();
  }

  // —— nhãn: hiện dần theo cỡ chữ trên màn hình; node đang chú ý luôn có nhãn.
  // Vẽ ở toạ độ màn hình để chữ luôn sắc và giữ cỡ trong khoảng dễ đọc. Nhãn quan trọng đặt
  // trước; nhãn sau mà đè lên nhãn đã đặt thì thử lật lên trên node, không được thì bỏ qua.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const cands = [];
  for (const n of order) {
    const [lo, hi] = labelFade(n, o.labels);
    if (n.future) continue;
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
    const px = labelScreenSize(n, k, o.labels);
    const plaque = isMajor(n);
    const padX = plaque ? 7 : 3;
    const padY = plaque ? 3 : 0;
    const w = (Math.max(...n._widths) * px) / n.font;
    const lh = px * 1.12;
    const h = lines.length * lh;
    const { fx: x, fy: cy, rd } = n._screen;
    const gap = plaque ? 6 : 3;
    let top = cy + rd + gap + padY;
    let box = [x - w / 2 - padX, top - padY, x + w / 2 + padX, top + h + padY];
    if (!free(box)) {
      const up = cy - rd - gap - padY - h;
      const alt = [box[0], up - padY, box[2], up + h + padY];
      if (free(alt)) [top, box] = [up, alt];
      else if (prio > 0) continue;
    }
    placed.push(box);
    ctx.globalAlpha = a;
    ctx.font = fontOf(n, px);
    const color = n.id === s.selected ? SON : INK;
    if (plaque) {
      // thẻ giấy hơi lệch một chút như được dán tay
      const rot = (((hashString(n.id) % 100) / 100 - 0.5) * 2.4 * Math.PI) / 180;
      const midY = (box[1] + box[3]) / 2;
      ctx.save();
      ctx.translate(x, midY);
      ctx.rotate(rot);
      ctx.translate(-x, -midY);
      drawPlaque(ctx, box[0], box[1], box[2] - box[0], box[3] - box[1], pattern);
      ctx.fillStyle = `rgb(${color})`;
      let y = top;
      for (const line of lines) {
        ctx.fillText(line, x, y);
        y += lh;
      }
      ctx.restore();
    } else {
      ctx.lineWidth = px * 0.3;
      ctx.lineJoin = 'round';
      let y = top;
      for (const line of lines) {
        ctx.strokeStyle = `rgb(${PAGE} / 0.85)`;
        ctx.strokeText(line, x, y);
        ctx.fillStyle = `rgb(${color})`;
        ctx.fillText(line, x, y);
        y += lh;
      }
    }
  }
  ctx.globalAlpha = 1;
  if (timeline) drawTimeOverlay(ctx, s.decor, s, pattern);
}
