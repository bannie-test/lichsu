// Chú giải: hình + màu + tên + số ghi chú của từng loại.
// Loại chưa có ghi chú được "in chìm" (blind print) — mờ đi nhưng vẫn đọc được.
import { TYPES, TYPE_ORDER } from '../lib/types.js';
import { escapeHtml } from '../lib/text.js';
import { typeIcon } from './icons.js';

export function mountLegend(el, store) {
  el.innerHTML = TYPE_ORDER.filter((t) => t !== 'overview')
    .map((t) => {
      const n = store.counts[t] || 0;
      return (
        `<li class="legend__item${n ? '' : ' is-blind'}" data-type="${t}" title="${escapeHtml(TYPES[t].label)}: ${n} ghi chú">` +
        `${typeIcon(t)}<span class="legend__label">${escapeHtml(TYPES[t].short)}</span>` +
        `<span class="num">${n}</span></li>`
      );
    })
    .join('');
}
