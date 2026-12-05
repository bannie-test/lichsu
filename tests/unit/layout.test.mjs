// Bố cục "mặt trống đồng" (src/graph/layout.js) — chạy trên dữ liệu thật dựng từ vault/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVault, buildGraph } from '../../scripts/lib/vault.mjs';
import { createStore } from '../../src/data/store.js';
import { radialTargets, ringRadius, START_ANGLE } from '../../src/graph/layout.js';

const { nodes, links } = buildGraph(await readVault('vault'));
const store = createStore({ nodes, links, meta: {} });
const RING = 250;
const targets = radialTargets(store, { ring: RING });
const EPS = 1e-9;

test('mọi node đều có vị trí đích; tổng quan ở tâm', () => {
  assert.equal(targets.size, nodes.length);
  const c = targets.get(store.root.id);
  assert.equal(c.x, 0);
  assert.equal(c.y, 0);
});

test('các thời kỳ lớn chia đủ một vòng, bắt đầu từ 12 giờ, theo chiều kim đồng hồ', () => {
  const periods = store.children.get(store.root.id);
  const t = periods.map((p) => targets.get(p.id));
  assert.ok(Math.abs(t[0].a0 - START_ANGLE) < 0.05);
  assert.ok(Math.abs(t.at(-1).a1 - (START_ANGLE + 2 * Math.PI)) < 0.05);
  for (let i = 1; i < t.length; i++) assert.ok(t[i].angle > t[i - 1].angle, periods[i].title);
  for (const p of t) assert.equal(p.r, RING);
});

test('quạt góc của con nằm trong quạt của cha, anh em không chồng lên nhau', () => {
  for (const n of nodes) {
    const kids = store.children.get(n.id);
    if (!kids.length) continue;
    const p = targets.get(n.id);
    let prevEnd = -Infinity;
    for (const k of kids) {
      const t = targets.get(k.id);
      assert.ok(t.a0 >= p.a0 - EPS && t.a1 <= p.a1 + EPS, `${k.title} ra ngoài quạt của ${n.title}`);
      assert.ok(t.a0 >= prevEnd - EPS, `${k.title} chồng lên anh em`);
      assert.ok(t.a1 > t.a0, `${k.title} có quạt rỗng`);
      prevEnd = t.a1;
    }
  }
});

test('bán kính tăng theo độ sâu', () => {
  for (let d = 1; d < 6; d++) assert.ok(ringRadius(d + 1, RING) > ringRadius(d, RING));
  for (const n of nodes) {
    if (!n.parent) continue;
    assert.ok(targets.get(n.id).r > targets.get(n.parent).r, n.title);
  }
});

test('thời kỳ ít ghi chú vẫn có quạt góc đủ rộng cho nhãn', () => {
  const periods = store.children.get(store.root.id);
  const fair = (2 * Math.PI) / periods.length;
  for (const p of periods) {
    const t = targets.get(p.id);
    assert.ok(t.a1 - t.a0 > fair * 0.3, `${p.title}: quạt quá hẹp`);
  }
});

test('mặt trống bầu dục giữ nguyên góc và diện tích', () => {
  const aspect = 1.44;
  const wide = radialTargets(store, { ring: RING, aspect });
  for (const n of nodes) {
    const a = targets.get(n.id);
    const b = wide.get(n.id);
    assert.equal(b.angle, a.angle);
    assert.ok(Math.abs(b.x - a.x * 1.2) < 1e-6 && Math.abs(b.y - a.y / 1.2) < 1e-6, n.title);
  }
});
