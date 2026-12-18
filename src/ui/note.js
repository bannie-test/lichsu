// Tấm ghi chú: mở một node như một trang trong vault Obsidian — vị trí (breadcrumb), loại, tên,
// năm, nội dung markdown đã dựng sẵn, kế tục (trước / sau), các ghi chú con, liên kết ngược và
// đồ thị cục bộ. Mọi liên kết bên trong đều là địa chỉ #/n/<slug> (bấm thường thì điều hướng
// tại chỗ; Ctrl/⌘-bấm vẫn mở thẻ mới như liên kết bình thường).
import { TYPES, TYPE_ORDER } from '../lib/types.js';
import { SHAPES } from '../lib/shapes.js';
import { escapeHtml, formatRange } from '../lib/text.js';
import { byTime } from '../data/store.js';
import { hrefOf } from '../router.js';
import { typeIcon, inkIcon, glyphPath } from './icons.js';

const years = (n) => (n.type === 'overview' ? '' : formatRange(n.start, n.end, { approx: n.approx }));

/** Nhãn cho dòng vị trí: quê quán (người), kinh đô (triều đại), địa điểm (sự kiện, trận đánh…). */
export function whereLabel(n) {
  if (n.whereLabel) return n.whereLabel;
  if (n.type === 'person' || n.type === 'ruler') return 'Quê quán';
  if (n.type === 'dynasty') return 'Kinh đô';
  if (n.type === 'period') return 'Địa bàn';
  return 'Địa điểm';
}

const plain = (html) =>
  html
    .replace(/<span class="visually-hidden">.*?<\/span>/g, '')
    .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Mục "Nguồn tham khảo": danh sách đánh số khớp với các số [1], [2]… trong bài. */
function sourcesSection(n, sources) {
  if (!sources?.length) return '';
  const items = sources
    .map(
      (html, i) =>
        `<li id="fn-${n.id}-${i + 1}" tabindex="-1">${html} ` +
        `<a class="fn-back" href="${hrefOf(n.id)}" data-fn-back="${i + 1}" aria-label="Về chỗ trích dẫn ${i + 1} trong bài">↩</a></li>`,
    )
    .join('');
  return (
    `<section class="note__section note__sources" aria-labelledby="note-sources-title">` +
    `<h3 class="label note__section-title" id="note-sources-title">${inkIcon('source', 'icon note__src-icon')}Nguồn tham khảo <span class="num">${sources.length}</span></h3>` +
    `<ol class="sources">${items}</ol></section>`
  );
}
const link = (n, inner = escapeHtml(n.title)) => `<a href="${hrefOf(n.id)}" data-id="${n.id}">${inner}</a>`;

/** Một dòng ghi chú trong danh sách: icon loại + tên + năm. */
function item(n) {
  const y = years(n);
  return (
    `<li><a class="note__item" href="${hrefOf(n.id)}" data-id="${n.id}">${typeIcon(n.type)}` +
    `<span class="note__item-title">${escapeHtml(n.title)}</span>` +
    (y ? `<span class="note__item-years num">${escapeHtml(y)}</span>` : '') +
    `</a></li>`
  );
}

function section(title, count, body, cls = '') {
  return (
    `<section class="note__section ${cls}">` +
    `<h3 class="label note__section-title">${escapeHtml(title)}${count ? ` <span class="num">${count}</span>` : ''}</h3>` +
    body +
    `</section>`
  );
}

// —————————————————————————— đồ thị cục bộ (SVG)

const LOCAL = { w: 340, h: 244, cx: 170, cy: 112, rx: 118, ry: 78, max: 14 };

/** Ngắt tên thành tối đa 2 dòng ~16 ký tự (theo từ) cho nhãn nhỏ của đồ thị cục bộ. */
function wrap2(s, max = 16) {
  const words = s.split(' ');
  const lines = [''];
  for (const w of words) {
    const cur = lines.at(-1);
    if (!cur || cur.length + 1 + w.length <= max) lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
    else lines.push(w);
  }
  if (lines.length > 2) lines.splice(1, lines.length, `${lines.slice(1).join(' ').slice(0, max - 1).trimEnd()}…`);
  return lines;
}

/**
 * Node đang mở ở giữa, láng giềng xếp trên một vòng bầu dục: cha ở đỉnh (12 giờ), rồi theo
 * chiều kim đồng hồ: kế trước, các con theo thời gian, kế sau, rồi các liên kết tham chiếu.
 * Chỉ để nhìn và bấm bằng chuột — người dùng bàn phím / trình đọc màn hình có cùng các liên
 * kết trong breadcrumb và các danh sách bên dưới.
 */
function localGraph(store, n) {
  const kids = store.children.get(n.id) || [];
  const refs = [...(n.refs || []).map((id) => store.get(id)), ...(store.backlinks.get(n.id) || [])].filter(Boolean);
  const rel = new Map(); // id → kiểu cạnh
  const add = (m, kind) => m && m.id !== n.id && !rel.has(m.id) && rel.set(m.id, kind);
  add(store.get(n.parent), 'parent');
  add(store.get(n.prev), 'seq');
  for (const k of kids) add(k, 'parent');
  add(store.get(n.next), 'seq');
  for (const r of refs) add(r, 'ref');
  const all = [...rel.keys()];
  const shown = all.slice(0, LOCAL.max);
  const more = all.length - shown.length;
  const { cx, cy, rx, ry } = LOCAL;

  const shape = (type, x, y, r, extra = '') => {
    const t = TYPES[type];
    const d = SHAPES[t.shape];
    return (
      `<path d="${d}" transform="translate(${(x + r * 0.14).toFixed(1)} ${(y + r * 0.2).toFixed(1)}) scale(${r})" fill="rgb(74 44 34 / 0.38)"/>` +
      `<path d="${d}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${r})" fill="${t.color}" stroke="#4a2c20" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round" ${extra}/>` +
      `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${r})" pointer-events="none">${glyphPath(type, `fill="${t.accent}"`, r < 10 ? 1.1 : 1)}</g>`
    );
  };
  const text = (s, x, y, cls = '') => {
    const lines = wrap2(s);
    const y0 = y < cy ? y - 13 - (lines.length - 1) * 12 : y + 21; // trên node nếu ở nửa trên
    return (
      `<text class="${cls}" x="${x.toFixed(1)}" y="${y0.toFixed(1)}" text-anchor="middle">` +
      lines.map((l, i) => `<tspan x="${x.toFixed(1)}" dy="${i ? 12 : 0}">${escapeHtml(l)}</tspan>`).join('') +
      `</text>`
    );
  };

  let lines = '';
  let dots = '';
  shown.forEach((id, i) => {
    const m = store.get(id);
    const a = -Math.PI / 2 + (i / shown.length) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const kind = rel.get(id);
    const dash = kind === 'seq' ? ' stroke-dasharray="4 3"' : kind === 'ref' ? ' stroke-dasharray="0.1 4" stroke-linecap="round" stroke-width="1.6"' : '';
    lines += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="local__edge"${dash}/>`;
    dots +=
      `<a href="${hrefOf(id)}" data-id="${id}" tabindex="-1" class="local__node">` +
      `<title>${escapeHtml(m.title)}</title>` +
      shape(m.type, x, y, 8.5) +
      text(m.title, x, y) +
      `</a>`;
  });
  const label = text(n.title, cx, cy + 14, 'local__self');
  return (
    `<svg class="note__local" viewBox="0 0 ${LOCAL.w} ${LOCAL.h}" aria-hidden="true" focusable="false">` +
    lines +
    dots +
    shape(n.type, cx, cy, 15) +
    label +
    (more > 0 ? `<text class="local__more" x="${LOCAL.w - 6}" y="${LOCAL.h - 6}" text-anchor="end">+${more} liên kết khác</text>` : '') +
    `</svg>`
  );
}

// —————————————————————————— tấm ghi chú

export function mountNote(el, store, { onNavigate, onClose, onMap } = {}) {
  el.hidden = false; // ẩn/hiện bằng lớp .is-open để có hoạt ảnh trượt vào
  el.setAttribute('aria-labelledby', 'note-title');
  let current = null;
  let body = null; // { html, sources } của ghi chú đang mở (khi đã tải xong)

  /** Thân bài + nguồn; khi chưa tải xong là một dòng "đang mở" giữ chỗ. */
  function mainHtml(n, b) {
    if (!b) {
      return (
        `<div class="note__body prose is-loading" aria-busy="true">` +
        `<p class="note__loading">Đang mở trang sử…</p>` +
        (n.summary ? `<p class="note__loading-sum">${escapeHtml(n.summary)}</p>` : '') +
        `</div>`
      );
    }
    return `<div class="note__body prose">${b.html}</div>` + sourcesSection(n, b.sources);
  }

  function fill(n, b) {
    body = b;
    const main = el.querySelector('.note__main');
    if (main) main.innerHTML = mainHtml(n, b);
    if (b) titleAll();
  }

  // ảnh của ghi chú (chân dung, tượng đài…) kèm chú thích và nguồn ảnh
  function figure(n) {
    const im = n.image;
    if (!im) return '';
    const credit = im.href
      ? `<a href="${escapeHtml(im.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(im.credit)}</a>`
      : escapeHtml(im.credit);
    return (
      `<figure class="note__figure">` +
      `<img src="${escapeHtml(im.src)}" alt="${escapeHtml(im.alt)}" loading="lazy" decoding="async">` +
      `<figcaption>${im.caption ? `${escapeHtml(im.caption)}. ` : ''}<span class="note__credit">Ảnh: ${credit}</span></figcaption>` +
      `</figure>`
    );
  }

  function render(n, b) {
    const t = TYPES[n.type];
    const crumbs = store.ancestors(n.id);
    const meta = [years(n), n.role, n.date && n.date !== years(n) ? n.date : null].filter(Boolean);
    const kids = (store.children.get(n.id) || []).slice().sort(byTime);
    const groups = TYPE_ORDER.map((type) => [type, kids.filter((k) => k.type === type)]).filter(([, l]) => l.length);
    const back = store.backlinks.get(n.id) || [];
    const prev = store.get(n.prev);
    const next = store.get(n.next);
    const step = (m, dir) =>
      m
        ? `<a class="note__step note__step--${dir}" href="${hrefOf(m.id)}" data-id="${m.id}">` +
          `<span class="label">${dir === 'prev' ? '← Trước' : 'Sau →'}</span>` +
          `<span class="note__step-title">${escapeHtml(m.title)}</span>` +
          `<span class="num">${escapeHtml(years(m))}</span></a>`
        : '<span></span>';

    el.innerHTML =
      `<header class="note__head">` +
      `<nav class="note__crumbs" aria-label="Vị trí trong lịch sử"><ol>` +
      (crumbs.length ? crumbs.map((c) => `<li>${link(c)}</li>`).join('') : `<li><span>Trang đầu</span></li>`) +
      `</ol></nav>` +
      `<button class="btn btn--icon note__close" type="button" aria-label="Đóng ghi chú">${inkIcon('close')}</button>` +
      `</header>` +
      `<div class="note__scroll" id="note-scroll">` +
      `<p class="note__type label">${typeIcon(n.type)}<span>${escapeHtml(t.label)}</span></p>` +
      `<h2 class="note__title" id="note-title" tabindex="-1">${escapeHtml(n.title)}</h2>` +
      (meta.length ? `<p class="note__meta">${meta.map((m, i) => `<span class="${i === 0 && years(n) ? 'num' : ''}">${escapeHtml(m)}</span>`).join(' · ')}</p>` : '') +
      figure(n) +
      (n.aliases?.length ? `<p class="note__aka"><span class="label">Còn gọi</span> ${n.aliases.map((a) => `<i>${escapeHtml(a)}</i>`).join(', ')}</p>` : '') +
      (n.where
        ? `<p class="note__where">${inkIcon('pin', 'icon note__pin')}<span class="label">${escapeHtml(whereLabel(n))}</span> <span>${escapeHtml(n.where)}</span></p>`
        : '') +
      (onMap
        ? `<p class="note__mapline"><button class="chip note__map" type="button" data-map="${n.id}">${inkIcon(n.loc ? 'pin' : 'map')}` +
          `<span>${n.loc ? 'Xem trên bản đồ' : 'Bản đồ thời kỳ'}</span></button></p>`
        : '') +
      `<div class="note__main">${mainHtml(n, b)}</div>` +
      (prev || next ? `<nav class="note__seq" aria-label="Kế tục">${step(prev, 'prev')}${step(next, 'next')}</nav>` : '') +
      groups.map(([type, list]) => section(TYPES[type].label, list.length, `<ul class="note__list">${list.map(item).join('')}</ul>`)).join('') +
      (back.length ? section('Được nhắc đến trong', back.length, `<ul class="note__list">${back.map(item).join('')}</ul>`, 'note__section--back') : '') +
      section('Đồ thị cục bộ', 0, localGraph(store, n), 'note__section--local') +
      (n.file ? `<p class="note__file" title="Tệp ghi chú trong vault Obsidian">vault/${escapeHtml(n.file)}</p>` : '') +
      `</div>`;
  }

  /**
   * Rê chuột / focus vào số trích dẫn: hiện nguồn ngay trong chú thích nổi (title). Đặt khi cần
   * (lần đầu chạm tới số đó) thay vì cho tất cả số ngay lúc mở — ghi chú dài có hàng trăm số.
   */
  function titleFootnote(e) {
    const a = e.target.closest?.('.fn-ref');
    if (!a || a.title || !body) return;
    const src = body.sources?.[Number(a.dataset.fn) - 1];
    if (src) a.title = `[${a.dataset.fn}] ${plain(src)}`;
  }
  el.addEventListener('pointerover', titleFootnote);
  el.addEventListener('focusin', titleFootnote);
  // gắn sẵn chú thích nổi cho mọi số trích dẫn lúc trình duyệt rảnh (không chặn khung hình đầu)
  const whenIdle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  function titleAll() {
    const b = body;
    whenIdle(
      () => {
        if (body !== b) return;
        for (const a of el.querySelectorAll('.note__body .fn-ref:not([title])')) titleFootnote({ target: a });
      },
      { timeout: 600 },
    );
  }

  /** Cuộn trong tấm ghi chú tới phần tử, sáng lên một nhịp và nhận focus (không đổi địa chỉ). */
  function jumpTo(target) {
    if (!target) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    target.classList.remove('is-target');
    void target.offsetWidth; // chạy lại hoạt ảnh sáng lên
    target.classList.add('is-target');
    target.focus({ preventScroll: true });
  }

  function renderMissing() {
    el.innerHTML =
      `<header class="note__head"><nav class="note__crumbs" aria-label="Vị trí trong lịch sử"><ol><li><a href="#/">Trang đầu</a></li></ol></nav>` +
      `<button class="btn btn--icon note__close" type="button" aria-label="Đóng ghi chú">${inkIcon('close')}</button></header>` +
      `<div class="note__scroll"><h2 class="note__title" id="note-title" tabindex="-1">Không tìm thấy ghi chú</h2>` +
      `<p class="note__meta">Địa chỉ này không ứng với trang sử nào trong vault. Hãy chọn một mục trong mục lục hoặc trên đồ thị.</p></div>`;
  }

  function show() {
    el.classList.add('is-open');
    el.inert = false;
  }

  // điều hướng bằng các liên kết bên trong tấm ghi chú
  el.addEventListener('click', (e) => {
    if (e.target.closest('.note__close')) {
      onClose?.();
      return;
    }
    if (e.target.closest('[data-retry]')) {
      const id = current;
      current = null;
      reopen(id);
      return;
    }
    const mapBtn = e.target.closest('[data-map]');
    if (mapBtn) {
      onMap?.(mapBtn.dataset.map, mapBtn);
      return;
    }
    // số trích dẫn [n] → mục nguồn tương ứng; ↩ → về chỗ trích dẫn đầu tiên
    const fn = e.target.closest('a.fn-ref, a.fn-back');
    if (fn && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      if (fn.classList.contains('fn-ref')) jumpTo(el.querySelector(`#fn-${CSS.escape(current)}-${fn.dataset.fn}`));
      else jumpTo(el.querySelector(`.fn-ref[data-fn="${fn.dataset.fnBack}"]`));
      return;
    }
    const a = e.target.closest('a[data-id]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate?.(a.dataset.id);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose?.();
    }
  });
  el.inert = true;

  const api = {
    el,
    /** Mở ghi chú `id`; `focus` = chuyển focus tới tiêu đề (khi người dùng đi từ liên kết trong ghi chú). */
    open(id, { focus = false } = {}) {
      const n = store.get(id);
      if (!n) return this.missing();
      if (current !== id) {
        current = id;
        body = store.peekBody(id);
        render(n, body);
        if (body) titleAll();
        else {
          store.body(id).then(
            (b) => current === id && fill(n, b),
            () => {
              if (current !== id) return;
              const main = el.querySelector('.note__main');
              if (main)
                main.innerHTML =
                  `<p class="note__loading is-error" role="alert">Không tải được nội dung trang sử này. ` +
                  `<button class="chip" type="button" data-retry>Thử lại</button></p>`;
            },
          );
        }
        // tải trước các ghi chú kề bên — bấm "Trước / Sau", cha, con sẽ mở tức thì
        const kids = (store.children.get(id) || []).slice(0, 6).map((k) => k.id);
        const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
        idle(() => store.prefetch([n.prev, n.next, n.parent, ...kids]));
      }
      show();
      el.querySelector('.note__scroll').scrollTop = 0;
      if (focus) el.querySelector('#note-title').focus({ preventScroll: true });
    },
    missing() {
      current = null;
      body = null;
      renderMissing();
      show();
    },
    close() {
      if (!el.classList.contains('is-open')) return;
      el.classList.remove('is-open');
      el.inert = true;
      current = null;
      body = null;
    },
    isOpen: () => el.classList.contains('is-open'),
    get current() {
      return current;
    },
  };
  const reopen = (id) => api.open(id);
  return api;
}
