import { rng } from './rng.js';

/**
 * Vân giấy liền mạch (seamless) theo công thức "cardstock" của papercraft:
 *  - 60 vết loang mờ (sáng kem / sẫm vàng nâu),
 *  - sợi giấy cong mảnh (55% sợi sáng, còn lại sợi nâu),
 *  - đốm nhỏ = số sợi / 3.
 * Lớp phủ trong suốt (không tô nền) để đặt lên bất kỳ màu giấy nào.
 * `strength` nhân độ đậm — dùng bản nhẹ cho giấy màu (dải son, thẻ).
 */
export function fibreTile({ size = 256, scale = 2, seed = 7, strength = 1 } = {}) {
  const px = size * scale;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const g = canvas.getContext('2d');
  const r = rng(seed);
  const u = px / 100;
  const a = (v) => (v * strength).toFixed(3);

  // Vẽ lặp qua mép để tấm giấy ghép liền khi lát gạch.
  const wrap = (x, y, reach, draw) => {
    for (const dx of [-px, 0, px]) {
      for (const dy of [-px, 0, px]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < -reach || cx > px + reach || cy < -reach || cy > px + reach) continue;
        draw(cx, cy);
      }
    }
  };

  // 1) vết loang — nhỏ và nhạt để không lộ ô lặp; độ loang lớn do lớp vignette của tờ giấy đảm nhận
  for (let i = 0; i < 46; i++) {
    const x = r() * px;
    const y = r() * px;
    const rad = (4 + r() * 9) * u;
    const light = r() < 0.5;
    wrap(x, y, rad, (cx, cy) => {
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, light ? `rgba(251,246,234,${a(0.12)})` : `rgba(205,180,134,${a(0.085)})`);
      gr.addColorStop(1, 'rgba(205,180,134,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    });
  }

  // 2) sợi giấy
  const n = Math.round((px * px) / 520);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * px;
    const y = r() * px;
    const len = (0.5 + r() * 1.7) * u;
    const ang = r() * Math.PI * 2;
    const w = (0.05 + r() * 0.09) * u;
    const bend = (r() - 0.5) * 0.6;
    const light = r() < 0.55;
    const col = light
      ? `rgba(253,249,240,${a(0.2 + r() * 0.3)})`
      : `rgba(176,146,100,${a(0.1 + r() * 0.16)})`;
    const dx = (Math.cos(ang) * len) / 2;
    const dy = (Math.sin(ang) * len) / 2;
    wrap(x, y, len, (cx, cy) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(cx - dx, cy - dy);
      g.quadraticCurveTo(cx - dy * bend * 2, cy + dx * bend * 2, cx + dx, cy + dy);
      g.stroke();
    });
  }

  // 3) đốm
  for (let i = 0; i < n / 3; i++) {
    const x = r() * px;
    const y = r() * px;
    g.fillStyle = `rgba(120,88,56,${a(0.05 + r() * 0.12)})`;
    g.beginPath();
    g.arc(x, y, 0.1 * u * (0.6 + r() * 0.8), 0, Math.PI * 2);
    g.fill();
  }
  return canvas;
}

let cache = null;

/** Sinh vân giấy một lần, gắn vào biến CSS --fibre / --fibre-soft. */
export function applyPaper(root = document.documentElement) {
  if (!cache) {
    const size = 256;
    cache = {
      size,
      fibre: fibreTile({ size, seed: 7 }).toDataURL('image/png'),
      soft: fibreTile({ size, seed: 11, strength: 0.6 }).toDataURL('image/png'),
    };
  }
  root.style.setProperty('--fibre', `url(${cache.fibre})`);
  root.style.setProperty('--fibre-soft', `url(${cache.soft})`);
  root.style.setProperty('--fibre-size', `${cache.size}px ${cache.size}px`);
  return cache;
}

/** Trả về canvas vân giấy để dùng làm pattern trong canvas đồ thị. */
export function fibreCanvas(seed = 7, strength = 1) {
  return fibreTile({ size: 256, scale: 2, seed, strength });
}
