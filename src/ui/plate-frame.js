import { inkPathD, segmentPoints } from '../paper/ink.js';

/**
 * Khung bản đồ kiểu "atlas plate": viền ngoài (neatline) đậm, đường kẻ trong mảnh
 * và vạch chia như vạch kinh vĩ độ — nét mực rung nhẹ như kẻ tay.
 */
export function mountPlateFrame(plate, svg) {
  const OUT = 5;
  const IN = 9.5;
  const draw = () => {
    const w = plate.clientWidth;
    const h = plate.clientHeight;
    if (!w || !h) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const rect = (i, seed) =>
      inkPathD(
        [
          ...segmentPoints(i, i, w - i, i),
          ...segmentPoints(w - i, i, w - i, h - i).slice(1),
          ...segmentPoints(w - i, h - i, i, h - i).slice(1),
          ...segmentPoints(i, h - i, i, i).slice(1),
        ],
        { jitter: 0.3, bulge: 0.025, seed },
      );
    const ticks = [];
    const step = (h - 2 * IN) / 12;
    for (let y = IN + step; y < h - IN - 2; y += step) {
      ticks.push(`M${OUT} ${y.toFixed(1)}H${IN}M${w - IN} ${y.toFixed(1)}H${w - OUT}`);
    }
    for (let x = IN + step; x < w - IN - 2; x += step) {
      ticks.push(`M${x.toFixed(1)} ${OUT}V${IN}M${x.toFixed(1)} ${h - IN}V${h - OUT}`);
    }
    svg.innerHTML = `
      <path d="${rect(OUT, 3)}" fill="none" stroke="rgb(74 44 32 / .8)" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="${rect(IN, 5)}" fill="none" stroke="rgb(74 44 32 / .55)" stroke-width=".75"/>
      <path d="${ticks.join('')}" stroke="rgb(74 44 32 / .5)" stroke-width=".8"/>`;
  };
  const ro = new ResizeObserver(draw);
  ro.observe(plate);
  draw();
  return ro;
}
