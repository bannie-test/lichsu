// Chú giải: hình + màu + tên + số ghi chú của từng loại — đồng thời là bộ lọc: bấm một loại để
// ẩn / hiện nó trên đồ thị (nút bật/tắt, aria-pressed = đang hiện). Loại chưa có ghi chú được
// "in chìm" (blind print) — mờ đi, vẫn đọc được, không bấm được.
import { TYPES, TYPE_ORDER } from '../lib/types.js';
import { escapeHtml } from '../lib/text.js';
import { typeIcon } from './icons.js';

export const FILTER_TYPES = TYPE_ORDER.filter((t) => t !== 'overview');

export function mountLegend(el, store, { onToggle } = {}) {
  el.innerHTML = FILTER_TYPES.map((t) => {
    const n = store.counts[t] || 0;
    const label = escapeHtml(TYPES[t].label);
    return (
      `<li><button class="legend__item${n ? '' : ' is-blind'}" type="button" data-type="${t}" aria-pressed="true"` +
      (n ? ` title="${label}: ${n} ghi chú — bấm để ẩn / hiện trên đồ thị"` : ` disabled title="${label}: chưa có ghi chú"`) +
      `>${typeIcon(t)}<span class="legend__label">${escapeHtml(TYPES[t].short)}</span>` +
      `<span class="num">${n}</span></button></li>`
    );
  }).join('');

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-type]');
    if (!b || b.disabled) return;
    onToggle?.(b.dataset.type, b.getAttribute('aria-pressed') !== 'true');
  });

  return {
    /** Đồng bộ trạng thái nút với danh sách loại đang ẩn. */
    sync(hidden = []) {
      const off = new Set(hidden);
      for (const b of el.querySelectorAll('button[data-type]')) b.setAttribute('aria-pressed', String(!off.has(b.dataset.type)));
    },
  };
}
