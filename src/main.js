import './fonts.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/sidebar.css';
import './styles/graph.css';
import './styles/timeline.css';
import './styles/note.css';
import './styles/settings.css';
import './styles/map.css';
import './styles/lac.css';
import './styles/scenes.css';
import './styles/viewmode.css';
import { applyPaper } from './paper/fibre.js';
import { deckleAll } from './paper/deckle.js';
import { mountPlateFrame } from './ui/plate-frame.js';
import { loadGraph } from './data/store.js';
import { mountTree } from './ui/tree.js';
import { mountLegend } from './ui/legend.js';
import { mountDrawer } from './ui/drawer.js';
import { createGraph } from './graph/graph.js';
import { createHoverCard } from './ui/hovercard.js';
import { mountNote } from './ui/note.js';
import { createRouter } from './router.js';
import { mountLac } from './ui/lac.js';
import { mountScenes } from './ui/scenes.js';
import { mountViewMode } from './ui/viewmode.js';
import { createSettings } from './data/settings.js';
import { mountSearch } from './ui/search.js';
import { mountSettings } from './ui/settings.js';
import { mountTimeline } from './ui/timeline.js';
import { mountMap } from './ui/mapview.js';
import { formatYear } from './lib/text.js';
import { MAX_YEAR } from './lib/types.js';

const $ = (id) => document.getElementById(id);

// Bước 1: dựng khung giấy — vân giấy, mép xé, khung bản đồ.
applyPaper();
deckleAll();
mountPlateFrame($('plate'), $('plate-frame'));
const drawer = mountDrawer($('btn-menu'), $('sidebar'));

window.__lichsu = { ready: false };

// Bước 2: nạp dữ liệu node (dựng từ vault Obsidian) → mục lục + chú giải.
const narrow = () => matchMedia('(max-width: 860px)').matches;

async function init() {
  const store = await loadGraph();
  const settings = createSettings();
  const legend = mountLegend($('legend'), store, {
    onToggle: (type, visible) => settings.toggleType(type, visible),
    showAll: $('legend-show-all'),
    hideAll: $('legend-hide-all'),
    onAll: (visible, types) => {
      settings.set({ hidden: visible ? [] : types });
      $('status').textContent = visible
        ? 'Đã hiện tất cả các loại trên đồ thị'
        : 'Đã ẩn tất cả các loại — bấm từng loại trong chú giải để hiện lại những loại cần xem';
    },
  });
  const tree = mountTree($('tree'), store, {
    onSelect: (id) => {
      document.dispatchEvent(new CustomEvent('lichsu:select', { detail: { id, source: 'tree' } }));
      if (narrow()) drawer.close();
    },
  });

  // Bước 3: đồ thị lực kiểu Obsidian trên tờ bản đồ.
  const card = createHoverCard($('plate'));
  const graph = createGraph($('graph'), store, {
    onSelect: (id) => document.dispatchEvent(new CustomEvent('lichsu:select', { detail: { id, source: 'graph' } })),
    onHover: (d, pos) => {
      card.update(d, pos);
      if (d) store.prefetch(d.id); // rê chuột lên node: tải trước thân bài, bấm vào là mở ngay
    },
    options: settings.get(),
    hidden: settings.get().hidden,
  });
  $('btn-zoom-in').addEventListener('click', () => graph.zoomBy(1.5));
  $('btn-zoom-out').addEventListener('click', () => graph.zoomBy(1 / 1.5));
  $('btn-zoom-fit').addEventListener('click', () => graph.fit());

  // Bước 5: tấm ghi chú + định tuyến #/n/<slug>. Chọn node ở bất kỳ đâu (mục lục, đồ thị, liên
  // kết trong ghi chú) đều đi qua địa chỉ → Back/Forward của trình duyệt đi lại giữa các ghi chú.
  const select = (id, source) => document.dispatchEvent(new CustomEvent('lichsu:select', { detail: { id, source } }));
  const atlas = $('atlas');
  const status = $('status');

  // Bước 6: tìm kiếm (Ctrl K, "/"), bộ lọc theo loại (chú giải), bảng cài đặt đồ thị.
  const search = mountSearch({
    input: $('search-input'),
    clear: $('search-clear'),
    panel: $('search-panel'),
    list: $('search-results'),
    heading: $('search-label'),
    empty: $('search-empty'),
    browse: $('browse'),
    store,
    isHiddenType: (type) => settings.get().hidden.includes(type),
    onChoose: (id) => {
      select(id, 'search');
      if (narrow()) drawer.close();
    },
    announce: (text) => (status.textContent = text),
  });
  const panel = mountSettings($('settings'), $('btn-settings'), settings, store);
  legend.sync(settings.get().hidden);

  // Bước 7: dòng thời gian — bố cục xếp node theo năm (mỗi loại một làn) + thanh "Đến năm".
  const SUBTITLE = {
    web: $('plate-sub').textContent,
    time: 'Trục ngang là năm · mỗi làn một loại · dải giấy dài bằng thời gian tồn tại, trị vì',
  };
  const layoutButtons = { web: $('btn-layout-web'), time: $('btn-layout-time') };
  function applyLayout(mode, { animate = true } = {}) {
    for (const [k, b] of Object.entries(layoutButtons)) b.setAttribute('aria-pressed', String(k === mode));
    atlas.classList.toggle('is-timeline', mode === 'time');
    $('plate-sub').textContent = SUBTITLE[mode];
    graph.setLayout(mode, { animate });
  }
  for (const [mode, b] of Object.entries(layoutButtons)) b.addEventListener('click', () => settings.set({ layout: mode }));
  applyLayout(settings.get().layout, { animate: false });

  const timeline = mountTimeline({
    track: $('timeline-track'),
    output: $('year-value'),
    play: $('btn-play'),
    scale: graph.timeScale,
    store,
    onChange: (y) => graph.setYearCap(y),
    announce: (y) =>
      (status.textContent =
        y >= MAX_YEAR ? `Đến năm 1975: toàn bộ ${graph.countVisible()} trang sử` : `Đến năm ${formatYear(y)}: ${graph.countVisible()} trang sử đã diễn ra`),
  });

  settings.on((state, patch) => {
    graph.setFilter(state.hidden);
    graph.setOptions(state);
    legend.sync(state.hidden);
    panel.sync(state);
    search.refresh();
    if ('layout' in patch && state.layout !== graph.layout) {
      applyLayout(state.layout);
      status.textContent = state.layout === 'time' ? 'Bố cục dòng thời gian: các trang sử xếp theo năm' : 'Bố cục mạng lưới: mặt trống đồng';
    }
  });

  function openSearch() {
    if (narrow() && !drawer.isOpen()) drawer.open();
    search.focus();
  }
  $('btn-search').addEventListener('click', openSearch);
  if (/Mac|iPhone|iPad/.test(navigator.platform)) $('btn-search').querySelector('kbd').textContent = '⌘ K';
  document.addEventListener('keydown', (e) => {
    if (map.isOpen()) return; // hộp bản đồ đang mở: trang phía sau trơ, phím tắt không áp dụng
    const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
    if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      openSearch();
    } else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openSearch();
    }
  });
  const note = mountNote($('note'), store, {
    onNavigate: (id) => select(id, 'note'),
    onClose: () => router.go(null, 'note'),
    onMap: (id, opener) => map.open({ id, focus: id, opener }),
  });

  // Bước 11: bản đồ theo thời kỳ — mở từ thanh công cụ (thời kỳ của ghi chú đang xem) hoặc từ
  // nút "Xem trên bản đồ" trong ghi chú (chỉ ngay vị trí của ghi chú đó).
  const map = mountMap($('map-dialog'), store, { onOpenNote: (id) => select(id, 'map') });
  $('btn-map').addEventListener('click', () => map.open({ id: router.current().id, opener: $('btn-map') }));

  /** Phần đồ thị bị tấm ghi chú che (mép phải trên máy tính, đáy trên điện thoại). */
  function noteInset() {
    if (!note.isOpen() || !view.state.note) return {};
    atlas.style.setProperty('--note-px', `${note.el.offsetWidth}px`);
    const c = $('graph').getBoundingClientRect();
    if (narrow()) {
      const top = window.innerHeight - 8 - note.el.offsetHeight;
      return { bottom: Math.max(0, c.bottom - top + 12) };
    }
    const left = atlas.getBoundingClientRect().left + note.el.offsetLeft;
    return { right: Math.max(0, c.right - left + 12) };
  }

  // Bước 20: đóng / mở các khung (tiêu đề, mục lục, dòng thời gian, ghi chú) để mở rộng phần nhìn
  const view = mountViewMode({
    app: $('app'),
    button: $('btn-view'),
    panel: $('viewmenu'),
    tab: $('note-tab'),
    noteTitle: () => (note.isOpen() ? $('note-title')?.textContent || '' : ''),
    onChange: () => {
      syncNote();
      // khung đồ thị vừa rộng / hẹp lại: chờ canvas đổi cỡ rồi đưa node đang chọn (hoặc toàn cảnh)
      // về giữa phần nhìn mới
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const id = graph.selected;
          if (id) graph.select(id, { center: true });
          else graph.fit();
        }),
      );
    },
  });
  /** Tấm ghi chú đang mở và đang hiện (không thu gọn) → khung đồ thị nhường chỗ cho nó. */
  function syncNote() {
    const open = note.isOpen();
    atlas.classList.toggle('has-note', open && view.state.note);
    atlas.classList.toggle('note-folded', open && !view.state.note);
    view.refresh();
    graph.setInset(noteInset());
  }

  // nền cảnh chuyển động cho vài trang sử đặc biệt (thay mặt trống đồng phía sau đồ thị)
  const scenes = mountScenes($('plate'), { onChange: (key) => graph.setScene(!!key) });
  const router = createRouter({
    onRoute: ({ id, bad }, source) => {
      const n = id && store.get(id);
      scenes.show(n ? id : null);
      if (n) {
        // focus về đầu ghi chú khi đi từ liên kết trong ghi chú, hoặc khi ngăn kéo mục lục / tìm
        // kiếm vừa đóng lại trên điện thoại (để focus không lạc vào phần đã ẩn)
        note.open(id, { focus: source === 'note' || source === 'map' || (narrow() && (source === 'search' || source === 'tree')) });
        syncNote();
        if (source !== 'tree') tree.highlight(id);
        search.setCurrent(id);
        if (narrow() && panel.isOpen()) panel.close({ restoreFocus: false });
        graph.select(id, { center: source !== 'graph' });
        // bấm trên đồ thị thì không bay camera, nhưng đừng để tấm ghi chú che mất node vừa bấm
        if (source === 'graph') graph.ensureVisible(id);
        status.textContent = `Đang mở ghi chú: ${n.title}`;
        document.title = `${n.title} — Sơ đồ Lịch sử Việt Nam`;
        return;
      }
      tree.highlight(null);
      search.setCurrent(null);
      graph.select(null);
      if (id || bad) {
        note.missing();
        syncNote();
      } else {
        if (note.isOpen() && note.el.contains(document.activeElement)) $('graph').focus({ preventScroll: true });
        note.close();
        syncNote();
        if (source !== 'route') status.textContent = 'Đã đóng ghi chú';
      }
      document.title = 'Sơ đồ Lịch sử Việt Nam — từ thời dựng nước đến năm 1975';
    },
  });

  document.addEventListener('lichsu:select', (e) => router.go(e.detail.id, e.detail.source));
  // rê chuột / focus lên bất kỳ liên kết tới ghi chú (mục lục, kết quả tìm, liên kết trong bài)
  // → tải trước thân bài của ghi chú đó
  const warm = (e) => {
    const a = e.target.closest?.('[data-id]');
    if (a?.dataset.id) store.prefetch(a.dataset.id);
  };
  document.addEventListener('pointerover', warm, { passive: true });
  document.addEventListener('focusin', warm);
  window.addEventListener('resize', () => graph.setInset(noteInset()));
  // Esc: đóng ngăn kéo mục lục (điện thoại) trước, rồi mới đến tấm ghi chú
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || map.isOpen()) return;
    if (drawer.isOpen()) return;
    if (note.isOpen() && !e.target.closest?.('input, textarea, #settings')) router.go(null, 'key');
  });
  router.start();

  const lac = mountLac();
  Object.assign(window.__lichsu, { lac, scenes, view, store, tree, drawer, graph, card, note, router, search, settings, panel, legend, timeline, map, ready: true });
}

init().catch((err) => {
  console.error(err);
  $('tree').innerHTML = '<p class="tree__empty is-error" role="alert">Không mở được dữ liệu lịch sử. Hãy chạy <kbd>npm run data</kbd> rồi tải lại trang.</p>';
  window.__lichsu.ready = true;
  window.__lichsu.error = String(err);
});
