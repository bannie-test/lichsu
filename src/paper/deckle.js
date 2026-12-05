import { rng, noise1D, hashString } from './rng.js';

/**
 * Mép xé cho dải giấy in (masthead, dải thời kỳ...).
 * Trả về hai đa giác (px): mép giấy màu và "viền lõi" sáng lộ ra dưới mép xé
 * — chính là dải sợi trắng ngà ta thấy khi xé một tờ giấy màu.
 */
export function tornEdge(w, h, { side = 'bottom', amp = 7, step = 3, seed = 1 } = {}) {
  const r = rng(seed);
  const big = noise1D(r, Math.max(2, Math.round(w / 140)));
  const mid = noise1D(r, Math.max(4, Math.round(w / 26)));
  const fr = noise1D(r, Math.max(6, Math.round(w / 18)));
  const edge = [];
  const fringe = [];
  const count = Math.max(8, Math.round(w / step));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = t * w;
    const tear = amp * (0.55 + 0.3 * big(t) + 0.22 * mid(t)) + (r() - 0.5) * amp * 0.18;
    const fringeW = 1.2 + 2.6 * Math.abs(fr(t)) + r() * 0.8;
    edge.push([x, tear]);
    fringe.push([x, Math.max(0, tear - fringeW)]);
  }
  const toPoly = (pts) => {
    // pts: [x, d] với d = khoảng lùi vào từ cạnh bị xé
    let body;
    if (side === 'bottom') {
      body = [[0, 0], [w, 0], ...pts.slice().reverse().map(([x, d]) => [x, h - d])];
    } else {
      body = [...pts.map(([x, d]) => [x, d]), [w, h], [0, h]];
    }
    return `polygon(${body.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
  };
  return { edge: toPoly(edge), fringe: toPoly(fringe) };
}

/**
 * Áp mép xé cho mọi phần tử có [data-tear]; tự vẽ lại khi đổi kích thước.
 * Phần tử nhận biến CSS --tear (mép giấy màu) và --tear-fringe (viền lõi).
 */
export function deckleAll(root = document) {
  const els = [...root.querySelectorAll('[data-tear]')];
  const apply = (el) => {
    const { offsetWidth: w, offsetHeight: h } = el;
    if (!w || !h) return;
    const side = el.dataset.tear || 'bottom';
    const amp = Number(el.dataset.tearAmp || 7);
    const seed = hashString(el.id || el.className || 'tear');
    const { edge, fringe } = tornEdge(w, h, { side, amp, seed });
    el.style.setProperty('--tear', edge);
    el.style.setProperty('--tear-fringe', fringe);
  };
  const ro = new ResizeObserver((entries) => entries.forEach((e) => apply(e.target)));
  els.forEach((el) => {
    apply(el);
    ro.observe(el);
  });
  return ro;
}
