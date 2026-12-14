// Icon "mảnh giấy cắt" theo loại node — cùng hình bóng với node trên đồ thị,
// để người đọc nhận ra loại bằng HÌNH chứ không chỉ bằng màu.
import { TYPES } from '../lib/types.js';
import { SHAPES, GLYPHS } from '../lib/shapes.js';
import { escapeHtml } from '../lib/text.js';

const INK = '#4a2c20';
const SHADOW = 'rgb(74 44 34 / 0.4)';

/** Hình tượng phân loại của một loại, dạng <path> SVG đặt sẵn cỡ / vị trí trên mảnh giấy. */
export function glyphPath(type, attrs = '', grow = 1) {
  const g = GLYPHS[TYPES[type]?.glyph];
  if (!g) return '';
  const tf = `translate(0 ${g.dy || 0}) scale(${+(g.s * grow).toFixed(3)})`;
  return `<path d="${g.d}" transform="${tf}"${g.rule ? ` fill-rule="${g.rule}"` : ''} ${attrs}/>`;
}

/** SVG nội tuyến: bóng đổ lệch xuống-phải + mặt giấy màu + mép mực + hình tượng phân loại. */
export function typeIcon(type, { label = '', className = 'type-icon' } = {}) {
  const t = TYPES[type];
  if (!t) return '';
  const d = SHAPES[t.shape];
  const a11y = label ? `role="img" aria-label="${escapeHtml(label)}"` : 'aria-hidden="true"';
  return (
    `<svg class="${className}" viewBox="-1.32 -1.32 2.78 2.78" ${a11y} focusable="false">` +
    `<path class="ti-shadow" d="${d}" fill="${SHADOW}" transform="translate(.12 .16)"/>` +
    `<path class="ti-paper" d="${d}" fill="${t.color}" stroke="${INK}" stroke-width=".11" stroke-linejoin="round"/>` +
    // ở cỡ icon nhỏ, hình tượng phóng to hơn một chút để vẫn đọc ra
    glyphPath(type, `class="ti-glyph" fill="${t.accent}"`, 1.14) +
    `</svg>`
  );
}

/** Icon nét mực lấy từ sprite trong index.html (#i-…). */
export function inkIcon(name, className = 'icon') {
  return `<svg class="${className}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}
