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

  /**
   * Đặt thẻ cạnh node: thử bên phải, trái, dưới, trên — chọn chỗ nằm gọn trong khung và che
   * ít nhất vùng `pos.avoid` (node đang rê + các láng giềng đang được làm sáng).
   */
  function place(pos) {
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const cx = offset.x + pos.x;
    const cy = offset.y + pos.y;
    const gap = pos.r + 14;
    const a = pos.avoid
      ? { x0: offset.x + pos.avoid.x0, y0: offset.y + pos.avoid.y0, x1: offset.x + pos.avoid.x1, y1: offset.y + pos.avoid.y1 }
      : { x0: cx - pos.r, y0: cy - pos.r, x1: cx + pos.r, y1: cy + pos.r };
    const clampX = (x) => Math.min(Math.max(12, x), cw - w - 12);
    const clampY = (y) => Math.min(Math.max(12, y), ch - h - 12);
    const spots = [
      [cx + gap, cy - 18], // phải
      [cx - gap - w, cy - 18], // trái
      [cx - w / 2, cy + gap + 10], // dưới (chừa chỗ cho nhãn của node)
      [cx - w / 2, cy - gap - h], // trên
    ];
    let best = null;
    for (const [sx, sy] of spots) {
      const x = clampX(sx);
      const y = clampY(sy);
      // phần che: vùng cần tránh + chính node (luôn phải nhìn thấy node đang rê)
      const over =
        Math.max(0, Math.min(x + w, a.x1) - Math.max(x, a.x0)) * Math.max(0, Math.min(y + h, a.y1) - Math.max(y, a.y0)) +
        8 * Math.max(0, Math.min(x + w, cx + pos.r) - Math.max(x, cx - pos.r)) * Math.max(0, Math.min(y + h, cy + pos.r) - Math.max(y, cy - pos.r));
      // lệch khỏi chỗ định đặt (do bị kẹp vào khung) cũng bị tính một chút
      const cost = over + 0.5 * (Math.abs(x - sx) + Math.abs(y - sy)) * 10;
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    el.style.transform = `translate(${Math.round(best.x)}px, ${Math.round(best.y)}px)`;
  }

  return {
    /** d = dữ liệu node (null để ẩn); pos = toạ độ node trong canvas {x, y, r, avoid?}. */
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
