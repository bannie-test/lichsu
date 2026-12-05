// Bảng "Cài đặt đồ thị" (như Graph settings của Obsidian): bộ lọc loại, hiển thị, lực. Một tấm
// thẻ giấy bật ra dưới nút ⚙ trên tờ bản đồ — hộp thoại không chặn (non-modal): vẫn kéo, phóng,
// bấm đồ thị được trong khi chỉnh để thấy ngay tác dụng. Đóng bằng ✕, Esc hoặc bấm lại nút.
import { TYPES } from '../lib/types.js';
import { escapeHtml } from '../lib/text.js';
import { RANGES } from '../data/settings.js';
import { FILTER_TYPES } from './legend.js';
import { typeIcon, inkIcon } from './icons.js';

const SLIDERS = {
  nodeSize: { label: 'Cỡ node', fmt: (v) => `${v.toFixed(1)}×` },
  linkWidth: { label: 'Độ dày nét', fmt: (v) => `${v.toFixed(1)}×` },
  labels: { label: 'Mật độ nhãn', fmt: (v) => (v > 0 ? `+${v}` : String(v)), hint: 'ít ← → nhiều' },
  charge: { label: 'Lực đẩy', fmt: (v) => `${v.toFixed(1)}×` },
  distance: { label: 'Độ dài cạnh', fmt: (v) => `${v.toFixed(1)}×` },
  pull: { label: 'Lực giữ vòng', fmt: (v) => `${v.toFixed(1)}×`, hint: 'kéo node về vòng thời kỳ của mình' },
};

function slider(key) {
  const [min, max, step] = RANGES[key];
  const s = SLIDERS[key];
  const id = `set-${key}`;
  return (
    `<div class="range">` +
    `<label for="${id}">${escapeHtml(s.label)}</label>` +
    `<output for="${id}" id="${id}-out" class="num"></output>` +
    `<input type="range" id="${id}" data-key="${key}" min="${min}" max="${max}" step="${step}"` +
    (s.hint ? ` aria-describedby="${id}-hint"` : '') +
    ` />` +
    (s.hint ? `<span class="range__hint" id="${id}-hint">${escapeHtml(s.hint)}</span>` : '') +
    `</div>`
  );
}

function check(attrs, body) {
  return `<label class="check"><input type="checkbox" ${attrs} /><span class="check__box" aria-hidden="true"></span>${body}</label>`;
}

export function mountSettings(panel, button, settings, store) {
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'settings-title');
  panel.tabIndex = -1;
  button.setAttribute('aria-controls', panel.id);

  panel.innerHTML =
    `<header class="settings__head">` +
    `<h2 class="label" id="settings-title">Cài đặt đồ thị</h2>` +
    `<button class="btn btn--icon settings__close" type="button" aria-label="Đóng cài đặt">${inkIcon('close')}</button>` +
    `</header>` +
    `<div class="settings__body">` +
    `<fieldset class="settings__group"><legend class="label">Bộ lọc</legend>` +
    FILTER_TYPES.map((t) => {
      const n = store.counts[t] || 0;
      return check(
        `data-type="${t}"${n ? '' : ' disabled'}`,
        `${typeIcon(t)}<span class="check__label">${escapeHtml(TYPES[t].label)}</span><span class="num">${n}</span>`,
      );
    }).join('') +
    check('data-key="refs"', `<span class="check__label">Liên kết tham chiếu <span class="check__sample" aria-hidden="true"></span></span>`) +
    `</fieldset>` +
    `<fieldset class="settings__group"><legend class="label">Hiển thị</legend>` +
    slider('nodeSize') +
    slider('linkWidth') +
    slider('labels') +
    check('data-key="drum"', `<span class="check__label">Hoa văn mặt trống đồng</span>`) +
    `</fieldset>` +
    `<fieldset class="settings__group"><legend class="label">Lực</legend>` +
    slider('charge') +
    slider('distance') +
    slider('pull') +
    `</fieldset>` +
    `<button class="btn settings__reset" type="button">Đặt lại mặc định</button>` +
    `</div>`;

  function sync(state = settings.get()) {
    const off = new Set(state.hidden);
    for (const box of panel.querySelectorAll('input[data-type]')) box.checked = !off.has(box.dataset.type);
    for (const box of panel.querySelectorAll('input[type="checkbox"][data-key]')) box.checked = Boolean(state[box.dataset.key]);
    for (const input of panel.querySelectorAll('input[type="range"]')) {
      const key = input.dataset.key;
      // đừng giật thanh trượt đang được kéo
      if (document.activeElement !== input || Number(input.value) !== state[key]) input.value = state[key];
      const [min, max] = RANGES[key];
      input.style.setProperty('--fill', `${(((state[key] - min) / (max - min)) * 100).toFixed(1)}%`);
      const text = SLIDERS[key].fmt(state[key]);
      panel.querySelector(`#set-${key}-out`).textContent = text;
      input.setAttribute('aria-valuetext', text);
    }
  }

  panel.addEventListener('input', (e) => {
    const el = e.target;
    if (el.type === 'range') settings.set({ [el.dataset.key]: Number(el.value) });
  });
  panel.addEventListener('change', (e) => {
    const el = e.target;
    if (el.type !== 'checkbox') return;
    if (el.dataset.type) settings.toggleType(el.dataset.type, el.checked);
    else settings.set({ [el.dataset.key]: el.checked });
  });
  panel.addEventListener('click', (e) => {
    if (e.target.closest('.settings__close')) close();
    else if (e.target.closest('.settings__reset')) settings.reset();
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });

  const isOpen = () => !panel.hidden;
  function open() {
    sync();
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    panel.focus({ preventScroll: true });
  }
  function close({ restoreFocus = true } = {}) {
    if (!isOpen()) return;
    const inside = panel.contains(document.activeElement);
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus && inside) button.focus({ preventScroll: true });
  }
  button.addEventListener('click', () => (isOpen() ? close() : open()));
  sync();

  return { open, close, isOpen, sync };
}
