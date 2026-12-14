// Đồ thị lực kiểu Obsidian trên <canvas>: d3-force mô phỏng, d3-zoom phóng to/kéo nền,
// d3-drag kéo từng node; rê chuột làm sáng node + láng giềng; bấm để chọn.
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { drag as d3drag } from 'd3-drag';
import { select } from 'd3-selection';
import { interpolateZoom } from 'd3-interpolate';
import { TYPES, MAX_YEAR } from '../lib/types.js';
import { createTimeScale } from '../lib/timescale.js';
import { rng, hashString } from '../paper/rng.js';
import { radialTargets, timeTargets } from './layout.js';
import { drawGraph, labelSize, displayRadius } from './render.js';

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const K_MIN = 0.06;
const K_MAX = 5;
// lực kéo về vị trí đích theo độ sâu: vòng thời kỳ giữ chặt, các vòng ngoài lỏng dần
const TARGET_PULL = [0, 0.3, 0.12, 0.05, 0.03, 0.02];

/** Tuỳ chọn hiển thị + lực (bảng "Cài đặt đồ thị"); các hệ số đều nhân với giá trị gốc. */
export const GRAPH_OPTIONS = { nodeSize: 1, linkWidth: 1, labels: 0, drum: true, refs: true, charge: 1, distance: 1, pull: 1 };
const FORCE_KEYS = ['charge', 'distance', 'pull'];

export function createGraph(canvas, store, { onSelect, onHover, padding, options = {}, hidden = [] } = {}) {
  const ctx = canvas.getContext('2d');
  const opts = { ...GRAPH_OPTIONS };
  for (const k of Object.keys(GRAPH_OPTIONS)) if (k in options) opts[k] = options[k];
  let hiddenTypes = new Set(hidden); // loại node đang bị bộ lọc ẩn
  // lề vùng vẽ: chừa chỗ cho tiêu đề tờ bản đồ (trên) và cụm nút phóng (trái); màn hẹp thì
  // nút phóng nằm góc dưới, nên chừa lề dưới thay cho lề trái
  // `inset` = phần khung nhìn đang bị che (vd. tấm ghi chú ở mép phải / đáy) — cộng thêm vào lề
  let inset = {};
  const padFor = (w) => {
    const base = w < 600 ? { top: 64, right: 12, bottom: 70, left: 12 } : { top: 92, right: 36, bottom: 36, left: 84 };
    for (const side of ['top', 'right', 'bottom', 'left']) base[side] += inset[side] || 0;
    return { ...base, ...padding };
  };
  const box = canvas.getBoundingClientRect();
  let pad = padFor(box.width);

  // —— node & cạnh cho mô phỏng (giữ tham chiếu tới dữ liệu gốc ở n.data)
  const nodes = store.nodes.map((d) => {
    const t = TYPES[d.type];
    const degree = store.degree(d.id);
    return { id: d.id, data: d, type: d.type, depth: d.depth, degree, r: 2.5 + 3.4 * t.size + 0.8 * Math.sqrt(degree), font: labelSize(d) };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links = store.links.map((l) => ({ source: l.source, target: l.target, kind: l.kind }));
  // láng giềng kèm kiểu cạnh — để làm sáng đúng những gì đang hiện (ẩn liên kết tham chiếu, lọc loại)
  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const l of store.links) {
    adj.get(l.source)?.push({ id: l.target, kind: l.kind });
    adj.get(l.target)?.push({ id: l.source, kind: l.kind });
  }
  const neighborsOf = (id) =>
    new Set(
      (adj.get(id) || [])
        .filter((e) => (opts.refs || e.kind !== 'ref') && !byId.get(e.id)?.hidden && !byId.get(e.id)?.future)
        .map((e) => e.id),
    );

  // mặt trống hơi bầu dục theo khung nhìn (làm tròn để ảnh chụp tất định), diện tích giữ nguyên
  const free = Math.max(1, box.width - pad.left - pad.right) / Math.max(1, box.height - pad.top - pad.bottom);
  const aspect = Math.round(Math.min(1.5, Math.max(0.7, free)) * 20) / 20;
  const ring = 90 + 14 * Math.sqrt(nodes.length);
  const targets = radialTargets(store, { ring, aspect });
  const webTargets = new Map();
  for (const n of nodes) {
    const t = targets.get(n.id) || { x: 0, y: 0 };
    const r = rng(hashString(n.id));
    webTargets.set(n.id, { x: t.x, y: t.y, span: 0 });
    n.tx = t.x;
    n.ty = t.y;
    n.span = 0; // bề dài dải thời gian (chỉ có ở bố cục dòng thời gian)
    // khởi đầu gần tâm rồi "nở" ra như bông hoa — tất định, ảnh chụp lặp lại được
    n.x = t.x * 0.3 + (r() - 0.5) * 20;
    n.y = t.y * 0.3 + (r() - 0.5) * 20;
  }
  const root = store.root && byId.get(store.root.id);
  if (root) {
    root.fx = 0;
    root.fy = 0;
  }

  // các lực đọc hệ số từ `opts` mỗi khi được khởi tạo lại (xem setOptions); ở bố cục dòng thời
  // gian chỉ còn lực kéo mạnh về vị trí đích (vị trí đã được xếp sẵn theo năm, không cần đẩy nhau)
  let layout = 'web';
  const timeMode = () => layout === 'time';
  const pullOf = (d) => (timeMode() ? 0.3 : TARGET_PULL[Math.min(d.depth, 5)] * opts.pull);
  const linkForce = forceLink(links)
    .id((d) => d.id)
    .distance((l) => {
      // cạnh nối gốc giữ đúng bán kính vòng của mặt trống, không co giãn theo cài đặt
      if (l.source === root) return Math.hypot(l.target.tx, l.target.ty);
      if (l.target === root) return Math.hypot(l.source.tx, l.source.ty);
      if (l.kind === 'ref') return 110 * opts.distance;
      const big = l.source.type === 'period' || l.target.type === 'period';
      return ((l.kind === 'seq' ? 24 : big ? 44 : 36) + l.source.r + l.target.r) * opts.distance;
    })
    .strength((l) => (l.kind === 'ref' ? 0.02 : l.kind === 'seq' ? 0.22 : l.source === root || l.target === root ? 0.08 : 0.45));
  const chargeForce = forceManyBody()
    .strength((d) => -(26 + (d.type === 'period' ? 34 : 24) * TYPES[d.type].size) * opts.charge)
    .distanceMax(460);
  const collideForce = forceCollide((d) => d.r + (d.type === 'period' ? 8 : 5));
  const pullX = forceX((d) => d.tx).strength(pullOf);
  const pullY = forceY((d) => d.ty).strength(pullOf);
  const sim = forceSimulation(nodes)
    .force('link', linkForce)
    .force('charge', chargeForce)
    .force('collide', collideForce)
    .force('x', pullX)
    .force('y', pullY)
    .alphaDecay(0.022)
    .stop();
  // Tự chạy mô phỏng theo thời gian thực thay cho bộ hẹn giờ của d3 (một nhịp / khung hình):
  // khi khung hình thưa (máy yếu, trang đang dựng ghi chú) thì bù thêm nhịp, nên bố cục vẫn
  // ổn định sau chừng ấy giây chứ không kéo dài theo số khung hình.
  const TICK_MS = 1000 / 60;
  let simRaf = 0;
  let simLast = 0;
  function runSim() {
    if (simRaf) return;
    simLast = 0;
    simRaf = requestAnimationFrame(simStep);
  }
  function simStep(now) {
    simRaf = 0;
    const n = simLast ? Math.min(4, Math.max(1, Math.round((now - simLast) / TICK_MS))) : 1;
    simLast = now;
    // luôn ít nhất một nhịp (như d3): khi kéo node, alphaTarget nâng alpha lên lại từ đây
    for (let i = 0; i < n; i++) {
      sim.tick();
      if (sim.alpha() < sim.alphaMin()) break;
    }
    requestDraw();
    if (sim.alpha() < sim.alphaMin()) simEnd();
    else simRaf = requestAnimationFrame(simStep);
  }

  // —— trạng thái hiển thị
  const view = { width: 0, height: 0, dpr: 1, transform: zoomIdentity };
  const focus = { id: null, neighbors: new Set(), t: 0, target: 0, strength: 1 };
  let hover = null;
  let selected = null;
  let touched = false; // người dùng đã tự phóng to / kéo chưa
  let cam = null; // hoạt ảnh camera đang chạy
  let frame = 0;

  // hoa văn mặt trống vẽ cùng hệ toạ độ với bố cục (cùng bán kính vòng, cùng độ bầu dục)
  const drum = { mode: 'web', ring, sx: Math.sqrt(aspect), sy: 1 / Math.sqrt(aspect) };
  const state = {
    nodes,
    links,
    view,
    focus,
    decor: drum,
    opts,
    cap: null, // "Đến năm": node bắt đầu sau năm này chỉ còn nét in chìm
    fast: false, // camera đang chuyển động: bỏ các lớp trang trí tốn kém, vẽ đủ khi dừng lại
    get hover() {
      return hover;
    },
    get selected() {
      return selected;
    },
  };
  let yearCap = null;
  const yearOf = (n) => n.data.start ?? n.data.year ?? null;

  // —— bố cục dòng thời gian: tính một lần (lần đầu chuyển sang), theo tỉ lệ khung lúc đó
  let time = null;
  function buildTime() {
    const scale = createTimeScale(store.nodes);
    const size = (d) => byId.get(d.id);
    const box = canvas.getBoundingClientRect();
    const frame = Math.max(1.2, Math.min(2.6, (box.width - pad.left - pad.right) / Math.max(1, box.height - pad.top - pad.bottom)));
    let width = Math.max(2600, nodes.length * 14);
    let L = timeTargets(store.nodes, scale, { width, size });
    // trải trục đủ dài để toàn cảnh có tỉ lệ gần với khung bản đồ (ít hàng chồng hơn)
    for (let i = 0; i < 3 && (L.y1 - L.y0 + 160) * frame > width * 1.04; i++) {
      width = (L.y1 - L.y0 + 160) * frame;
      L = timeTargets(store.nodes, scale, { width, size });
    }
    const xOf = (y) => (scale.pos(y) - 0.5) * width;
    const tickCache = new Map();
    return {
      scale,
      targets: L.targets,
      decor: {
        mode: 'time',
        width,
        y0: L.y0 - 46,
        y1: L.y1 + 30,
        lanes: L.lanes,
        bands: scale.bands.map((b) => ({ id: b.id, title: b.short, x0: (b.p0 - 0.5) * width, x1: (b.p1 - 0.5) * width })),
        xOf,
        /** Vạch chia trục ở mức phóng k: hai vạch cách nhau ít nhất ~70px trên màn hình. */
        ticks(k) {
          const key = Math.round(Math.log2(k) * 4);
          if (!tickCache.has(key)) {
            const kk = 2 ** (key / 4);
            tickCache.set(key, scale.ticks(70 / (width * kk)).map((t) => ({ ...t, x: (t.p - 0.5) * width })));
          }
          return tickCache.get(key);
        },
      },
    };
  }

  // mảnh giấy "nhấc lên" khi rê chuột: lò xo nhỏ (hơi vượt rồi lắng lại như giấy bật)
  const lifting = new Set();
  function stepLifts() {
    let moving = false;
    for (const n of lifting) {
      const target = n.id === hover ? 1 : 0;
      if (reduceMotion()) {
        n.lift = target;
        n.liftV = 0;
      } else {
        n.liftV = ((n.liftV || 0) + (target - (n.lift || 0)) * 0.3) * 0.6;
        n.lift = (n.lift || 0) + n.liftV;
        if (Math.abs(target - n.lift) < 0.004 && Math.abs(n.liftV) < 0.004) {
          n.lift = target;
          n.liftV = 0;
        }
      }
      if (n.lift === target && !n.liftV) {
        if (target === 0) lifting.delete(n);
      } else moving = true;
    }
    return moving;
  }

  const stats = { drawMs: 0, frames: 0 };
  const draw = () => {
    frame = 0;
    if (stepLifts()) requestDraw();
    // làm mờ / làm sáng dần khi đổi node đang chú ý
    const step = reduceMotion() ? 1 : 0.16;
    if (focus.t !== focus.target) {
      focus.t = focus.target > focus.t ? Math.min(focus.target, focus.t + step) : Math.max(focus.target, focus.t - step);
      if (focus.t === 0 && focus.target === 0) focus.id = null;
      requestDraw();
    }
    const t0 = performance.now();
    drawGraph(ctx, state);
    stats.drawMs = performance.now() - t0; // thời gian vẽ khung gần nhất — cho kiểm thử hiệu năng
    stats.frames++;
    // thẻ xem trước bám theo node khi camera hoặc node dịch chuyển
    if (hover) onHover?.(byId.get(hover).data, hoverPos(byId.get(hover)));
  };
  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  // —— kích thước canvas theo khung (sắc nét trên màn hình mật độ cao)
  function resize() {
    const rect = canvas.getBoundingClientRect();
    view.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    view.width = Math.max(1, rect.width);
    view.height = Math.max(1, rect.height);
    canvas.width = Math.round(view.width * view.dpr);
    canvas.height = Math.round(view.height * view.dpr);
    pad = padFor(view.width);
    if (!touched && !cam) fit({ animate: false });
    requestDraw();
  }

  // —— phóng to / kéo nền
  const zoomer = d3zoom()
    .scaleExtent([K_MIN, K_MAX])
    .clickDistance(4)
    .on('zoom', (e) => {
      view.transform = e.transform;
      moving();
      if (e.sourceEvent) {
        touched = true;
        cam = null;
      }
      requestDraw();
    });
  // đang kéo / phóng / bay camera → vẽ bản nhẹ; 140 ms sau khung cuối thì vẽ lại bản đầy đủ
  let still = 0;
  function moving() {
    state.fast = true;
    clearTimeout(still);
    still = setTimeout(() => {
      state.fast = false;
      requestDraw();
    }, 140);
  }
  const sel = select(canvas);
  const setTransform = (t) => sel.call(zoomer.transform, t);

  function animateTo(t1, ms = 750) {
    if (reduceMotion() || !view.width) {
      cam = null;
      setTransform(t1);
      return;
    }
    const t0 = view.transform;
    const w = view.width;
    const h = view.height;
    const interp = interpolateZoom(
      [(w / 2 - t0.x) / t0.k, (h / 2 - t0.y) / t0.k, w / t0.k],
      [(w / 2 - t1.x) / t1.k, (h / 2 - t1.y) / t1.k, w / t1.k],
    );
    const duration = Math.min(1400, Math.max(ms, interp.duration * 0.55));
    // mốc bắt đầu = khung hình đầu tiên (không phải lúc gọi): nếu khung đầu đến muộn vì trang
    // đang dựng ghi chú, camera vẫn chạy từ đầu chứ không nhảy cóc một đoạn
    let start = null;
    const token = { t1 }; // giữ đích đến để các lần phóng liên tiếp cộng dồn
    cam = token;
    const step = (now) => {
      if (cam !== token) return;
      start ??= now;
      const p = Math.min(1, (now - start) / duration);
      if (p >= 1) {
        // khung cuối đặt đúng đích, không qua nội suy (tránh sai số dấu phẩy động như k = 1.0999…)
        setTransform(t1);
        cam = null;
        return;
      }
      const [cx, cy, vw] = interp(easeInOut(p));
      const k = w / vw;
      setTransform(zoomIdentity.translate(w / 2 - cx * k, h / 2 - cy * k).scale(k));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Khung bao các node đang hiện; `at` = 'target' để tính theo vị trí đích (khi đổi bố cục). */
  function bounds(list = nodes, at) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const n of list) {
      if (n.hidden) continue;
      const x = at === 'target' ? n.tx : n.x;
      const y = at === 'target' ? n.ty : n.y;
      const half = Math.max(n.r, (n.span || 0) / 2);
      x0 = Math.min(x0, x - half);
      y0 = Math.min(y0, y - n.r);
      x1 = Math.max(x1, x + half);
      y1 = Math.max(y1, y + n.r + n.font * 1.4);
    }
    return x0 === Infinity ? { x0: -100, y0: -100, x1: 100, y1: 100 } : { x0, y0, x1, y1 };
  }

  function fitTransform(list, at) {
    const b = bounds(list, at);
    const w = Math.max(40, view.width - pad.left - pad.right);
    const h = Math.max(40, view.height - pad.top - pad.bottom);
    const kw = w / (b.x1 - b.x0);
    const kh = h / (b.y1 - b.y0);
    let k = Math.min(kw, kh, 2);
    let cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    // dòng thời gian trên khung dọc (điện thoại): vừa theo chiều cao rồi kéo ngang mà đi dọc trục,
    // thay vì thu cả trục thành một dải mảnh — khung mở ở năm "Đến năm" (hoặc node đang chọn)
    if (timeMode() && !list && kh > kw * 1.6) {
      k = Math.min(kh * 0.94, 2);
      const sel = selected && byId.get(selected);
      const want = yearCap != null ? time.decor.xOf(yearCap) : sel ? (at === 'target' ? sel.tx : sel.x) : cx;
      const half = w / 2 / k;
      cx = Math.min(b.x1 - half, Math.max(b.x0 + half, want));
    }
    k = Math.min(K_MAX, Math.max(K_MIN, k));
    return zoomIdentity
      .translate(pad.left + w / 2 - cx * k, pad.top + h / 2 - cy * k)
      .scale(k);
  }

  function fit({ animate = true, list, at } = {}) {
    const t = fitTransform(list, at);
    if (animate) animateTo(t);
    else setTransform(t);
  }

  // —— tìm node dưới con trỏ (toạ độ màn hình trong canvas)
  function nodeAt(px, py) {
    const [x, y] = view.transform.invert([px, py]);
    const k = view.transform.k;
    const slack = 4 / k;
    let best = null;
    let bestD = Infinity;
    for (const n of nodes) {
      if (n.hidden || n.future) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < displayRadius(n, k, opts.nodeSize) / k + slack && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }
  const local = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  function setFocus(id, strength) {
    if (id) {
      if (focus.id !== id) {
        focus.id = id;
        focus.neighbors = neighborsOf(id);
        if (focus.target === 1) focus.t = Math.min(focus.t, 0.6);
      }
      focus.strength = strength;
      focus.target = 1;
    } else focus.target = 0;
    requestDraw();
  }
  const refocus = () => (hover ? setFocus(hover, 1) : selected ? setFocus(selected, 0.55) : setFocus(null));

  function setHover(n) {
    const id = n ? n.id : null;
    if (id === hover) return;
    hover = id;
    if (n) lifting.add(n);
    canvas.style.cursor = n ? 'pointer' : '';
    refocus();
    onHover?.(n ? n.data : null, n ? hoverPos(n) : null);
  }

  /** Vị trí node cho thẻ xem trước + vùng nên tránh che (node và các láng giềng, trong khung nhìn). */
  function hoverPos(n) {
    const p = screenPos(n);
    let [x0, y0, x1, y1] = [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r + 22]; // gồm cả nhãn dưới node
    for (const id of neighborsOf(n.id)) {
      const q = byId.get(id);
      if (!q) continue;
      const s = screenPos(q);
      if (s.x < 0 || s.y < 0 || s.x > view.width || s.y > view.height) continue;
      x0 = Math.min(x0, s.x - s.r);
      y0 = Math.min(y0, s.y - s.r);
      x1 = Math.max(x1, s.x + s.r);
      y1 = Math.max(y1, s.y + s.r + 14); // chừa chỗ nhãn dưới node
    }
    return { ...p, avoid: { x0, y0, x1, y1 } };
  }

  const screenPos = (n) => {
    const [x, y] = view.transform.apply([n.x, n.y]);
    return { x, y, r: displayRadius(n, view.transform.k, opts.nodeSize) };
  };

  // —— kéo node (d3-drag chạy trước d3-zoom; không trúng node thì để zoom kéo nền)
  const dragger = d3drag()
    .container(canvas)
    .clickDistance(4)
    .subject((e) => {
      const n = nodeAt(e.x, e.y);
      return n ? { node: n, x: e.x, y: e.y } : null;
    })
    .on('start', (e) => {
      const n = e.subject.node;
      if (!reduceMotion()) (sim.alphaTarget(0.25), runSim());
      n.fx = n.x;
      n.fy = n.y;
      canvas.style.cursor = 'grabbing';
    })
    .on('drag', (e) => {
      const n = e.subject.node;
      const [x, y] = view.transform.invert([e.x, e.y]);
      n.fx = x;
      n.fy = y;
      if (reduceMotion()) {
        n.x = x;
        n.y = y;
      }
      touched = true;
      requestDraw();
    })
    .on('end', (e) => {
      const n = e.subject.node;
      sim.alphaTarget(0);
      if (n === root && !timeMode()) {
        n.fx = 0;
        n.fy = 0;
      } else {
        n.fx = null;
        n.fy = null;
      }
      canvas.style.cursor = hover ? 'pointer' : '';
      requestDraw();
    });

  sel.call(dragger).call(zoomer).on('dblclick.zoom', null);

  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons) return;
    const [x, y] = local(e);
    setHover(nodeAt(x, y));
  });
  canvas.addEventListener('pointerleave', () => setHover(null));
  canvas.addEventListener('click', (e) => {
    const [x, y] = local(e);
    const n = nodeAt(x, y);
    if (n) {
      setSelected(n.id);
      onSelect?.(n.id);
    }
  });

  // —— bàn phím khi canvas đang được focus
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-roledescription', 'đồ thị');
  canvas.setAttribute(
    'aria-label',
    'Đồ thị lịch sử. Phím cộng, trừ để phóng to, thu nhỏ; phím mũi tên để di chuyển; phím 0 để xem toàn bộ. Dùng mục lục hoặc ô tìm kiếm để mở từng ghi chú.',
  );
  canvas.addEventListener('keydown', (e) => {
    const t = view.transform;
    const pan = (dx, dy) => setTransform(t.translate(dx / t.k, dy / t.k));
    const act = {
      '+': () => zoomBy(1.4),
      '=': () => zoomBy(1.4),
      '-': () => zoomBy(1 / 1.4),
      0: () => fit(),
      ArrowLeft: () => pan(60, 0),
      ArrowRight: () => pan(-60, 0),
      ArrowUp: () => pan(0, 60),
      ArrowDown: () => pan(0, -60),
    }[e.key];
    if (!act) return;
    e.preventDefault();
    touched = true;
    act();
  });

  function zoomBy(f) {
    // bấm "+" hai lần liền: tính từ đích của hoạt ảnh đang chạy chứ không phải khung hiện tại
    const t = cam?.t1 ?? view.transform;
    const k = Math.min(K_MAX, Math.max(K_MIN, t.k * f));
    const cx = view.width / 2;
    const cy = view.height / 2;
    const [wx, wy] = t.invert([cx, cy]);
    touched = true;
    animateTo(zoomIdentity.translate(cx - wx * k, cy - wy * k).scale(k), 320);
  }

  function setSelected(id) {
    selected = id && byId.has(id) ? id : null;
    applyHidden();
    refocus();
  }

  /**
   * Ẩn node theo bộ lọc loại (và nút tổng quan ở bố cục dòng thời gian); node bắt đầu sau năm
   * "Đến năm" thành nét in chìm. Node đang chọn (đang mở ghi chú) luôn hiện đầy đủ.
   */
  function applyHidden() {
    for (const n of nodes) {
      const keep = n.id === selected;
      n.hidden = !keep && (hiddenTypes.has(n.type) || (timeMode() && n === root));
      const y = yearOf(n);
      n.future = !keep && yearCap != null && y != null && y > yearCap;
    }
    if (hover && byId.get(hover).hidden) setHover(null);
    if (focus.id) focus.neighbors = neighborsOf(focus.id);
  }

  let refit = false; // đổi lực xong: vừa khung lại khi bố cục lắng (nếu người dùng chưa tự kéo / phóng)
  let reflow = 0; // hẹn giờ tính lại bố cục (chế độ giảm chuyển động), 0 = không có
  function reheat() {
    if (reduceMotion()) {
      // không hoạt ảnh: tính hết bố cục một lần rồi vẽ — gộp các lần kéo thanh trượt liên tiếp
      clearTimeout(reflow);
      reflow = setTimeout(() => {
        reflow = 0;
        sim.alpha(0.6);
        sim.tick(Math.ceil(Math.log(sim.alphaMin() / 0.6) / Math.log(1 - sim.alphaDecay())));
        if (!touched) fit({ animate: false });
        requestDraw();
      }, 120);
      return;
    }
    refit = !touched;
    sim.alpha(Math.max(sim.alpha(), 0.6));
    runSim();
  }

  /**
   * Dòng thời gian: vạch "Đến năm" vừa ra khỏi khung nhìn (đang phát, kéo thanh, đã phóng gần)
   * → "lật trang": dịch ngang để vạch về 30% khung (đi tới) hoặc 70% (lùi lại), giữ mức phóng.
   */
  function followCap() {
    if (!view.width || cam) return;
    const t = view.transform;
    const x = t.x + time.decor.xOf(yearCap) * t.k;
    const x0 = pad.left + 16;
    const x1 = view.width - pad.right - 16;
    if (x >= x0 && x <= x1) return;
    const to = x > x1 ? x0 + (x1 - x0) * 0.3 : x0 + (x1 - x0) * 0.7;
    // không lật quá hai đầu trục (để trống nửa khung): mép trục dừng ở mép khung nhìn
    const half = (time.decor.width / 2) * t.k;
    const [lo, hi] = [x1 - half, x0 + half];
    let tx = t.x + (to - x);
    if (lo <= hi) tx = Math.min(hi, Math.max(lo, tx));
    animateTo(zoomIdentity.translate(tx, t.y).scale(t.k), 600);
  }

  /** Bay camera tới node (giữ mức phóng ≥ 1.1 để đọc được nhãn). */
  function focusOn(id, { k } = {}) {
    const n = byId.get(id);
    if (!n || !view.width) return;
    const scale = k ?? Math.max(view.transform.k, 1.1);
    const cx = pad.left + (view.width - pad.left - pad.right) / 2;
    const cy = pad.top + (view.height - pad.top - pad.bottom) / 2;
    touched = true;
    animateTo(zoomIdentity.translate(cx - n.x * scale, cy - n.y * scale).scale(scale));
  }

  /** Dịch camera tối thiểu (giữ mức phóng) để node nằm trong phần khung nhìn còn thấy. */
  function ensureVisible(id, margin = 40) {
    const n = byId.get(id);
    if (!n || !view.width) return;
    const p = screenPos(n);
    const [x0, x1] = [pad.left + margin, view.width - pad.right - margin];
    const [y0, y1] = [pad.top + margin, view.height - pad.bottom - margin];
    const dx = p.x < x0 ? x0 - p.x : p.x > x1 ? x1 - p.x : 0;
    const dy = p.y < y0 ? y0 - p.y : p.y > y1 ? y1 - p.y : 0;
    if (!dx && !dy) return;
    const t = cam?.t1 ?? view.transform;
    touched = true;
    animateTo(zoomIdentity.translate(t.x + dx, t.y + dy).scale(t.k), 500);
  }

  // —— chạy mô phỏng
  let settledOnce = false;
  let pendingFocus = null; // node cần bay tới khi bố cục đã ổn định (mở trang bằng địa chỉ #/n/…)
  function simEnd() {
    if (!settledOnce) {
      settledOnce = true;
      if (pendingFocus) focusOn(pendingFocus);
      else if (!touched) fit();
      pendingFocus = null;
    } else if (refit && !touched) fit();
    refit = false;
    requestDraw();
  }

  applyHidden(); // bộ lọc đã lưu từ lần trước
  new ResizeObserver(resize).observe(canvas);
  resize();
  if (reduceMotion()) {
    // không hoạt ảnh: tính xong bố cục rồi vẽ một lần
    sim.tick(Math.ceil(Math.log(sim.alphaMin()) / Math.log(1 - sim.alphaDecay())));
    settledOnce = true;
    fit({ animate: false });
  } else {
    sim.tick(30); // làm ấm vài nhịp để khung đầu tiên đã có hình
    fit({ animate: false });
    runSim();
  }
  document.fonts?.ready.then(() => {
    for (const n of nodes) n._lines = null; // đo lại nhãn bằng font thật
    requestDraw();
  });

  return {
    sim,
    nodes,
    byId,
    aspect,
    select: (id, { center = false } = {}) => {
      setSelected(id);
      if (!center || !id) return;
      if (settledOnce) focusOn(id);
      else pendingFocus = id; // node còn đang chạy theo mô phỏng → đợi ổn định rồi mới bay tới
    },
    ensureVisible,
    /** Vùng khung nhìn còn thấy (toạ độ trong canvas), đã trừ lề và phần bị tấm ghi chú che. */
    get visibleArea() {
      return { x0: pad.left, y0: pad.top, x1: view.width - pad.right, y1: view.height - pad.bottom };
    },
    /** Báo phần khung nhìn bị che (px) để căn giữa / vừa khung trong phần còn thấy. */
    setInset(next = {}) {
      inset = next;
      pad = padFor(view.width);
    },
    clearSelection: () => setSelected(null),
    /** Ẩn các loại node (bộ lọc ở chú giải / bảng cài đặt). Bố cục giữ nguyên chỗ để dễ định hướng. */
    setFilter(types = []) {
      hiddenTypes = new Set(types);
      applyHidden();
      refocus();
    },
    get hiddenTypes() {
      return [...hiddenTypes];
    },
    /** Đổi tuỳ chọn hiển thị (vẽ lại ngay) và lực (khởi động lại mô phỏng). */
    setOptions(next = {}) {
      const forces = FORCE_KEYS.some((k) => k in next && next[k] !== opts[k]);
      const refs = 'refs' in next && next.refs !== opts.refs;
      for (const k of Object.keys(GRAPH_OPTIONS)) if (k in next) opts[k] = next[k];
      if (refs && focus.id) focus.neighbors = neighborsOf(focus.id);
      if (forces) {
        // gọi lại các hàm tham số để d3 tính lại giá trị đã lưu cho từng node / cạnh
        linkForce.distance(linkForce.distance());
        chargeForce.strength(chargeForce.strength());
        pullX.strength(pullX.strength());
        pullY.strength(pullY.strength());
        reheat();
      }
      requestDraw();
    },
    get options() {
      return { ...opts };
    },
    /** Đổi bố cục: 'web' (mặt trống đồng) hoặc 'time' (dòng thời gian). Node bay về chỗ mới. */
    setLayout(mode, { animate = true } = {}) {
      const next = mode === 'time' ? 'time' : 'web';
      if (next === layout) return;
      layout = next;
      if (layout === 'time' && !time) time = buildTime();
      const T = layout === 'time' ? time.targets : webTargets;
      for (const n of nodes) {
        const t = T.get(n.id);
        n.tx = t.x;
        n.ty = t.y;
        n.span = t.span || 0;
      }
      if (root) {
        root.fx = layout === 'web' ? 0 : null;
        root.fy = layout === 'web' ? 0 : null;
      }
      state.decor = layout === 'time' ? time.decor : drum;
      // dòng thời gian: vị trí đã xếp sẵn, chỉ cần lực kéo về đích (bỏ lò xo cạnh, lực đẩy, va chạm)
      sim.force('link', layout === 'time' ? null : linkForce);
      sim.force('charge', layout === 'time' ? null : chargeForce);
      sim.force('collide', layout === 'time' ? null : collideForce);
      pullX.x(pullX.x()).strength(pullX.strength());
      pullY.y(pullY.y()).strength(pullY.strength());
      applyHidden();
      refocus();
      touched = false;
      refit = false;
      // camera bay ngay tới vị trí đích (node đang chọn, hoặc toàn cảnh) trong lúc các node di chuyển
      const sel = selected && byId.get(selected);
      const move = animate && !reduceMotion();
      if (sel && view.width) {
        const scale = Math.max(1.1, view.transform.k);
        const cx = pad.left + (view.width - pad.left - pad.right) / 2;
        const cy = pad.top + (view.height - pad.top - pad.bottom) / 2;
        const t = zoomIdentity.translate(cx - sel.tx * scale, cy - sel.ty * scale).scale(scale);
        if (move) animateTo(t, 900);
        else setTransform(t);
      } else fit({ animate: move, at: 'target' });
      if (!move) {
        sim.alpha(1);
        sim.tick(Math.ceil(Math.log(sim.alphaMin()) / Math.log(1 - sim.alphaDecay())));
        requestDraw();
      } else {
        sim.alpha(1);
        runSim();
      }
    },
    get layout() {
      return layout;
    },
    /** "Đến năm": node bắt đầu sau năm `y` thành nét in chìm (null hoặc ≥ 1975 = hiện tất cả). */
    setYearCap(y) {
      yearCap = y == null || y >= MAX_YEAR ? null : y;
      state.cap = yearCap;
      applyHidden();
      refocus();
      if (timeMode() && yearCap != null) followCap();
    },
    get yearCap() {
      return yearCap;
    },
    /** Thang thời gian đang dùng (tạo khi cần) — để thanh thời gian và đồ thị khớp nhau. */
    get timeScale() {
      if (!time) time = buildTime();
      return time.scale;
    },
    /** Số node đã "diễn ra" (không bị in chìm) — dùng cho thông báo trạng thái. */
    countVisible: () => nodes.filter((n) => !n.hidden && !n.future).length,
    focusOn,
    fit,
    zoomBy,
    redraw: requestDraw,
    get transform() {
      return view.transform;
    },
    get selected() {
      return selected;
    },
    /** Hoành độ trên màn hình của một năm ở bố cục dòng thời gian (null ở bố cục mạng lưới). */
    yearScreenX: (y) => (timeMode() ? view.transform.x + time.decor.xOf(y) * view.transform.k : null),
    /** Vị trí node trên màn hình (toạ độ trong canvas) — dùng cho kiểm thử. */
    nodeScreenPos: (id) => {
      const n = byId.get(id);
      return n ? screenPos(n) : null;
    },
    /** Đang có nền cảnh phía sau (tranh minh họa) → không in mặt trống đồng. */
    setScene(on) {
      state.scene = !!on;
      requestDraw();
    },
    isSettled: () => sim.alpha() < sim.alphaMin() && !cam && !reflow,
    stats,
  };
}
