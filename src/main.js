import './fonts.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/sidebar.css';
import './styles/graph.css';
import './styles/timeline.css';
import { applyPaper } from './paper/fibre.js';
import { deckleAll } from './paper/deckle.js';
import { mountPlateFrame } from './ui/plate-frame.js';
import { loadGraph } from './data/store.js';
import { mountTree } from './ui/tree.js';
import { mountLegend } from './ui/legend.js';
import { mountDrawer } from './ui/drawer.js';
import { createGraph } from './graph/graph.js';
import { createHoverCard } from './ui/hovercard.js';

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

  // Một node được chọn ở bất kỳ đâu → mục lục và đồ thị cùng cập nhật.
  document.addEventListener('lichsu:select', (e) => {
    const { id, source } = e.detail;
    if (source !== 'tree') tree.highlight(id);
    graph.select(id, { center: source !== 'graph' });
  });

  Object.assign(window.__lichsu, { store, tree, drawer, graph, card, ready: true });
}

init().catch((err) => {
  console.error(err);
  $('tree').innerHTML = '<p class="tree__empty is-error" role="alert">Không mở được dữ liệu lịch sử. Hãy chạy <kbd>npm run data</kbd> rồi tải lại trang.</p>';
  window.__lichsu.ready = true;
  window.__lichsu.error = String(err);
});
