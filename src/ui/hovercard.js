// Thẻ xem trước khi rê chuột lên một node (như "page preview" của Obsidian):
// loại, tên, năm, vai trò và đoạn tóm tắt — một tấm thẻ giấy nhỏ nổi trên bản đồ.
import { TYPES } from '../lib/types.js';
import { escapeHtml, formatRange } from '../lib/text.js';
import { typeIcon } from './icons.js';

export function createHoverCard(container, { offset = { x: 14, y: 14 }, delay = 160 } = {}) {
  const el = document.createElement('div');
  el.className = 'hovercard panel';
  el.id = 'hovercard';
  el.setAttribute('role', 'tooltip');
  el.hidden = true;
  container.appendChild(el);

  let current = null;
  let timer = 0;

  function fill(d) {
    const years = d.type === 'overview' ? '' : formatRange(d.start, d.end, { approx: d.approx });
    const meta = [years, d.role].filter(Boolean).map(escapeHtml).join(' · ');
    el.innerHTML =
      `<p class="hovercard__type label">${typeIcon(d.type)}<span>${escapeHtml(TYPES[d.type].label)}</span></p>` +
      `<h3 class="hovercard__title">${escapeHtml(d.title)}</h3>` +
      (meta ? `<p class="hovercard__meta num">${meta}</p>` : '') +
      `<p class="hovercard__summary">${escapeHtml(d.summary)}</p>`;
  }

  function place(pos) {
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let x = offset.x + pos.x + pos.r + 16;
    if (x + w > cw - 12) x = offset.x + pos.x - pos.r - 16 - w; // không đủ chỗ bên phải → lật sang trái
    let y = offset.y + pos.y - 18;
    y = Math.min(Math.max(12, y), ch - h - 12);
    el.style.transform = `translate(${Math.round(Math.max(12, x))}px, ${Math.round(y)}px)`;
  }

  return {
    /** d = dữ liệu node (null để ẩn); pos = toạ độ node trong canvas {x, y, r}. */
    update(d, pos) {
      if (!d) {
        clearTimeout(timer);
        current = null;
        el.hidden = true;
        return;
      }
      if (d.id !== current) {
        current = d.id;
        clearTimeout(timer);
        el.hidden = true;
        timer = setTimeout(() => {
          if (current !== d.id) return;
          fill(d);
          el.hidden = false;
          place(pos);
        }, delay);
        return;
      }
      if (!el.hidden) place(pos);
    },
    get visibleId() {
      return el.hidden ? null : current;
    },
  };
}
