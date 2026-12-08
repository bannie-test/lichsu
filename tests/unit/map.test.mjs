// Bước 11 — hộp bản đồ theo thời kỳ: phép chiếu phía trình duyệt khớp d3-geo lúc dựng nền, các
// hàm gom cụm / mũi tên mép khung / giãn nhãn, cấu hình từng thời kỳ (khung nhìn, nhãn, đường, mốc
// mở cõi, địa điểm bối cảnh) và độ phủ toạ độ của dữ liệu thật trong vault.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { geoContains } from 'd3-geo';
import { readVault, buildGraph } from '../../scripts/lib/vault.mjs';
import { BBOX, WIDTH, fitProjection, dropInverted } from '../../scripts/lib/basemap.mjs';
import { createStore } from '../../src/data/store.js';
import { createProjection, projectBox } from '../../src/map/projection.js';
import { clusterPoints, edgePoint, spreadVertically } from '../../src/map/cluster.js';
import { ARCHIPELAGOS, BASE_LABELS, ERA_MAPS, FAR_REGIONS, MAP_NOTES, farRegion, mapConfig, mapItems, periodOf, periodOptions } from '../../src/map/eras.js';

const notes = await readVault('vault');
const { nodes, links } = buildGraph(notes);
const store = createStore({ nodes, links, meta: {} });
const fit = fitProjection();
const proj = createProjection({ scale: fit.scale, translate: fit.translate });

const [W, S, E, N] = BBOX;
const inBbox = ([lat, lon]) => lon >= W && lon <= E && lat >= S && lat <= N;

// —————————————————————————— phép chiếu

test('phép chiếu Mercator phía trình duyệt khớp d3-geo (sai lệch < 0,01 đơn vị)', () => {
  for (const [lat, lon] of [
    [21.03, 105.85], // Hà Nội
    [10.78, 106.7], // Sài Gòn
    [16.4, 112.05], // Hoàng Sa
    [9.75, 113.85], // Trường Sa
    [48.857, 2.352], // Pa-ri (ngoài khung nền)
    [S, W],
    [N, E],
  ]) {
    const [x, y] = proj.project([lat, lon]);
    const [dx, dy] = fit.proj([lon, lat]);
    if (inBbox([lat, lon])) {
      assert.ok(Math.abs(x - dx) < 0.01 && Math.abs(y - dy) < 0.01, `${lat},${lon}: ${x},${y} ≠ ${dx},${dy}`);
    }
    const [lat2, lon2] = proj.invert([x, y]);
    assert.ok(Math.abs(lat2 - lat) < 1e-9 && Math.abs(lon2 - lon) < 1e-9, 'invert(project(p)) = p');
  }
});

test('khung nền: góc tây-bắc ở (0, 0), rộng đúng WIDTH; đơn vị/km tăng dần lên phía bắc', () => {
  const b = projectBox(proj, BBOX);
  assert.ok(Math.abs(b.x0) < 1e-6 && Math.abs(b.y0) < 1e-6);
  assert.ok(Math.abs(b.x1 - WIDTH) < 1e-6);
  assert.ok(Math.abs(b.y1 - fit.height) < 0.6);
  assert.ok(proj.unitsPerKm(21) > proj.unitsPerKm(10));
  // 1° kinh tuyến ở xích đạo ≈ 111,3 km
  const unitsPerDeg = proj.project([0, 106])[0] - proj.project([0, 105])[0];
  assert.ok(Math.abs(unitsPerDeg / proj.unitsPerKm(0) - 111.19) < 0.2);
});

test('nền đất liền: bỏ đa giác ngược chiều — biển không bị tô thành đất', async () => {
  const require = createRequire(import.meta.url);
  const topo = JSON.parse(await readFile(require.resolve('world-atlas/land-10m.json'), 'utf8'));
  const raw = feature(topo, topo.objects.land);
  const land = dropInverted(raw);
  const sea = [[112.5, 14.0], [107.5, 20.0], [103.0, 9.5]]; // Biển Đông, vịnh Bắc Bộ, vịnh Thái Lan
  const ground = [[105.85, 21.03], [106.7, 10.78], [107.59, 16.46]]; // Hà Nội, Sài Gòn, Huế
  assert.ok(sea.some((p) => geoContains(raw, p)), 'dữ liệu gốc có đa giác suy biến (nếu hết thì bỏ bước lọc được)');
  for (const p of sea) assert.equal(geoContains(land, p), false, `biển ${p} bị tính là đất`);
  for (const p of ground) assert.equal(geoContains(land, p), true, `đất ${p} bị mất`);
});

// —————————————————————————— gom cụm, mũi tên mép khung, giãn nhãn

test('clusterPoints: gom tham lam theo ưu tiên, tâm cụm là điểm đầu tiên', () => {
  const pts = [
    { id: 'a', x: 100, y: 100 },
    { id: 'b', x: 110, y: 104 },
    { id: 'c', x: 300, y: 100 },
    { id: 'd', x: 125, y: 100 }, // cách a 25 > 19 → cụm riêng
    { id: 'e', x: 296, y: 112 },
  ];
  const cs = clusterPoints(pts, 19);
  assert.deepEqual(
    cs.map((c) => c.members.map((m) => m.id)),
    [['a', 'b'], ['c', 'e'], ['d']],
  );
  assert.deepEqual([cs[0].x, cs[0].y], [100, 100]);
  assert.deepEqual(clusterPoints([], 19), []);
});

test('edgePoint: trong khung → null; ngoài khung → trên mép (lùi vào), đúng hướng', () => {
  assert.equal(edgePoint(50, 50, 100, 100), null);
  const right = edgePoint(500, 50, 100, 100, 20);
  assert.deepEqual([right.x, right.y, right.angle], [80, 50, 0]);
  const up = edgePoint(50, -400, 100, 100, 20);
  assert.deepEqual([up.x, up.y, up.angle], [50, 20, -90]);
  const nw = edgePoint(-1000, -1000, 200, 100, 10);
  assert.ok(Math.abs(nw.y - 10) < 1e-9 && nw.x > 0 && nw.x < 100, 'góc tây-bắc: chạm mép trên trước');
});

test('spreadVertically: các thẻ không còn chồng nhau, giữ thứ tự trên-dưới', () => {
  const out = spreadVertically(
    [
      { k: 1, y: 10, h: 17 },
      { k: 2, y: 12, h: 17 },
      { k: 3, y: 60, h: 17 },
      { k: 0, y: 5, h: 17 },
    ],
    3,
  );
  assert.deepEqual(out.map((o) => o.k), [0, 1, 2, 3]);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].y >= out[i - 1].y + out[i - 1].h + 3 - 1e-9);
});

// —————————————————————————— cấu hình bản đồ của từng thời kỳ

test('ERA_MAPS chỉ cấu hình cho thời kỳ có thật; mọi khung nhìn nằm trong nền', () => {
  for (const [id, cfg] of Object.entries(ERA_MAPS)) {
    const n = store.get(id);
    assert.ok(n, `ERA_MAPS có khoá lạ: ${id}`);
    assert.ok(n.type === 'period' || n.type === 'overview', `${id} không phải thời kỳ`);
    if (cfg.view) {
      const [w, s, e, nn] = cfg.view;
      assert.ok(w < e && s < nn, `${id}: khung nhìn ngược`);
      assert.ok(w >= W && e <= E && s >= S && nn <= N, `${id}: khung nhìn ra ngoài nền`);
    }
  }
});

test('nhãn, đường, mốc mở cõi: nằm trong nền; mốc xếp theo năm; bối cảnh có toạ độ', () => {
  const opts = periodOptions(store);
  assert.equal(opts[0].id, store.root.id);
  assert.equal(opts[0].title, 'Toàn bộ lịch sử');
  assert.equal(opts.length, 1 + nodes.filter((n) => n.type === 'period').length, 'mọi thời kỳ đều có trong ô chọn');
  for (const { id } of opts) {
    const cfg = mapConfig(store, id);
    for (const l of [...cfg.labels, ...BASE_LABELS]) {
      assert.ok(l.text && inBbox(l.at), `${id}: nhãn ${l.text} ra ngoài nền`);
      assert.ok(['realm', 'polity', 'region', 'people', 'river', 'sea', 'bay'].includes(l.kind), `${id}: loại nhãn lạ ${l.kind}`);
    }
    for (const line of cfg.lines) {
      assert.ok(['line', 'route', 'trail'].includes(line.kind), `${id}: loại đường lạ ${line.kind}`);
      assert.ok(line.points.length >= 2 && line.points.every(inBbox), `${id}: đường ${line.text} ra ngoài nền`);
    }
    const years = cfg.milestones.map((m) => m.year);
    assert.deepEqual(years, [...years].sort((a, b) => a - b), `${id}: mốc mở cõi chưa xếp theo năm`);
    for (const m of cfg.milestones) assert.ok(inBbox(m.at) && m.text, `${id}: mốc ${m.year} sai`);
    for (const c of cfg.context) {
      const n = store.get(c.id);
      assert.ok(n?.loc, `${id}: địa điểm bối cảnh ${c.id} không có hoặc chưa có toạ độ`);
    }
    // nhãn có thể dùng HTML trong nguồn; nguồn trích phải đủ tên sách và nơi xuất bản / tác giả
    for (const s of cfg.sources) assert.ok(s.length > 30, `${id}: nguồn quá sơ sài`);
  }
});

test('Hoàng Sa, Trường Sa luôn được vẽ và ghi rõ chủ quyền Việt Nam', () => {
  assert.deepEqual(ARCHIPELAGOS.map((a) => a.id), ['hoang-sa', 'truong-sa']);
  for (const a of ARCHIPELAGOS) {
    assert.match(a.text, /^Quần đảo (Hoàng Sa|Trường Sa)$/);
    assert.ok(inBbox(a.center));
  }
  assert.ok(MAP_NOTES.some((s) => s.includes('Hoàng Sa') && s.includes('Trường Sa') && s.includes('chủ quyền của Việt Nam')));
});

test('periodOf / mapItems: chọn đúng thời kỳ, lấy cả cây con', () => {
  assert.equal(periodOf(store, 'tran-hung-dao').id, 'thoi-ly-tran-ho'); // người → vua → triều đại → thời kỳ
  assert.equal(periodOf(store, 'nguyen-van-troi').id, 'chong-chien-luoc-chien-tranh-dac-biet-1961-1965');
  assert.equal(periodOf(store, 'thoi-ly-tran-ho').id, 'thoi-ly-tran-ho');
  assert.equal(periodOf(store, store.root.id).id, store.root.id);
  const { located, unlocated } = mapItems(store, 'thoi-ly-tran-ho');
  const ids = new Set(located.map((n) => n.id));
  for (const id of ['thang-long', 'tran-hung-dao', 'nha-ly']) assert.ok(ids.has(id), `thiếu ${id}`);
  assert.ok(located.every((n) => n.loc) && unlocated.every((n) => !n.loc));
  assert.ok(!located.concat(unlocated).some((n) => n.type === 'overview'));
  // Toàn bộ lịch sử = mọi ghi chú (trừ nút tổng quan)
  const all = mapItems(store, store.root.id);
  assert.equal(all.located.length + all.unlocated.length, nodes.length - 1);
});

// —————————————————————————— độ phủ toạ độ của dữ liệu thật

test('mọi trận đánh và di chỉ văn hoá đều có toạ độ; địa danh (trừ tuyến đường) cũng vậy', () => {
  for (const n of nodes) {
    if (n.type === 'battle' || n.type === 'culture') assert.ok(n.loc, `${n.title} thiếu toạ độ`);
    if (n.type === 'place' && n.id !== 'duong-truong-son') assert.ok(n.loc, `${n.title} thiếu toạ độ`);
    if (n.loc) assert.ok(n.where, `${n.title} có toạ độ nhưng thiếu dòng nơi chốn`);
  }
  const located = nodes.filter((n) => n.loc).length;
  assert.ok(located >= 190, `chỉ ${located} ghi chú có toạ độ`);
});

test('toạ độ nằm trong khung nền, hoặc ở một vùng xa có tên (châu Âu, Nhật Bản)', () => {
  assert.ok(FAR_REGIONS.length >= 2);
  for (const n of nodes) {
    if (!n.loc) continue;
    const [lat, lon] = n.loc;
    assert.ok(Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180, `${n.title}: toạ độ hỏng`);
    assert.ok(inBbox(n.loc) || farRegion(n.loc), `${n.title}: ${n.loc} ở ngoài nền mà không thuộc vùng xa nào`);
  }
  assert.equal(farRegion([48.857, 2.352]), 'châu Âu');
  assert.equal(farRegion([35.69, 139.69]), 'Nhật Bản');
  assert.equal(farRegion([21.03, 105.85]), null);
});
