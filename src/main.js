import './fonts.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/sidebar.css';
import './styles/graph.css';
import './styles/timeline.css';
import './styles/note.css';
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

const $ = (id) => document.getElementById(id);

// Bước 1: dựng khung giấy — vân giấy, mép xé, khung bản đồ.
applyPaper();
deckleAll();
mountPlateFrame($('plate'), $('plate-frame'));
const drawer = mountDrawer($('btn-menu'), $('sidebar'));

window.__lichsu = { ready: false };

// Bước 2: nạp dữ liệu node (dựng từ vault Obsidian) → mục lục + chú giải.
async function init() {
  const store = await loadGraph();
  mountLegend($('legend'), store);
  const tree = mountTree($('tree'), store, {
    onSelect: (id) => {
      document.dispatchEvent(new CustomEvent('lichsu:select', { detail: { id, source: 'tree' } }));
      if (matchMedia('(max-width: 860px)').matches) drawer.close();
    },
  });

  // Bước 3: đồ thị lực kiểu Obsidian trên tờ bản đồ.
  const card = createHoverCard($('plate'));
  const graph = createGraph($('graph'), store, {
    onSelect: (id) => document.dispatchEvent(new CustomEvent('lichsu:select', { detail: { id, source: 'graph' } })),
    onHover: (d, pos) => card.update(d, pos),
  });
  $('btn-zoom-in').addEventListener('click', () => graph.zoomBy(1.5));
  $('btn-zoom-out').addEventListener('click', () => graph.zoomBy(1 / 1.5));
  $('btn-zoom-fit').addEventListener('click', () => graph.fit());

  // Bước 5: tấm ghi chú + định tuyến #/n/<slug>. Chọn node ở bất kỳ đâu (mục lục, đồ thị, liên
  // kết trong ghi chú) đều đi qua địa chỉ → Back/Forward của trình duyệt đi lại giữa các ghi chú.
  const select = (id, source) => document.dispatchEvent(new CustomEvent('lichsu:select', { detail: { id, source } }));
  const atlas = $('atlas');
  const status = $('status');
  const note = mountNote($('note'), store, {
    onNavigate: (id) => select(id, 'note'),
    onClose: () => router.go(null, 'note'),
  });

  /** Phần đồ thị bị tấm ghi chú che (mép phải trên máy tính, đáy trên điện thoại). */
  function noteInset() {
    if (!note.isOpen()) return {};
    atlas.style.setProperty('--note-px', `${note.el.offsetWidth}px`);
    const c = $('graph').getBoundingClientRect();
    if (matchMedia('(max-width: 860px)').matches) {
      const top = window.innerHeight - 8 - note.el.offsetHeight;
      return { bottom: Math.max(0, c.bottom - top + 12) };
    }
    const left = atlas.getBoundingClientRect().left + note.el.offsetLeft;
    return { right: Math.max(0, c.right - left + 12) };
  }

  const router = createRouter({
    onRoute: ({ id, bad }, source) => {
      const n = id && store.get(id);
      if (n) {
        note.open(id, { focus: source === 'note' });
        atlas.classList.add('has-note');
        graph.setInset(noteInset());
        if (source !== 'tree') tree.highlight(id);
        graph.select(id, { center: source !== 'graph' });
        // bấm trên đồ thị thì không bay camera, nhưng đừng để tấm ghi chú che mất node vừa bấm
        if (source === 'graph') graph.ensureVisible(id);
        status.textContent = `Đang mở ghi chú: ${n.title}`;
        document.title = `${n.title} — Sơ đồ Lịch sử Việt Nam`;
        return;
      }
      tree.highlight(null);
      graph.select(null);
      if (id || bad) {
        note.missing();
        atlas.classList.add('has-note');
        graph.setInset(noteInset());
      } else {
        if (note.isOpen() && note.el.contains(document.activeElement)) $('graph').focus({ preventScroll: true });
        note.close();
        atlas.classList.remove('has-note');
        graph.setInset({});
        if (source !== 'route') status.textContent = 'Đã đóng ghi chú';
      }
      document.title = 'Sơ đồ Lịch sử Việt Nam — từ thời dựng nước đến năm 1975';
    },
  });

  document.addEventListener('lichsu:select', (e) => router.go(e.detail.id, e.detail.source));
  window.addEventListener('resize', () => graph.setInset(noteInset()));
  // Esc: đóng ngăn kéo mục lục (điện thoại) trước, rồi mới đến tấm ghi chú
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (drawer.isOpen()) return;
    if (note.isOpen() && !e.target.closest?.('input, textarea')) router.go(null, 'key');
  });
  router.start();

  Object.assign(window.__lichsu, { store, tree, drawer, graph, card, note, router, ready: true });
}

init().catch((err) => {
  console.error(err);
  $('tree').innerHTML = '<p class="tree__empty is-error" role="alert">Không mở được dữ liệu lịch sử. Hãy chạy <kbd>npm run data</kbd> rồi tải lại trang.</p>';
  window.__lichsu.ready = true;
  window.__lichsu.error = String(err);
});
