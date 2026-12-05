// Icon "mảnh giấy cắt" theo loại node — cùng hình bóng với node trên đồ thị,
// để người đọc nhận ra loại bằng HÌNH chứ không chỉ bằng màu.
import { TYPES } from '../lib/types.js';
import { SHAPES } from '../lib/shapes.js';
import { escapeHtml } from '../lib/text.js';

const INK = '#4a2c20';
const SHADOW = 'rgb(74 44 34 / 0.4)';

/** SVG nội tuyến: bóng đổ lệch xuống-phải + mặt giấy màu + mép mực. */
export function typeIcon(type, { label = '', className = 'type-icon' } = {}) {
  const t = TYPES[type];
  if (!t) return '';
  const d = SHAPES[t.shape];
  const a11y = label ? `role="img" aria-label="${escapeHtml(label)}"` : 'aria-hidden="true"';
  return (
    `<svg class="${className}" viewBox="-1.32 -1.32 2.78 2.78" ${a11y} focusable="false">` +
    `<path d="${d}" fill="${SHADOW}" transform="translate(.12 .16)"/>` +
    `<path d="${d}" fill="${t.color}" stroke="${INK}" stroke-width=".11" stroke-linejoin="round"/>` +
    `</svg>`
  );
}

/** Icon nét mực lấy từ sprite trong index.html (#i-…). */
export function inkIcon(name, className = 'icon') {
  return `<svg class="${className}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}
