import { rng } from './rng.js';

/**
 * Nét mực vẽ tay (theo công thức inkPath của papercraft):
 * đầu nét rung nhẹ, mỗi đoạn phình một chút (±11% độ dài đoạn).
 * Trả về chuỗi `d` cho SVG <path>.
 */
export function inkPathD(points, { jitter = 0.5, bulge = 0.22, seed = 1 } = {}) {
  // bulge = biên độ phình (tỉ lệ độ dài đoạn): 0.22 cho nét tự do, ~0.03 cho khung thẳng
  const r = rng(seed);
  const P = points.map(([x, y]) => [x + (r() - 0.5) * 2 * jitter, y + (r() - 0.5) * 2 * jitter]);
  let d = `M${P[0][0].toFixed(2)} ${P[0][1].toFixed(2)}`;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1];
    const [bx, by] = P[i];
    const b = (r() - 0.5) * bulge;
    const cx = (ax + bx) / 2 - (by - ay) * b;
    const cy = (ay + by) / 2 + (bx - ax) * b;
    d += `Q${cx.toFixed(2)} ${cy.toFixed(2)} ${bx.toFixed(2)} ${by.toFixed(2)}`;
  }
  return d;
}

/** Chia một đoạn thẳng thành nhiều điểm để nét mực có nhịp rung tự nhiên. */
export function segmentPoints(x1, y1, x2, y2, every = 60) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(1, Math.round(len / every));
  return Array.from({ length: n + 1 }, (_, i) => [x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]);
}
