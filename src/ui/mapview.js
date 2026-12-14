// Hộp bản đồ theo thời kỳ. Nền giấy dựng từ Natural Earth. Các dấu là mảnh giấy cùng hình, cùng
// màu với node trên đồ thị, đặt ở vị trí tương đối của sự kiện, nhân vật, kinh đô… thuộc thời kỳ
// đang xem. Nhãn tên nước – vùng ghi theo đúng thời kỳ. Vẽ thêm ranh giới, mốc mở cõi, đường hành
// quân. Danh sách đi kèm dành cho người dùng bàn phím và trình đọc màn hình.
// Dùng <dialog> + showModal(): phần trang phía sau tự trơ (inert), Esc đóng hộp.
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { interpolateZoom } from 'd3-interpolate';
import { TYPES } from '../lib/types.js';
import { SHAPES } from '../lib/shapes.js';
import { escapeHtml, formatRange } from '../lib/text.js';
import { byTime } from '../data/store.js';
import { typeIcon, inkIcon, glyphPath } from './icons.js';
import { whereLabel } from './note.js';
import { createProjection, projectBox } from '../map/projection.js';
import { clusterPoints, edgePoint, spreadVertically } from '../map/cluster.js';
import { ARCHIPELAGOS, BASE_LABELS, MAP_NOTES, farRegion, mapConfig, mapItems, periodOf, periodOptions } from '../map/eras.js';

const R = 9; // bán kính dấu (px màn hình)
const R_CTX = 7;
const CLUSTER_PX = 23; // các dấu cách nhau dưới mức này thì gom thành cụm (= đường kính đĩa cụm: đĩa không chồng nhau)
const R_CLUSTER = 11.5;
const INSET_BOX = [108.6, 7.0, 117.4, 17.6]; // khung ô Hoàng Sa – Trường Sa
const ISLANDS_BOX = [108.4, 7.2, 117.0, 17.4]; // bấm vào ô → phóng tới vùng này
const WEIGHT = { period: 6, dynasty: 5, place: 5, battle: 4.5, event: 4, ruler: 3.5, person: 3, culture: 3, work: 2, overview: 0 };

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => matchMedia('(max-width: 860px)').matches;
const f1 = (v) => Math.round(v * 10) / 10;
const years = (n) => formatRange(n.start, n.end, { approx: n.approx });
const clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

// đo chữ để đặt nhãn không chồng nhau
const measureCtx = document.createElement('canvas').getContext('2d');
function textWidth(s, font) {
  measureCtx.font = font;
  return measureCtx.measureText(s).width;
}
const FONT_MARK = '700 12.5px Alegreya, Georgia, serif';
const SC = "'Alegreya SC', Alegreya, Georgia, serif";
const SERIF = 'Alegreya, Georgia, serif';
// phông của từng loại nhãn vẽ thêm — trùng với map.css: [font, giãn chữ (em), cỡ chữ px]
const KIND_FONT = {
  realm: [`700 19px ${SC}`, 0.16, 19],
  polity: [`500 14px ${SC}`, 0.12, 14],
  region: [`italic 400 14px ${SERIF}`, 0.04, 14],
  people: [`italic 400 14px ${SERIF}`, 0.1, 14],
  sea: [`500 18px ${SC}`, 0.3, 18],
  bay: [`500 13px ${SC}`, 0.14, 13],
  arch: [`italic 400 13px ${SERIF}`, 0, 13],
  line: [`italic 400 13px ${SERIF}`, 0, 13],
  sub: [`italic 400 11.5px ${SERIF}`, 0, 11.5],
  tag: [`italic 400 12px ${SERIF}`, 0, 12],
};

/** Ô chữ nhật (px màn hình) mà một dòng chữ chiếm, để nhãn cạnh dấu tránh đè lên. */
function textBox(text, kind, x, y, anchor = 'middle') {
  const [font, ls, size] = KIND_FONT[kind] || KIND_FONT.region;
  const w = textWidth(text, font) + ls * size * text.length;
  const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return { x0: x0 - 3, y0: y - size * 0.82, x1: x0 + w + 3, y1: y + size * 0.28 };
}

export function mountMap(dialog, store, { onOpenNote } = {}) {
  dialog.innerHTML = `
    <div class="mapdlg__sheet">
      <header class="mapdlg__head">
        <h2 class="mapdlg__title" id="map-title">${inkIcon('map', 'icon mapdlg__icon')}<span class="label">Bản đồ</span>
          <span class="mapdlg__period" id="map-period-title"></span></h2>
        <div class="mapdlg__controls">
          <label class="field mapdlg__pick"><span class="visually-hidden">Chọn thời kỳ</span>
            <select class="mapdlg__select" id="map-period"></select></label>
          <div class="seg mapdlg__tabs only-mobile" role="group" aria-label="Cách xem">
            <button class="btn" type="button" data-view="map" aria-pressed="true">Bản đồ</button>
            <button class="btn" type="button" data-view="list" aria-pressed="false">Danh sách <span class="num" data-count></span></button>
          </div>
        </div>
        <button class="btn btn--icon mapdlg__close" type="button" aria-label="Đóng bản đồ">${inkIcon('close')}</button>
      </header>
      <div class="mapdlg__body" data-view="map">
        <div class="mapdlg__stage" tabindex="0" aria-label="Vùng bản đồ" aria-describedby="map-keys">
          <svg class="map" role="img" aria-labelledby="map-svg-label">
            <title id="map-svg-label">Bản đồ</title>
            <g class="map__world">
              <path class="map__shadow"/><path class="map__land" id="map-land"/><path class="map__lakes"/>
              <path class="map__rivers"/><path class="map__borders"/>
            </g>
            <g class="map__overlay"></g>
            <g class="map__marks"></g>
          </svg>
          <p class="mapdlg__loading">Đang trải tấm bản đồ…</p>
          <div class="mapdlg__callout panel" hidden></div>
          <div class="mapdlg__zoom">
            <button class="btn btn--icon" type="button" data-zoom="in" aria-label="Phóng to bản đồ">${inkIcon('plus')}</button>
            <button class="btn btn--icon" type="button" data-zoom="out" aria-label="Thu nhỏ bản đồ">${inkIcon('minus')}</button>
            <button class="btn btn--icon" type="button" data-zoom="fit" aria-label="Về khung của thời kỳ">${inkIcon('fit')}</button>
          </div>
          <button class="mapdlg__inset" type="button" aria-label="Xem quần đảo Hoàng Sa và quần đảo Trường Sa (Việt Nam)">
            <svg class="map map--inset" aria-hidden="true" focusable="false"></svg>
            <span class="mapdlg__inset-cap">Hoàng Sa, Trường Sa<span>(Việt Nam)</span></span>
          </button>
          <p class="mapdlg__scale" aria-hidden="true"><span class="mapdlg__scale-bar"></span><span class="num mapdlg__scale-text"></span></p>
          <p class="visually-hidden" id="map-keys">Kéo hoặc dùng phím mũi tên để di chuyển; phím cộng và trừ để phóng to, thu nhỏ; phím 0 để về khung của thời kỳ. Danh sách địa điểm ở phần bên cạnh.</p>
        </div>
        <aside class="mapdlg__side" aria-label="Danh sách trên bản đồ"></aside>
      </div>
      <p class="visually-hidden" role="status" id="map-status"></p>
    </div>`;

  const $ = (s) => dialog.querySelector(s);
  const pick = $('#map-period');
  const stage = $('.mapdlg__stage');
  const svg = $('.map');
  const world = $('.map__world');
  const shadow = $('.map__shadow');
  const overlay = $('.map__overlay');
  const marksG = $('.map__marks');
  const callout = $('.mapdlg__callout');
  const side = $('.mapdlg__side');
  const body = $('.mapdlg__body');
  const status = $('#map-status');
  const inset = $('.mapdlg__inset');
  const scaleBar = $('.mapdlg__scale-bar');
  const scaleText = $('.mapdlg__scale-text');

  for (const o of periodOptions(store)) {
    const opt = document.createElement('option');
    opt.value = o.id;
    const range = o.start != null && !/\d{3,4}/.test(o.title) ? ` (${formatRange(o.start, o.end)})` : '';
    opt.textContent = `${o.depth > 1 ? ' '.repeat(o.depth - 1) + '– ' : ''}${o.title}${range}`;
    pick.append(opt);
  }

  // —————————————————————————— trạng thái
  let basemap = null;
  let proj = null;
  let loading = null;
  let period = null;
  let cfg = null;
  let marks = []; // { id, n, bx, by, ctx, label, pri }
  let selected = null; // id dấu đang chọn
  let clusterSel = null; // cụm đang mở trong chú thích nổi: [id…]
  let t = zoomIdentity;
  let size = { w: 0, h: 0 };
  let raf = 0;
  let cam = null;
  let opener = null;
  let last = { clusters: [], chips: [] };
  let reserved = []; // ô của các nhãn vẽ thêm trong khung hình hiện tại
  let calloutBox = null; // ô chú thích nổi đang che (px trong khung bản đồ)

  const zoomer = d3zoom()
    .clickDistance(5)
    .on('zoom', (e) => {
      t = e.transform;
      request();
    });
  const svgSel = select(svg);
  svgSel.call(zoomer).on('dblclick.zoom', null);
  const setT = (t1) => svgSel.call(zoomer.transform, t1);

  function request() {
    if (!raf) raf = requestAnimationFrame(render);
  }

  // —————————————————————————— nạp nền

  function load() {
    loading ||= fetch('data/basemap.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((b) => {
        basemap = b;
        proj = createProjection(b);
        for (const [sel, key] of [['.map__land', 'land'], ['.map__shadow', 'land'], ['.map__lakes', 'lakes'], ['.map__rivers', 'rivers'], ['.map__borders', 'borders']])
          $(sel).setAttribute('d', b[key] || '');
        const box = projectBox(proj, INSET_BOX);
        const isvg = inset.querySelector('svg');
        isvg.setAttribute('viewBox', `${f1(box.x0)} ${f1(box.y0)} ${f1(box.x1 - box.x0)} ${f1(box.y1 - box.y0)}`);
        isvg.innerHTML =
          `<rect class="map__sea" x="${f1(box.x0)}" y="${f1(box.y0)}" width="${f1(box.x1 - box.x0)}" height="${f1(box.y1 - box.y0)}"/>` +
          `<use href="#map-land"/>` +
          ARCHIPELAGOS.map((a) => {
            const [cx, cy] = proj.project(a.center);
            const rx = proj.project([a.center[0], a.center[1] + a.radius[0]])[0] - cx;
            const ry = cy - proj.project([a.center[0] + a.radius[1], a.center[1]])[1];
            return `<ellipse class="map__arch" cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}"/>`;
          }).join('');
        dialog.classList.add('is-ready');
        $('.mapdlg__loading').hidden = true;
      })
      .catch((err) => {
        loading = null;
        $('.mapdlg__loading').textContent = `Không tải được nền bản đồ (${err.message}). Hãy chạy npm run data rồi mở lại.`;
        throw err;
      });
    return loading;
  }

  // —————————————————————————— dữ liệu của thời kỳ

  function setPeriod(id) {
    period = id;
    pick.value = id;
    cfg = mapConfig(store, id);
    const { located, unlocated } = mapItems(store, id);
    const ids = new Set(located.map((n) => n.id));
    const ctx = (cfg.context || []).map((c) => ({ ...c, n: store.get(c.id) })).filter((c) => c.n?.loc && !ids.has(c.id));
    marks = [
      ...located.map((n) => ({ id: n.id, n, ctx: false, label: n.title })),
      ...ctx.map((c) => ({ id: c.id, n: c.n, ctx: true, label: c.label || c.n.title })),
    ].map((m) => {
      const [bx, by] = proj ? proj.project(m.n.loc) : [0, 0];
      const pri = (m.ctx ? -3 : 0) + (WEIGHT[m.n.type] ?? 2) + 0.4 * Math.log2(1 + store.subtreeSize(m.id));
      return { ...m, bx, by, pri };
    });
    marks.sort((a, b) => b.pri - a.pri || byTime(a.n, b.n));
    const p = store.get(id);
    const title = id === store.root?.id ? 'Toàn bộ lịch sử' : p.title;
    $('#map-period-title').textContent = title;
    $('#map-svg-label').textContent =
      `Bản đồ ${title}: ${located.filter((n) => n.loc).length} địa điểm` + (ctx.length ? `, ${ctx.length} địa điểm bối cảnh` : '') + '. Danh sách đầy đủ ở phần bên cạnh.';
    dialog.querySelector('[data-count]').textContent = String(located.length);
    renderSide(located, ctx, unlocated);
    selected = null;
    clusterSel = null;
    hideCallout();
  }

  // —————————————————————————— camera

  function fitTransform(box, pad = narrow() ? 14 : 28) {
    const { x0, y0, x1, y1 } = projectBox(proj, box);
    const k = Math.min((size.w - 2 * pad) / (x1 - x0), (size.h - 2 * pad) / (y1 - y0));
    return zoomIdentity.translate((size.w - k * (x0 + x1)) / 2, (size.h - k * (y0 + y1)) / 2).scale(k);
  }

  function constrain() {
    const kMin = Math.min(size.w / basemap.width, size.h / basemap.height) * 0.9;
    zoomer.scaleExtent([kMin, kMin * 48]).translateExtent([
      [-basemap.width * 0.3, -basemap.height * 0.3],
      [basemap.width * 1.3, basemap.height * 1.3],
    ]);
  }

  function animateTo(t1, ms = 700) {
    if (reduceMotion() || !size.w) {
      cam = null;
      setT(t1);
      return;
    }
    const t0 = t;
    const { w, h } = size;
    const interp = interpolateZoom([(w / 2 - t0.x) / t0.k, (h / 2 - t0.y) / t0.k, w / t0.k], [(w / 2 - t1.x) / t1.k, (h / 2 - t1.y) / t1.k, w / t1.k]);
    const duration = Math.min(1200, Math.max(ms, interp.duration * 0.5));
    const start = performance.now();
    const token = {};
    cam = token;
    const step = (now) => {
      if (cam !== token) return;
      const p = Math.min(1, (now - start) / duration);
      const [cx, cy, vw] = interp(ease(p));
      const k = w / vw;
      setT(zoomIdentity.translate(w / 2 - cx * k, h / 2 - cy * k).scale(k));
      if (p < 1) requestAnimationFrame(step);
      else cam = null;
    };
    requestAnimationFrame(step);
  }

  const fit = (animate = true) => (animate ? animateTo(fitTransform(cfg.view)) : setT(fitTransform(cfg.view)));

  /**
   * Đưa dấu `id` vào giữa khung. Giữ mức phóng đang xem (ít nhất là vừa khung thời kỳ); dấu nằm
   * giữa một đám dày thì phóng thêm vừa phải (×2) — không phóng sâu hơn để người xem không mất bối
   * cảnh. Dấu đang chọn luôn được vẽ riêng, nổi trên các cụm, nên không cần tách hẳn khỏi cụm.
   */
  function focusMark(id, { animate = true } = {}) {
    const m = marks.find((x) => x.id === id);
    if (!m) return;
    const kFit = fitTransform(cfg.view).k;
    let k = Math.max(t.k, kFit);
    const crowded = marks.some((x) => x !== m && Math.hypot(x.bx - m.bx, x.by - m.by) * k < CLUSTER_PX);
    if (crowded) k = Math.max(k, Math.min(kFit * 2, zoomer.scaleExtent()[1]));
    // chú thích neo ở đáy (màn hình hẹp): đặt dấu vào giữa phần bản đồ còn trống phía trên nó
    const docked = !callout.hidden && narrow() ? callout.offsetHeight + 8 : 0;
    const t1 = zoomIdentity.translate(size.w / 2 - m.bx * k, (size.h - docked) / 2 - m.by * k).scale(k);
    if (animate) animateTo(t1, 600);
    else setT(t1);
  }

  // —————————————————————————— vẽ (mỗi khung hình khi kéo / phóng)

  const X = (bx) => t.x + bx * t.k;
  const Y = (by) => t.y + by * t.k;
  const P = (latlon) => {
    const [bx, by] = proj.project(latlon);
    return [X(bx), Y(by)];
  };

  function render() {
    raf = 0;
    if (!basemap || !cfg) return;
    world.setAttribute('transform', `translate(${f1(t.x)} ${f1(t.y)}) scale(${t.k})`);
    shadow.setAttribute('transform', `translate(${2.2 / t.k} ${3 / t.k})`);
    // chú thích nổi đặt trước, để chữ trên bản đồ tránh chỗ nó che
    placeCallout();
    calloutBox = callout.hidden
      ? null
      : { x0: callout.offsetLeft - 4, y0: callout.offsetTop - 4, x1: callout.offsetLeft + callout.offsetWidth + 4, y1: callout.offsetTop + callout.offsetHeight + 4 };
    overlay.innerHTML = overlayHtml();
    marksG.innerHTML = marksHtml();
    updateScale();
    updateInset();
  }

  function labelHtml(l) {
    const [x, y] = P(l.at);
    if (x < -200 || x > size.w + 200 || y < -60 || y > size.h + 60) return '';
    if (!l.rotate) {
      reserved.push(textBox(l.text, l.kind, x, y));
      if (l.sub) reserved.push(textBox(l.sub, 'sub', x, y + 11.5 * 1.25));
    }
    const rot = l.rotate ? ` transform="rotate(${l.rotate} ${f1(x)} ${f1(y)})"` : '';
    const sub = l.sub ? `<tspan class="lbl__sub" x="${f1(x)}" dy="1.25em">${escapeHtml(l.sub)}</tspan>` : '';
    return `<text class="lbl lbl--${l.kind}" x="${f1(x)}" y="${f1(y)}" text-anchor="middle"${rot}>${escapeHtml(l.text)}${sub}</text>`;
  }

  const overlaps = (b, list) => list.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);

  /** Ô quanh các dấu đang trong khung hình — chữ vẽ thêm tránh đè lên dấu. */
  function markBoxes() {
    const out = [];
    for (const m of marks) {
      const x = X(m.bx);
      const y = Y(m.by);
      // R + 4: đủ cho cả đĩa cụm (bán kính R_CLUSTER)
      if (x > -20 && x < size.w + 20 && y > -20 && y < size.h + 20) out.push({ x0: x - R - 4, y0: y - R - 4, x1: x + R + 4, y1: y + R + 4 });
    }
    return out;
  }

  /**
   * Vị trí vòng và tên của hai quần đảo trong khung hình hiện tại. Tên ghi dưới vòng; sát mép dưới
   * thì ghi lên trên, vẫn khuất thì ghi giữa vòng; dịch ngang cho trọn chữ trong khung (vòng nằm
   * quá xa ngoài khung thì thôi không ghi).
   */
  function archLayout() {
    const out = [];
    for (const a of ARCHIPELAGOS) {
      const [cx, cy] = P(a.center);
      const rx = P([a.center[0], a.center[1] + a.radius[0]])[0] - cx;
      const ry = cy - P([a.center[0] + a.radius[1], a.center[1]])[1];
      if (cx + rx < -40 || cx - rx > size.w + 40 || cy + ry < -40 || cy - ry > size.h + 40) continue;
      let ly = cy + ry + 15;
      if (ly + 18 > size.h - 8) ly = cy - ry - 22;
      if (ly < 16) ly = cy - 6;
      const tw = textWidth(a.text, KIND_FONT.arch[0]);
      const lx = Math.min(Math.max(cx, tw / 2 + 8), size.w - tw / 2 - 8);
      const label =
        Math.abs(lx - cx) > rx * 0.8 || ly < 0 || ly > size.h
          ? null
          : { lx, ly, boxes: [textBox(a.text, 'arch', lx, ly), textBox('(Việt Nam)', 'arch', lx, ly + 15)] };
      out.push({ text: a.text, cx, cy, rx, ry, dots: a.dots.map(P), label });
    }
    return out;
  }

  function overlayHtml() {
    reserved = [];
    const dots = markBoxes();
    if (calloutBox) dots.push(calloutBox);
    let shapes = ''; // vòng quần đảo, đường, chấm mốc — nằm dưới chữ
    let text = '';
    // hai quần đảo: viền nét đứt + tên (luôn ghi rõ chủ quyền Việt Nam)
    for (const a of archLayout()) {
      shapes += `<ellipse class="map__arch" cx="${f1(a.cx)}" cy="${f1(a.cy)}" rx="${f1(a.rx)}" ry="${f1(a.ry)}"/>`;
      for (const [x, y] of a.dots) shapes += `<circle class="map__islet" cx="${f1(x)}" cy="${f1(y)}" r="2.2"/>`;
      if (!a.label) continue;
      const { lx, ly } = a.label;
      text += `<text class="lbl lbl--arch" x="${f1(lx)}" y="${f1(ly)}" text-anchor="middle">${escapeHtml(a.text)}<tspan x="${f1(lx)}" dy="1.2em">(Việt Nam)</tspan></text>`;
      reserved.push(...a.label.boxes);
    }
    // đường vẽ thêm: ranh giới, đường hành quân. Tên ghi cạnh điểm giữa, bên nào không đè dấu.
    for (const line of cfg.lines || []) {
      const pts = line.points.map(P);
      shapes += `<path class="ln ln--${line.kind}" d="M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}"/>`;
      if (line.kind === 'route') {
        const [x1, y1] = pts.at(-1);
        const [x0, y0] = pts.at(-2);
        const a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        shapes += `<path class="ln__head" d="M0 0L-11 -5.5L-8 0L-11 5.5Z" transform="translate(${f1(x1)} ${f1(y1)}) rotate(${f1(a)})"/>`;
      }
      const mid = pts[Math.floor((pts.length - 1) / 2)];
      const boxesAt = (sgn) => {
        const lx = mid[0] + 10 * sgn;
        const anchor = sgn > 0 ? 'start' : 'end';
        const bs = [textBox(line.text, 'line', lx, mid[1] - 8, anchor)];
        if (line.sub) bs.push(textBox(line.sub, 'sub', lx, mid[1] - 8 + 11.5 * 1.2, anchor));
        return bs;
      };
      const order = mid[0] < size.w - 180 ? [1, -1] : [-1, 1];
      const sgn = order.find((g) => boxesAt(g).every((b) => b.x0 > 0 && b.x1 < size.w && !overlaps(b, dots) && !overlaps(b, reserved))) ?? order[0];
      reserved.push(...boxesAt(sgn));
      const lx = f1(mid[0] + 10 * sgn);
      text +=
        `<text class="lbl lbl--line" x="${lx}" y="${f1(mid[1] - 8)}" text-anchor="${sgn > 0 ? 'start' : 'end'}">${escapeHtml(line.text)}` +
        (line.sub ? `<tspan class="lbl__sub" x="${lx}" dy="1.2em">${escapeHtml(line.sub)}</tspan>` : '') +
        `</text>`;
    }
    for (const l of cfg.labels || []) text += labelHtml(l);
    // mốc mở cõi: chấm son ven biển + thẻ năm (mặc định bên phải, ra phía biển), xếp không chồng nhau
    const ms = (cfg.milestones || [])
      .map((m) => {
        const [x, y] = P(m.at);
        return { m, x, y: y - 8, h: 17, px: x, py: y };
      })
      .filter((o) => o.px > -40 && o.px < size.w + 40 && o.py > -40 && o.py < size.h + 40);
    for (const o of spreadVertically(ms, 3)) {
      const flip = o.m.side === 'left' ? o.px > 200 : o.px > size.w - 190;
      const tx = o.px + (flip ? -30 : 30);
      const tag = textBox(`${o.m.year} ${o.m.text}`, 'tag', tx + (flip ? -4 : 4), o.y + 12, flip ? 'end' : 'start');
      if (calloutBox && overlaps(tag, [calloutBox])) continue; // nằm dưới chú thích nổi
      reserved.push(tag);
      shapes +=
        `<path class="ms__lead" d="M${f1(o.px)} ${f1(o.py)}L${f1(tx)} ${f1(o.y + 8)}"/>` +
        `<circle class="ms__dot" cx="${f1(o.px)}" cy="${f1(o.py)}" r="3.6"/>`;
      text +=
        `<text class="ms__tag" x="${f1(tx + (flip ? -4 : 4))}" y="${f1(o.y + 12)}" text-anchor="${flip ? 'end' : 'start'}">` +
        `<tspan class="ms__year">${o.m.year}</tspan> ${escapeHtml(o.m.text)}</text>`;
    }
    // tên biển, vịnh: ghi sau cùng, bỏ qua nếu vướng chữ khác hoặc dấu
    for (const l of BASE_LABELS) {
      const [x, y] = P(l.at);
      const b = textBox(l.text, l.kind, x, y);
      if (!overlaps(b, reserved) && !overlaps(b, dots)) text += labelHtml(l);
    }
    return shapes + text;
  }

  function markHtml(m, x, y, { sel = false } = {}) {
    const ty = TYPES[m.n.type];
    const d = SHAPES[ty.shape];
    const r = m.ctx ? R_CTX : R;
    return (
      `<g class="mk${m.ctx ? ' mk--ctx' : ''}${sel ? ' is-sel' : ''}" data-id="${m.id}" transform="translate(${f1(x)} ${f1(y)})">` +
      `<title>${escapeHtml(m.label)}${years(m.n) ? ` · ${escapeHtml(years(m.n))}` : ''}</title>` +
      (sel ? `<circle class="mk__ring" r="${r + 7}"/>` : '') +
      `<path class="mk__shadow" d="${d}" transform="translate(1.3 1.8) scale(${r})"/>` +
      `<path class="mk__paper" d="${d}" transform="scale(${r})" fill="${ty.color}"/>` +
      `<g class="mk__glyph" transform="scale(${r})">${glyphPath(m.n.type, `fill="${ty.accent}"`, 1.12)}</g>` +
      `</g>`
    );
  }

  function marksHtml() {
    const { w, h } = size;
    const inside = [];
    const outside = [];
    let selM = null;
    for (const m of marks) {
      const x = X(m.bx);
      const y = Y(m.by);
      if (m.id === selected) selM = { m, x, y };
      else if (x >= -R && x <= w + R && y >= -R && y <= h + R) inside.push({ m, x, y });
      else outside.push({ m, x, y });
    }
    const clusters = clusterPoints(inside, CLUSTER_PX);
    last = { clusters, chips: [] };
    let out = '';
    // ô đã chiếm (nhãn vẽ thêm, dấu, nhãn đã đặt) — nhãn mới không được đè lên
    const boxes = reserved.slice();
    if (calloutBox) boxes.push(calloutBox);
    for (const c of clusters) boxes.push({ x0: c.x - R - 2, y0: c.y - R - 2, x1: c.x + R + 2, y1: c.y + R + 2 });
    if (selM) boxes.push({ x0: selM.x - R - 8, y0: selM.y - R - 8, x1: selM.x + R + 8, y1: selM.y + R + 8 });
    const hit = (b) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    const labels = [];
    const tryLabel = (text, x, y, r, cls = '', attr = '') => {
      const tw = textWidth(text, FONT_MARK);
      const cands = [
        [x + r + 5, y + 4.5, 'start'],
        [x - r - 5, y + 4.5, 'end'],
        [x, y - r - 6, 'middle'],
        [x, y + r + 15, 'middle'],
      ];
      for (const [lx, ly, anchor] of cands) {
        const x0 = anchor === 'start' ? lx : anchor === 'end' ? lx - tw : lx - tw / 2;
        const b = { x0: x0 - 2, y0: ly - 12, x1: x0 + tw + 2, y1: ly + 4 };
        if (b.x0 < 2 || b.x1 > w - 2 || b.y0 < 2 || b.y1 > h - 2) continue;
        if (hit(b)) continue;
        boxes.push(b);
        labels.push(`<text class="mk__label${cls}" x="${f1(lx)}" y="${f1(ly)}" text-anchor="${anchor}"${attr} aria-hidden="true">${escapeHtml(text)}</text>`);
        return true;
      }
      return false;
    };
    if (selM) tryLabel(clip(selM.m.label, 34), selM.x, selM.y, R + 6, ' is-sel', ` data-id="${selM.m.id}"`);

    // vẽ dấu, rồi đặt nhãn theo thứ tự quan trọng: cụm đông trước, dấu bối cảnh sau cùng
    const tasks = [];
    clusters.forEach((c, i) => {
      const lead = c.members[0].m;
      if (c.members.length === 1) {
        out += markHtml(lead, c.x, c.y);
        tasks.push({ score: lead.pri, run: () => tryLabel(clip(lead.label, 26), c.x, c.y, lead.ctx ? R_CTX : R, lead.ctx ? ' mk__label--ctx' : '', ` data-id="${lead.id}"`) });
        return;
      }
      const color = TYPES[lead.n.type].color;
      const names = c.members.map(({ m }) => m.label).join(', ');
      out +=
        `<g class="mk mk--cluster" data-cluster="${i}" transform="translate(${f1(c.x)} ${f1(c.y)})">` +
        `<title>${c.members.length} ghi chú: ${escapeHtml(clip(names, 160))}</title>` +
        `<circle class="mk__shadow" cx="1.3" cy="1.8" r="${R_CLUSTER}"/><circle class="mk__disc" r="${R_CLUSTER}" style="stroke:${color}"/>` +
        `<text class="mk__count" dy="0.36em">${c.members.length}</text></g>`;
      tasks.push({
        score: lead.pri + 1.2 * Math.log2(c.members.length),
        run: () => tryLabel(`${clip(lead.label, 22)} +${c.members.length - 1}`, c.x, c.y, R_CLUSTER + 1, '', ` data-cluster="${i}"`),
      });
    });
    tasks.sort((a, b) => b.score - a.score).forEach((t) => t.run());
    if (selM) out += markHtml(selM.m, selM.x, selM.y, { sel: true });

    // dấu ngoài khung → mũi tên chỉ hướng trên mép khung; dấu ở vùng xa ghi tên vùng
    const edges = outside.map((o) => ({ ...o, ...edgePoint(o.x, o.y, w, h, 22) }));
    const chips = clusterPoints(edges, 34);
    chips.forEach((c, i) => {
      const lead = c.members[0];
      const region = farRegion(lead.m.n.loc);
      const sameRegion = region && c.members.every(({ m }) => farRegion(m.n.loc) === region);
      const text = sameRegion ? region : clip(lead.m.label, 16);
      const more = c.members.length > 1 ? (sameRegion ? ` · ${c.members.length}` : ` +${c.members.length - 1}`) : '';
      const a = lead.angle;
      const right = Math.cos((a * Math.PI) / 180) > 0.3;
      const left = Math.cos((a * Math.PI) / 180) < -0.3;
      const anchor = right ? 'end' : left ? 'start' : 'middle';
      const tx = right ? -14 : left ? 14 : 0;
      const ty = !right && !left ? (Math.sin((a * Math.PI) / 180) > 0 ? -12 : 20) : 4;
      out +=
        `<g class="mk mk--edge" data-edge="${i}" transform="translate(${f1(c.x)} ${f1(c.y)})">` +
        `<title>Ngoài khung nhìn${sameRegion ? ` (${region})` : ''}: ${escapeHtml(c.members.map(({ m }) => m.label).join(', '))}</title>` +
        `<circle class="mk__edge-hit" r="16"/>` +
        `<path class="mk__arrow" d="M9 0L-5 -6.5L-2 0L-5 6.5Z" transform="rotate(${f1(a)})"/>` +
        `<text class="mk__edge-label" x="${tx}" y="${ty}" text-anchor="${anchor}">${escapeHtml(text + more)}</text></g>`;
    });
    last.chips = chips;
    return out + labels.join('');
  }

  const inBasemap = (m) => m.bx >= 0 && m.bx <= basemap.width && m.by >= 0 && m.by <= basemap.height;

  function updateScale() {
    const lat = proj.invert([(size.w / 2 - t.x) / t.k, (size.h / 2 - t.y) / t.k])[0];
    const pxPerKm = proj.unitsPerKm(lat) * t.k;
    const target = 110 / pxPerKm;
    const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((v) => v >= target * 0.62) || 2000;
    scaleBar.style.width = `${Math.round(nice * pxPerKm)}px`;
    scaleText.textContent = `${nice} km`;
  }

  function updateInset() {
    // ô Hoàng Sa – Trường Sa: ẩn khi hai quần đảo đã nằm trọn trong khung nhìn
    const seen = ARCHIPELAGOS.every((a) => {
      const [x, y] = P(a.center);
      return x > 0 && x < size.w && y > 0 && y < size.h;
    });
    inset.hidden = seen;
  }

  // —————————————————————————— chú thích nổi (callout)

  function single(n, m) {
    const t0 = TYPES[n.type];
    const y = years(n);
    return (
      `<p class="callout__type label">${typeIcon(n.type)}<span>${escapeHtml(t0.label)}</span>${m?.ctx ? '<span class="callout__ctx">· bối cảnh</span>' : ''}</p>` +
      `<h3 class="callout__title">${escapeHtml(n.title)}</h3>` +
      (y ? `<p class="callout__years num">${escapeHtml(y)}</p>` : '') +
      (n.where ? `<p class="callout__where">${inkIcon('pin', 'icon callout__pin')}<span><span class="label">${escapeHtml(whereLabel(n))}</span> ${escapeHtml(n.where)}</span></p>` : '') +
      (n.summary ? `<p class="callout__sum">${escapeHtml(clip(n.summary, 170))}</p>` : '') +
      `<a class="btn btn--primary callout__open" href="#/n/${n.id}" data-open="${n.id}">Mở ghi chú</a>`
    );
  }

  function showCallout() {
    if (!selected && !clusterSel) return hideCallout();
    let html;
    if (clusterSel) {
      const list = clusterSel.map((id) => store.get(id)).sort(byTime);
      html =
        `<p class="callout__type label">${list.length} ghi chú ở gần nhau</p>` +
        `<ul class="callout__list">${list
          .map((n) => `<li><button type="button" class="callout__pick" data-pick="${n.id}">${typeIcon(n.type)}<span>${escapeHtml(n.title)}</span><span class="num">${escapeHtml(years(n))}</span></button></li>`)
          .join('')}</ul>`;
    } else {
      const m = marks.find((x) => x.id === selected);
      html = single(store.get(selected), m);
    }
    callout.innerHTML = `<button class="btn btn--icon callout__close" type="button" aria-label="Đóng chú thích">${inkIcon('close')}</button>` + html;
    callout.hidden = false;
    placeCallout();
  }

  function hideCallout() {
    callout.hidden = true;
    callout.innerHTML = '';
  }

  function anchorPoint() {
    const ids = clusterSel || (selected ? [selected] : []);
    const ms = marks.filter((m) => ids.includes(m.id));
    if (!ms.length) return null;
    const x = X(ms[0].bx);
    const y = Y(ms[0].by);
    if (x < 0 || x > size.w || y < 0 || y > size.h) {
      const e = edgePoint(x, y, size.w, size.h, 22);
      return { x: e.x, y: e.y };
    }
    return { x, y };
  }

  function placeCallout() {
    if (callout.hidden) return;
    if (narrow()) {
      callout.style.left = callout.style.top = '';
      callout.classList.add('is-docked');
      return;
    }
    callout.classList.remove('is-docked');
    const a = anchorPoint();
    if (!a) return;
    const cw = callout.offsetWidth;
    const ch = callout.offsetHeight;
    const y = Math.max(10, Math.min(size.h - ch - 10, a.y - ch / 2));
    // bên phải dấu trước, rồi bên trái; bên nào không che tên hai quần đảo (Việt Nam) thì dùng
    const keep = archLayout().flatMap((g) => g.label?.boxes || []);
    const sides = [a.x + 22, a.x - 22 - cw].map((x) => Math.max(10, Math.min(size.w - cw - 10, x)));
    const clearOfMark = (x) => a.x < x - 6 || a.x > x + cw + 6;
    const free = (x) => clearOfMark(x) && !overlaps({ x0: x, y0: y, x1: x + cw, y1: y + ch }, keep);
    const x = sides.find(free) ?? sides.find(clearOfMark) ?? sides[0];
    callout.style.left = `${Math.round(x)}px`;
    callout.style.top = `${Math.round(y)}px`;
  }

  function choose(id, { from = 'map' } = {}) {
    selected = id;
    clusterSel = null;
    const n = store.get(id);
    for (const b of side.querySelectorAll('[data-pick]')) b.setAttribute('aria-current', String(b.dataset.pick === id));
    showCallout();
    request();
    status.textContent = `${n.title}${n.where ? ` — ${whereLabel(n)}: ${n.where}` : ''}`;
    if (from === 'list') {
      if (narrow()) setView('map'); // trước: bản đồ phải hiện ra thì mới đo được chú thích neo đáy
      const m = marks.find((x) => x.id === id);
      if (m && inBasemap(m)) focusMark(id);
    }
  }

  // —————————————————————————— danh sách bên cạnh

  function row(n, ctx = false, label = n.title) {
    const y = years(n);
    return (
      `<li class="maplist__row${ctx ? ' is-ctx' : ''}">` +
      `<button type="button" class="maplist__item" data-pick="${n.id}" aria-current="false">${typeIcon(n.type)}` +
      `<span class="maplist__title">${escapeHtml(label)}</span>${y ? `<span class="num maplist__years">${escapeHtml(y)}</span>` : ''}</button>` +
      `<a class="maplist__open" href="#/n/${n.id}" data-open="${n.id}" title="Mở ghi chú" aria-label="Mở ghi chú: ${escapeHtml(n.title)}">${inkIcon('chevron')}</a>` +
      (n.where ? `<p class="maplist__where"><span class="label">${escapeHtml(whereLabel(n))}</span> ${escapeHtml(n.where)}</p>` : '') +
      `</li>`
    );
  }

  function renderSide(located, ctx, unlocated) {
    const types = [...new Set(marks.map((m) => m.n.type))].sort((a, b) => TYPES[a].rank - TYPES[b].rank);
    const legend = types.map((ty) => `<li>${typeIcon(ty)}<span>${escapeHtml(TYPES[ty].short)}</span></li>`).join('');
    const src = cfg.sources || [];
    side.innerHTML =
      (types.length ? `<ul class="maplegend" aria-label="Chú giải hình dấu">${legend}<li class="maplegend__cluster"><span class="maplegend__disc">3</span><span>Cụm</span></li></ul>` : '') +
      `<section class="mapdlg__sec"><h3 class="label mapdlg__sec-title">Trên bản đồ <span class="num">${located.length}</span></h3>` +
      (located.length
        ? `<ol class="maplist">${located.slice().sort(byTime).map((n) => row(n)).join('')}</ol>`
        : `<p class="mapdlg__empty">Chưa có ghi chú nào của thời kỳ này được gắn vị trí.</p>`) +
      `</section>` +
      (ctx.length
        ? `<section class="mapdlg__sec"><h3 class="label mapdlg__sec-title">Bối cảnh <span class="num">${ctx.length}</span></h3>` +
          `<p class="mapdlg__hint">Kinh đô, căn cứ của thời kỳ khác — để định hướng.</p>` +
          `<ol class="maplist">${ctx.map((c) => row(c.n, true, c.label || c.n.title)).join('')}</ol></section>`
        : '') +
      (unlocated.length
        ? `<details class="mapdlg__sec mapdlg__more"><summary class="label">Chưa gắn vị trí <span class="num">${unlocated.length}</span></summary>` +
          `<ul class="maplist maplist--plain">${unlocated
            .slice()
            .sort(byTime)
            .map((n) => `<li><a href="#/n/${n.id}" data-open="${n.id}">${typeIcon(n.type)}<span>${escapeHtml(n.title)}</span></a>${n.where ? `<span class="maplist__where-inline">${escapeHtml(n.where)}</span>` : ''}</li>`)
            .join('')}</ul></details>`
        : '') +
      `<details class="mapdlg__sec mapdlg__notes"><summary class="label">Ghi chú bản đồ</summary>` +
      (cfg.caption ? `<p>${escapeHtml(cfg.caption)}</p>` : '') +
      `<ul>${MAP_NOTES.map((s) => `<li>${s}</li>`).join('')}</ul>` +
      (src.length ? `<p class="label mapdlg__src-title">Nguồn cho các lớp vẽ thêm</p><ol class="sources">${src.map((s) => `<li>${s}</li>`).join('')}</ol>` : '') +
      `</details>`;
  }

  function setView(v) {
    body.dataset.view = v;
    for (const b of dialog.querySelectorAll('[data-view]')) if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.view === v));
    if (v === 'map') requestAnimationFrame(() => resize());
  }

  // —————————————————————————— sự kiện

  svg.addEventListener('click', (e) => {
    const g = e.target.closest('[data-id], [data-cluster], [data-edge]');
    if (!g) {
      selected = null;
      clusterSel = null;
      hideCallout();
      request();
      return;
    }
    if (g.dataset.id) return choose(g.dataset.id);
    if (g.dataset.cluster != null) {
      const c = last.clusters[+g.dataset.cluster];
      if (!c) return;
      const ids = c.members.map(({ m }) => m.id);
      const pts = c.members.map(({ m }) => m);
      const spread = Math.max(...pts.map((m) => Math.hypot(m.bx - pts[0].bx, m.by - pts[0].by)));
      const kMax = zoomer.scaleExtent()[1];
      if (spread * kMax > CLUSTER_PX * 2 && spread * t.k < CLUSTER_PX * 1.5) {
        // tách được bằng cách phóng to → phóng vào giữa cụm
        const cx = pts.reduce((s, m) => s + m.bx, 0) / pts.length;
        const cy = pts.reduce((s, m) => s + m.by, 0) / pts.length;
        const k = Math.min(kMax, Math.max(t.k * 2, (CLUSTER_PX * 2.2) / Math.max(spread, 0.01)));
        animateTo(zoomIdentity.translate(size.w / 2 - cx * k, size.h / 2 - cy * k).scale(k), 600);
      }
      selected = null;
      clusterSel = ids;
      showCallout();
      status.textContent = `${ids.length} ghi chú ở gần nhau`;
      return;
    }
    const chip = last.chips[+g.dataset.edge];
    if (!chip) return;
    const lead = chip.members[0].m;
    if (inBasemap(lead)) {
      const k = t.k;
      animateTo(zoomIdentity.translate(size.w / 2 - lead.bx * k, size.h / 2 - lead.by * k).scale(k), 650);
      if (chip.members.length === 1) choose(lead.id);
    } else if (chip.members.length === 1) choose(lead.id);
    else {
      selected = null;
      clusterSel = chip.members.map(({ m }) => m.id);
      showCallout();
    }
  });

  callout.addEventListener('click', (e) => {
    if (e.target.closest('.callout__close')) {
      selected = null;
      clusterSel = null;
      hideCallout();
      request();
      stage.focus({ preventScroll: true });
      return;
    }
    const p = e.target.closest('[data-pick]');
    if (p) choose(p.dataset.pick);
  });

  side.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (p) choose(p.dataset.pick, { from: 'list' });
  });

  // mở ghi chú (từ chú thích nổi hoặc danh sách): đóng hộp rồi điều hướng
  dialog.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-open], a[data-id]');
    if (a && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const id = a.dataset.open || a.dataset.id;
      opener = null; // focus sẽ về tiêu đề ghi chú
      close();
      onOpenNote?.(id);
      return;
    }
    // bấm ra ngoài tấm giấy (vùng nền mờ) → đóng
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    }
  });

  $('.mapdlg__close').addEventListener('click', () => close());
  pick.addEventListener('change', () => {
    setPeriod(pick.value);
    fit();
    request();
    status.textContent = `Đang xem bản đồ: ${$('#map-period-title').textContent}`;
  });
  for (const b of dialog.querySelectorAll('button[data-view]')) b.addEventListener('click', () => setView(b.dataset.view));
  for (const b of dialog.querySelectorAll('[data-zoom]'))
    b.addEventListener('click', () => {
      const z = b.dataset.zoom;
      if (z === 'fit') fit();
      else svgSel.call(zoomer.scaleBy, z === 'in' ? 1.6 : 1 / 1.6);
    });
  inset.addEventListener('click', () => animateTo(fitTransform(ISLANDS_BOX), 800));

  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return;
    const step = 70;
    const k = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }[e.key];
    if (k) {
      e.preventDefault();
      svgSel.call(zoomer.translateBy, k[0] / t.k, k[1] / t.k);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      svgSel.call(zoomer.scaleBy, 1.5);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      svgSel.call(zoomer.scaleBy, 1 / 1.5);
    } else if (e.key === '0') {
      e.preventDefault();
      fit();
    }
  });

  // Esc: đóng chú thích nổi trước, rồi mới đóng hộp; không để Esc lan ra trang (đóng ghi chú)
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (!callout.hidden) {
      e.preventDefault();
      selected = null;
      clusterSel = null;
      hideCallout();
      request();
      stage.focus({ preventScroll: true });
    }
  });
  dialog.addEventListener('cancel', (e) => {
    if (!callout.hidden) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    cam = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });

  function resize() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height || !basemap) return;
    const c = size.w ? [(size.w / 2 - t.x) / t.k, (size.h / 2 - t.y) / t.k] : null;
    size = { w: r.width, h: r.height };
    constrain();
    if (c) setT(zoomIdentity.translate(size.w / 2 - c[0] * t.k, size.h / 2 - c[1] * t.k).scale(t.k));
    request();
  }
  new ResizeObserver(() => dialog.open && resize()).observe(stage);

  function close() {
    if (dialog.open) dialog.close();
  }

  return {
    el: dialog,
    /**
     * Mở bản đồ. `id`: ghi chú đang xem (chọn thời kỳ chứa nó); `focus`: ghi chú cần chỉ ra trên
     * bản đồ (nếu có toạ độ); `opener`: phần tử trả focus về khi đóng.
     */
    async open({ id = null, focus = null, opener: from = null } = {}) {
      opener = from || document.activeElement;
      if (!dialog.open) dialog.showModal();
      setView('map');
      try {
        await load();
      } catch {
        return;
      }
      const r = stage.getBoundingClientRect();
      size = { w: r.width, h: r.height };
      constrain();
      setPeriod(periodOf(store, id || store.root?.id)?.id || store.root.id);
      fit(false);
      const target = focus && marks.find((m) => m.id === focus);
      if (target) {
        choose(focus); // hiện chú thích trước, để biết phần bản đồ còn trống
        if (inBasemap(target)) focusMark(focus, { animate: false });
      }
      request();
      pick.focus({ preventScroll: true });
      status.textContent = `Đã mở bản đồ: ${$('#map-period-title').textContent}` + (target ? ` — đang chỉ ${target.n.title}` : '');
    },
    close,
    isOpen: () => dialog.open,
    get period() {
      return period;
    },
    get selected() {
      return selected;
    },
  };
}
