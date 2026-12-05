// Ô tìm kiếm ở cột trái theo mẫu WAI-ARIA "combobox + listbox": gõ là danh sách kết quả thay chỗ
// mục lục (như khung Search của Obsidian); ↑ ↓ chọn, Enter mở ghi chú, Esc xoá ô tìm. Gõ không dấu
// vẫn tìm được; gõ một năm ("1288", "179 TCN") để xem những gì đang diễn ra năm đó.
import { createSearch, matchRanges } from '../lib/search.js';
import { TYPES } from '../lib/types.js';
import { escapeHtml, formatRange, formatYear } from '../lib/text.js';
import { typeIcon } from './icons.js';

const LIMIT = 50;
const years = (n) => (n.type === 'overview' ? '' : formatRange(n.start, n.end, { approx: n.approx }));

/** Chữ có các đoạn [đầu, cuối) được tô như vệt bút nhũ trên giấy. */
function marked(text, ranges) {
  let out = '';
  let at = 0;
  for (const [a, b] of ranges) {
    out += escapeHtml(text.slice(at, a)) + `<mark>${escapeHtml(text.slice(a, b))}</mark>`;
    at = b;
  }
  return out + escapeHtml(text.slice(at));
}

export function mountSearch({ input, clear, panel, list, heading, empty, browse, store, onChoose, announce, isHiddenType }) {
  const engine = createSearch(store.nodes);
  let results = [];
  let active = -1;
  let current = null; // ghi chú đang mở — đánh dấu trong danh sách
  let query = '';
  let timer = 0;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');

  /** Dòng phụ dưới tên: vì sao khớp (tên khác, đoạn tóm tắt) hoặc nằm trong đâu. */
  function context(n, hit) {
    const t = TYPES[n.type];
    const parent = store.get(n.parent);
    const where = [t.short, parent && parent.type !== 'overview' ? parent.title : null].filter(Boolean).map(escapeHtml).join(' · ');
    if (hit.field === 'alias') return `Còn gọi <i>${marked(hit.text, matchRanges(hit.text, query))}</i>`;
    if (hit.field === 'summary') return `${escapeHtml(hit.snippet.before)}<mark>${escapeHtml(hit.snippet.match)}</mark>${escapeHtml(hit.snippet.after)}`;
    return where;
  }

  function option({ n, hit }, i) {
    // chỉ tô tên khi chính tên là chỗ khớp (khớp tên khác / tóm tắt thì tô ở dòng phụ)
    const title = hit.field === 'title' || hit.field === 'words' ? marked(n.title, matchRanges(n.title, query)) : escapeHtml(n.title);
    const cls = ['result', n.id === current && 'is-current', isHiddenType?.(n.type) && 'is-filtered'].filter(Boolean).join(' ');
    const y = years(n);
    return (
      `<li role="option" id="sr-${n.id}" class="${cls}" data-id="${n.id}" data-index="${i}" aria-selected="false">` +
      typeIcon(n.type) +
      `<span class="result__text"><span class="result__title">${title}</span>` +
      `<span class="result__ctx${hit.field === 'summary' ? ' result__ctx--quote' : ''}">${context(n, hit)}</span></span>` +
      (y ? `<span class="result__years num">${escapeHtml(y)}</span>` : '') +
      `</li>`
    );
  }

  function setActive(i, { scroll = true } = {}) {
    list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    active = results.length ? Math.max(0, Math.min(results.length - 1, i)) : -1;
    const li = active >= 0 ? list.children[active] : null;
    if (li) {
      li.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', li.id);
      if (scroll) li.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function update() {
    query = input.value;
    const on = query.trim().length > 0;
    panel.hidden = !on;
    browse.hidden = on;
    clear.hidden = !query;
    results = on ? engine.query(query, { limit: LIMIT + 1 }) : [];
    const more = results.length > LIMIT;
    results = results.slice(0, LIMIT);
    input.setAttribute('aria-expanded', String(on && results.length > 0));
    list.innerHTML = results.map(option).join('');
    list.scrollTop = 0;
    setActive(0); // kết quả tốt nhất được chọn sẵn: gõ rồi Enter là mở
    clearTimeout(timer);
    if (!on) return;

    const year = results[0]?.hit.field === 'year' ? results[0].hit.year : null;
    const count = `${results.length}${more ? '+' : ''}`;
    heading.innerHTML = year != null
      ? `Năm <span class="num">${escapeHtml(formatYear(year))}</span> <span class="results__count num">${count} trang sử</span>`
      : `Kết quả <span class="results__count num">${count}</span>`;
    empty.hidden = results.length > 0;
    if (!results.length) {
      empty.innerHTML =
        `Không thấy ghi chú nào khớp với “${escapeHtml(query.trim())}”. ` +
        `Thử gõ không dấu, tên khác (vd. <i>Trần Khâm</i>), hoặc một năm (vd. <i>1288</i>, <i>179 TCN</i>).`;
    }
    // đọc số kết quả sau khi người dùng ngừng gõ một chút (tránh đọc dồn dập từng phím)
    timer = setTimeout(() => announce?.(results.length ? `${count} kết quả cho “${query.trim()}”` : 'Không có kết quả'), 450);
  }

  function choose(i) {
    const r = results[i];
    if (!r) return;
    setActive(i);
    setCurrent(r.n.id);
    onChoose?.(r.n.id);
  }

  function setCurrent(id) {
    current = id;
    for (const li of list.children) li.classList.toggle('is-current', li.dataset.id === id);
  }

  function reset() {
    input.value = '';
    update();
  }

  input.addEventListener('input', update);
  input.addEventListener('keydown', (e) => {
    const page = Math.max(1, Math.floor(list.clientHeight / 52));
    const move = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page }[e.key];
    if (move && results.length) {
      e.preventDefault();
      setActive(active + move);
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(active);
    } else if (e.key === 'Escape' && input.value) {
      // Esc lần đầu: xoá ô tìm, trả lại mục lục (không đóng thêm thứ gì khác)
      e.preventDefault();
      e.stopPropagation();
      reset();
    }
  });
  // bấm vào kết quả không làm ô tìm mất focus → bàn phím dùng tiếp được ngay
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) choose(Number(li.dataset.index));
  });
  clear.addEventListener('click', () => {
    reset();
    input.focus();
  });
  update();

  return {
    /** Đưa focus vào ô tìm (Ctrl K, "/", nút Tìm kiếm); bôi đen chữ cũ để gõ đè. */
    focus() {
      input.focus({ preventScroll: true });
      input.select();
    },
    setCurrent,
    /** Vẽ lại danh sách (vd. khi bộ lọc loại thay đổi) mà giữ nguyên dòng đang chọn. */
    refresh() {
      const keep = active;
      if (!query.trim()) return;
      const top = list.scrollTop;
      list.innerHTML = results.map(option).join('');
      list.scrollTop = top;
      setActive(keep, { scroll: false });
    },
    reset,
    get results() {
      return results;
    },
  };
}
