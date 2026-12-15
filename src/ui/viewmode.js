// Đóng / mở các khung thông tin để mở rộng phần nhìn đồ thị: dải tiêu đề, mục lục + chú giải,
// dòng thời gian "Đến năm" và tấm ghi chú (thu gọn thành một mẩu giấy ở mép). Một nút "Tập trung"
// (phím F) ẩn tất cả cùng lúc; bấm lần nữa trả lại như cũ. Lựa chọn được nhớ giữa các lần mở.

const KEY = 'lichsu:view';
export const PARTS = [
  { key: 'head', label: 'Dải tiêu đề', hint: 'tên trang, ô tìm kiếm' },
  { key: 'side', label: 'Mục lục và chú giải', hint: 'cột bên trái', wide: true },
  { key: 'time', label: 'Dòng thời gian', hint: 'thanh "Đến năm" ở đáy' },
  { key: 'note', label: 'Tấm ghi chú', hint: 'thu gọn thành mẩu giấy ở mép' },
];
const ALL_SHOWN = { head: true, side: true, time: true, note: true };

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && typeof v === 'object') return { ...ALL_SHOWN, ...v };
  } catch {
    /* bỏ qua dữ liệu hỏng */
  }
  return { ...ALL_SHOWN };
}

/**
 * @param {object} o
 * @param {HTMLElement} o.app       khung toàn trang (.app)
 * @param {HTMLElement} o.button    nút mở bảng "Khung hiển thị"
 * @param {HTMLElement} o.panel     bảng chọn
 * @param {HTMLElement} o.tab       mẩu giấy mở lại tấm ghi chú khi đã thu gọn
 * @param {(state) => void} o.onChange  gọi sau mỗi lần đổi (để đồ thị tính lại phần bị che)
 * @param {() => string} o.noteTitle    tên ghi chú đang mở (ghi lên mẩu giấy)
 */
export function mountViewMode({ app, button, panel, tab, onChange = () => {}, noteTitle = () => '' }) {
  let state = load();
  let before = null; // trạng thái trước khi bấm "Tập trung" — để trả lại đúng như cũ

  panel.innerHTML =
    `<h2 class="label viewmenu__title" id="viewmenu-title">Khung hiển thị</h2>` +
    `<p class="viewmenu__lead">Ẩn bớt để mở rộng phần nhìn đồ thị.</p>` +
    `<ul class="viewmenu__list" role="list">` +
    PARTS.map(
      (p) =>
        `<li${p.wide ? ' class="viewmenu__wide"' : ''}><label class="check">` +
        `<input type="checkbox" data-part="${p.key}"><span class="check__box" aria-hidden="true"></span>` +
        `<span class="check__label">${p.label}<small>${p.hint}</small></span></label></li>`,
    ).join('') +
    `</ul>` +
    `<div class="viewmenu__actions">` +
    `<button class="btn" type="button" data-focus>Tập trung <kbd>F</kbd></button>` +
    `<button class="chip" type="button" data-all>Hiện tất cả</button>` +
    `</div>`;
  panel.setAttribute('aria-labelledby', 'viewmenu-title');
  const boxes = [...panel.querySelectorAll('[data-part]')];

  const focused = () => PARTS.every((p) => !state[p.key]);

  function apply({ silent = false } = {}) {
    for (const p of PARTS) app.classList.toggle(`hide-${p.key}`, !state[p.key]);
    for (const b of boxes) b.checked = state[b.dataset.part];
    const f = focused();
    app.classList.toggle('is-focus', f);
    button.setAttribute('aria-pressed', String(PARTS.some((p) => !state[p.key])));
    panel.querySelector('[data-focus]').setAttribute('aria-pressed', String(f));
    tab.querySelector('.note-tab__title').textContent = noteTitle() || '';
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* chế độ riêng tư: không nhớ được thì thôi */
    }
    if (!silent) onChange({ ...state });
  }

  function set(next) {
    state = { ...state, ...next };
    if (!focused()) before = null;
    apply();
  }

  /** Bật / tắt chế độ tập trung: ẩn hết; bấm lần nữa trả lại các khung như trước đó. */
  function toggleFocus() {
    if (focused()) {
      state = before && !PARTS.every((p) => !before[p.key]) ? before : { ...ALL_SHOWN };
      before = null;
    } else {
      before = { ...state };
      state = { head: false, side: false, time: false, note: false };
    }
    apply();
  }

  // —— bảng chọn
  function open() {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    boxes[0].focus();
  }
  function close({ restoreFocus = true } = {}) {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus();
  }
  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  panel.addEventListener('change', (e) => {
    const k = e.target.dataset?.part;
    if (k) set({ [k]: e.target.checked });
  });
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-focus]')) toggleFocus();
    else if (e.target.closest('[data-all]')) {
      before = null;
      set({ ...ALL_SHOWN });
    }
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) close({ restoreFocus: false });
  });

  // mẩu giấy ở mép: mở lại tấm ghi chú
  tab.addEventListener('click', () => {
    set({ note: true });
    document.getElementById('note')?.querySelector('h2, [tabindex="-1"]')?.focus?.({ preventScroll: true });
  });

  // phím F: chế độ tập trung (không khi đang gõ, không kèm phím bổ trợ)
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    toggleFocus();
  });

  apply({ silent: true });

  return {
    get state() {
      return { ...state };
    },
    set,
    toggleFocus,
    open,
    close,
    isOpen: () => !panel.hidden,
    /** Ghi chú vừa đổi: cập nhật tên trên mẩu giấy. */
    refresh: () => apply({ silent: true }),
  };
}
