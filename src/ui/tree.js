// Mục lục dạng cây: Thời kỳ → (giai đoạn) → Triều đại / nhà nước → Vua chúa – nguyên thủ.
// Theo mẫu WAI-ARIA "tree view": tabindex lưu động, phím mũi tên, Home/End, Enter.
import { BACKBONE } from '../lib/types.js';
import { formatRange, escapeHtml } from '../lib/text.js';
import { typeIcon, inkIcon } from './icons.js';

export function mountTree(el, store, { onSelect } = {}) {
  const backboneKids = (n) => store.children.get(n.id).filter((c) => BACKBONE.has(c.type));

  function itemHtml(n, level) {
    const kids = n.type === 'overview' ? [] : backboneKids(n);
    const years = formatRange(n.start, n.end, { approx: n.approx });
    const inside = store.subtreeSize(n.id);
    const compact = n.type === 'ruler' || n.type === 'overview';
    const expand = kids.length ? ' aria-expanded="false"' : '';
    const meta = n.type === 'overview' ? 'Tổng quan' : years;
    return (
      `<li class="tree__item tree__item--${n.type}" role="treeitem" aria-level="${level}"${expand} aria-selected="false"` +
      ` aria-labelledby="tt-${n.id}" aria-describedby="ty-${n.id}" data-id="${n.id}" tabindex="-1">` +
      `<div class="tree__row">` +
      `<span class="tree__chevron" aria-hidden="true">${kids.length ? inkIcon('chevron') : ''}</span>` +
      typeIcon(n.type) +
      `<span class="tree__text"><span class="tree__title" id="tt-${n.id}">${escapeHtml(n.title)}</span>` +
      (compact ? '' : `<span class="tree__meta num" id="ty-${n.id}">${meta}</span>`) +
      `</span>` +
      (compact
        ? `<span class="tree__years num" id="ty-${n.id}">${meta}</span>`
        : inside
          ? `<span class="tree__count" title="${inside} ghi chú bên trong">${inside}</span>`
          : '') +
      `</div>` +
      (kids.length
        ? `<div class="tree__group" role="none" inert><ul role="group">${kids.map((c) => itemHtml(c, level + 1)).join('')}</ul></div>`
        : '') +
      `</li>`
    );
  }

  const top = store.root ? [store.root, ...backboneKids(store.root)] : [];
  el.innerHTML = `<ul class="tree" role="tree" aria-labelledby="tree-label">${top.map((n) => itemHtml(n, 1)).join('')}</ul>`;

  const items = new Map([...el.querySelectorAll('[role="treeitem"]')].map((li) => [li.dataset.id, li]));
  const visible = () => [...items.values()].filter((li) => !li.closest('[inert]'));
  let focused = items.values().next().value;
  if (focused) focused.tabIndex = 0;
  let selected = null;

  function focusItem(li) {
    if (!li) return;
    if (focused && focused !== li) focused.tabIndex = -1;
    focused = li;
    li.tabIndex = 0;
    li.focus({ preventScroll: true });
    li.querySelector('.tree__row').scrollIntoView({ block: 'nearest' });
  }

  function setExpanded(li, open) {
    if (!li?.hasAttribute('aria-expanded')) return;
    li.setAttribute('aria-expanded', String(open));
    li.querySelector(':scope > .tree__group').inert = !open;
  }

  const isOpen = (li) => li.getAttribute('aria-expanded') === 'true';
  const parentItem = (li) => li.parentElement.closest('[role="treeitem"]');

  let scrollToken = 0; // mỗi lần chọn mới huỷ lần cuộn còn đang đợi của lần chọn trước

  /** Mở các mục cha để node hiện ra; trả về <li> gần nhất có trong cây. */
  function reveal(id) {
    let target = items.get(id);
    if (!target) {
      // node không thuộc "xương sống" (danh nhân, sự kiện…) → dừng ở tổ tiên gần nhất có trong cây
      const anc = store.ancestors(id).reverse().find((a) => items.has(a.id));
      target = anc ? items.get(anc.id) : null;
    }
    for (let p = target && parentItem(target); p; p = parentItem(p)) setExpanded(p, true);
    return target;
  }

  /** Đánh dấu mục đang chọn (không phát sự kiện) — dùng khi node được chọn từ nơi khác. */
  function highlight(id, { scroll = true } = {}) {
    const token = ++scrollToken;
    if (selected) selected.setAttribute('aria-selected', 'false');
    selected = reveal(id);
    if (!selected) return;
    selected.setAttribute('aria-selected', 'true');
    if (focused !== selected) {
      if (focused) focused.tabIndex = -1;
      focused = selected;
      selected.tabIndex = 0;
    }
    if (!scroll) return;
    // Các nhóm cha vừa mở còn đang giãn ra → đợi chính các hoạt ảnh giãn ấy chạy xong rồi mới cuộn
    // tới đúng chỗ. Đợi theo hoạt ảnh thật chứ không theo một khoảng thời gian cố định: khi luồng
    // chính đang bận (vừa dựng một ghi chú dài) hoạt ảnh bắt đầu muộn hơn lúc gọi, cuộn theo giờ cố
    // định sẽ cuộn sớm và mục đang chọn bị cắt ở mép dưới. Không có hoạt ảnh (giảm chuyển động,
    // nhóm đã mở sẵn) thì cuộn ngay.
    const row = selected.querySelector('.tree__row');
    const growing = [];
    for (let p = parentItem(selected); p; p = parentItem(p)) {
      growing.push(...p.querySelector(':scope > .tree__group').getAnimations());
    }
    Promise.all(growing.map((a) => a.finished.catch(() => {}))).then(() => {
      if (token === scrollToken) row.scrollIntoView({ block: 'nearest' });
    });
  }

  function choose(li) {
    highlight(li.dataset.id, { scroll: false });
    if (li.hasAttribute('aria-expanded') && !isOpen(li)) setExpanded(li, true);
    onSelect?.(li.dataset.id);
  }

  el.addEventListener('click', (e) => {
    const row = e.target.closest('.tree__row');
    if (!row) return;
    const li = row.parentElement;
    focusItem(li);
    if (e.target.closest('.tree__chevron') && li.hasAttribute('aria-expanded')) setExpanded(li, !isOpen(li));
    else choose(li);
  });

  el.addEventListener('keydown', (e) => {
    const li = e.target.closest('[role="treeitem"]');
    if (!li) return;
    const list = visible();
    const i = list.indexOf(li);
    const go = {
      ArrowDown: () => focusItem(list[i + 1]),
      ArrowUp: () => focusItem(list[i - 1]),
      Home: () => focusItem(list[0]),
      End: () => focusItem(list.at(-1)),
      ArrowRight: () => {
        if (!li.hasAttribute('aria-expanded')) return;
        if (!isOpen(li)) setExpanded(li, true);
        else focusItem(li.querySelector('[role="treeitem"]'));
      },
      ArrowLeft: () => {
        if (li.hasAttribute('aria-expanded') && isOpen(li)) setExpanded(li, false);
        else focusItem(parentItem(li));
      },
      Enter: () => choose(li),
      ' ': () => choose(li),
    }[e.key];
    if (!go) return;
    e.preventDefault();
    go();
  });

  return {
    highlight,
    reveal,
    expand: (id, open = true) => setExpanded(items.get(id), open),
    collapseAll: () => items.forEach((li) => setExpanded(li, false)),
    has: (id) => items.has(id),
  };
}
