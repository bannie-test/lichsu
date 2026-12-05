// Dòng thời gian: thang thời gian (src/lib/timescale.js), bố cục theo làn (timeTargets trong
// src/graph/layout.js) và việc lưu bố cục trong cài đặt — chạy trên dữ liệu thật dựng từ vault/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVault, buildGraph } from '../../scripts/lib/vault.mjs';
import { createTimeScale, mainChain, shortTitle, yearOf } from '../../src/lib/timescale.js';
import { timeTargets, LANES } from '../../src/graph/layout.js';
import { MAX_YEAR } from '../../src/lib/types.js';
import { formatYear } from '../../src/lib/text.js';
import { sanitize, createSettings } from '../../src/data/settings.js';

const { nodes } = buildGraph(await readVault('vault'));
const scale = createTimeScale(nodes);
const years = [...new Set(nodes.map(yearOf).filter((y) => y != null))].sort((a, b) => a - b);

// —————————————————————————— thang thời gian

test('chuỗi thời kỳ lớn: nối nhau bằng prev → next, năm tăng dần, từ tiền sử đến chống Mỹ', () => {
  const chain = mainChain(nodes);
  assert.ok(chain.length >= 10, `chỉ có ${chain.length} thời kỳ`);
  assert.equal(chain[0].id, 'thoi-tien-su');
  assert.equal(chain.at(-1).id, 'khang-chien-chong-my-va-thong-nhat-dat-nuoc');
  for (let i = 1; i < chain.length; i++) {
    assert.equal(chain[i - 1].next, chain[i].id);
    assert.ok(yearOf(chain[i]) > yearOf(chain[i - 1]), chain[i].title);
  }
  // thời kỳ chạy song song (các quốc gia cổ phương Nam) nằm riêng, không chen vào chuỗi
  assert.ok(!chain.some((n) => n.id === 'cac-quoc-gia-co-o-phuong-nam'));
  assert.deepEqual(
    scale.parallel.map((b) => b.id),
    ['cac-quoc-gia-co-o-phuong-nam'],
  );
});

test('pos: 0 ở năm sớm nhất, 1 ở năm 1975, kẹp ở hai đầu, tăng ngặt theo năm', () => {
  assert.equal(scale.pos(scale.first), 0);
  assert.equal(scale.pos(MAX_YEAR), 1);
  assert.equal(scale.pos(scale.first - 5000), 0);
  assert.equal(scale.pos(2000), 1);
  assert.equal(scale.pos(null), null);
  for (let i = 1; i < years.length; i++) {
    const [a, b] = [Math.min(years[i - 1], MAX_YEAR), Math.min(years[i], MAX_YEAR)];
    if (a < b) assert.ok(scale.pos(b) > scale.pos(a), `${a} → ${b}`);
  }
});

test('year(pos(y)) trả lại đúng năm (tiền sử: sai số dưới 0,5%)', () => {
  for (const y of years.filter((v) => v <= MAX_YEAR)) {
    const back = scale.year(scale.pos(y));
    assert.ok(Math.abs(back - y) <= Math.max(0, Math.abs(y) * 0.005), `${y} → ${back}`);
  }
  assert.equal(scale.year(0), scale.first);
  assert.equal(scale.year(1), MAX_YEAR);
});

test('thang giãn theo mật độ: thời kỳ nhiều trang sử rộng hơn, nhưng không thời kỳ nào quá hẹp', () => {
  const width = (id) => {
    const b = scale.bands.find((x) => x.id === id);
    return b.p1 - b.p0;
  };
  // 400 năm Lý – Trần – Hồ (nhiều vua, nhiều sự kiện) rộng hơn cả 400.000 năm tiền sử
  assert.ok(width('thoi-ly-tran-ho') > width('thoi-tien-su'));
  for (const b of scale.bands) assert.ok(b.p1 - b.p0 >= 0.03, `${b.title} chỉ rộng ${(b.p1 - b.p0).toFixed(3)}`);
});

test('các dải thời kỳ nối liền nhau, phủ kín trục từ 0 đến 1', () => {
  const b = scale.bands;
  assert.equal(b[0].p0, 0);
  assert.equal(b.at(-1).p1, 1);
  for (let i = 1; i < b.length; i++) {
    assert.equal(b[i].p0, b[i - 1].p1, b[i].title);
    assert.ok(b[i].p1 > b[i].p0, b[i].title);
    assert.equal(b[i].start, b[i - 1].end);
  }
});

test('tên ngắn của dải: trường short trong ghi chú, không có thì tên gốc / tên khác ngắn hơn', () => {
  assert.equal(scale.bands.find((x) => x.id === 'thoi-ly-tran-ho').short, 'Lý – Trần – Hồ');
  assert.equal(scale.bands.find((x) => x.id === 'khang-chien-chong-my-va-thong-nhat-dat-nuoc').short, 'Chống Mỹ');
  for (const b of scale.bands) assert.ok(b.short.length <= 20, b.short);
  assert.equal(shortTitle({ title: 'Nhà Lý' }), 'Nhà Lý');
  const long = 'Một cái tên rất dài, dài hơn hai mươi ký tự';
  assert.equal(shortTitle({ title: long, aliases: ['Tên khác cũng dài quá mức cho phép', 'Tên khác'] }), 'Tên khác');
  assert.equal(shortTitle({ title: long, aliases: ['Tên khác cũng dài quá mức cho phép'] }), 'Tên khác cũng dài quá mức cho phép');
  assert.equal(shortTitle({ title: long, aliases: [] }), long);
});

test('vạch chia: tăng dần, hai vạch cách nhau đủ xa, mốc thời kỳ là vạch chính', () => {
  for (const gap of [0.01, 0.03, 0.08]) {
    const t = scale.ticks(gap);
    assert.ok(t.length >= 3);
    for (let i = 1; i < t.length; i++) assert.ok(t[i].p - t[i - 1].p >= gap - 1e-9, `${t[i - 1].label} – ${t[i].label}`);
  }
  const fine = scale.ticks(0.002);
  for (const a of scale.anchors) assert.ok(fine.some((t) => t.year === a && t.major), `thiếu mốc ${a}`);
  assert.equal(fine[0].label, formatYear(scale.first));
  assert.equal(fine.at(-1).label, '1975');
  // dày hơn thì có thêm vạch phụ (năm tròn) giữa các mốc
  assert.ok(fine.some((t) => !t.major));
});

// —————————————————————————— bố cục theo làn

const size = (n) => ({ r: n.type === 'period' ? 12 : n.type === 'dynasty' ? 9 : 7, font: n.type === 'period' ? 16 : 11 });
const W = 3200;
const L = timeTargets(nodes, scale, { width: W, size });
const xOf = (y) => (scale.pos(y) - 0.5) * W;
const laneOf = (type) => L.lanes.find((l) => LANES.find((x) => x.key === l.key).types.includes(type));

test('mỗi node có vị trí: x đúng năm, dải giấy dài đúng từ năm bắt đầu tới năm kết thúc', () => {
  assert.equal(L.targets.size, nodes.length);
  for (const n of nodes) {
    const t = L.targets.get(n.id);
    const y = yearOf(n);
    if (y == null) {
      assert.ok(t.outside, `${n.title} không có năm nhưng vẫn nằm trên trục`);
      continue;
    }
    if (n.end != null && n.end > y) {
      assert.ok(Math.abs(t.x - t.span / 2 - xOf(y)) < 1e-6, n.title);
      assert.ok(Math.abs(t.x + t.span / 2 - xOf(n.end)) < 1e-6, n.title);
    } else {
      assert.ok(Math.abs(t.x - xOf(y)) < 1e-6, n.title);
      assert.equal(t.span, 0);
    }
  }
});

test('trước – sau trên trục: Lý < Trần < Hồ < Lê sơ; Trần Thái Tông < Trần Nhân Tông', () => {
  const start = (id) => L.targets.get(id).x - L.targets.get(id).span / 2;
  const seq = ['nha-ly', 'nha-tran', 'nha-ho', 'nha-le-so', 'nha-mac', 'nha-tay-son', 'nha-nguyen'];
  for (let i = 1; i < seq.length; i++) assert.ok(start(seq[i]) > start(seq[i - 1]), `${seq[i - 1]} → ${seq[i]}`);
  assert.ok(start('tran-nhan-tong') > start('tran-thai-tong'));
});

test('các làn theo thứ tự thời kỳ → triều đại → vua chúa → …, không chồng nhau; node ở đúng làn', () => {
  const keys = LANES.map((l) => l.key).filter((k) => L.lanes.some((l) => l.key === k));
  assert.deepEqual(L.lanes.map((l) => l.key), keys);
  for (let i = 1; i < L.lanes.length; i++) assert.ok(L.lanes[i].y0 > L.lanes[i - 1].y1, L.lanes[i].key);
  for (const n of nodes) {
    const t = L.targets.get(n.id);
    if (t.outside) continue;
    const lane = laneOf(n.type);
    assert.ok(t.y > lane.y0 && t.y < lane.y1, `${n.title} ra ngoài làn ${lane.key}`);
  }
});

test('trong mỗi hàng: các dải giấy chỉ nối đuôi chứ không chồng nhau, các mảnh giấy không đè nhau', () => {
  const rows = new Map();
  for (const n of nodes) {
    const t = L.targets.get(n.id);
    if (t.outside) continue;
    const key = Math.round(t.y * 1000);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push({ a: t.x - t.span / 2, b: t.x + t.span / 2, x: t.x, r: size(n).r, title: n.title });
  }
  for (const items of rows.values()) {
    const bars = items.filter((it) => it.b > it.a).sort((p, q) => p.a - q.a);
    for (let i = 1; i < bars.length; i++) assert.ok(bars[i].a >= bars[i - 1].b - 0.01, `dải ${bars[i - 1].title} chồng lên ${bars[i].title}`);
    const dots = [...items].sort((p, q) => p.x - q.x);
    for (let i = 1; i < dots.length; i++) assert.ok(dots[i].x - dots[i].r >= dots[i - 1].x + dots[i - 1].r, `${dots[i - 1].title} đè lên ${dots[i].title}`);
  }
});

test('làn gọn: các đời vua nối nhau chung hàng, chỉ những gì song song mới tách hàng', () => {
  const rulers = L.lanes.find((l) => l.key === 'ruler');
  assert.ok(rulers.rows <= 6, `làn vua chúa có ${rulers.rows} hàng`);
  // bốn đời vua Trần đầu tiên (1226 – 1314) nối đuôi nhau trên cùng một hàng
  const y = ['tran-thai-tong', 'tran-thanh-tong', 'tran-nhan-tong', 'tran-anh-tong'].map((id) => L.targets.get(id).y);
  assert.equal(new Set(y).size, 1);
  // vua Lê trung hưng và chúa Trịnh cùng thời → khác hàng
  const le = nodes.find((n) => n.type === 'ruler' && n.parent === 'nha-le-trung-hung' && n.start <= 1700 && n.end >= 1700);
  const trinh = nodes.find((n) => n.type === 'ruler' && n.parent === 'chua-trinh' && n.start <= 1700 && n.end >= 1700);
  assert.ok(le && trinh, 'thiếu dữ liệu vua Lê / chúa Trịnh quanh năm 1700');
  assert.notEqual(L.targets.get(le.id).y, L.targets.get(trinh.id).y);
});

// —————————————————————————— cài đặt: bố cục được nhớ

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}

test('cài đặt: bố cục chỉ nhận "web" | "time", mặc định "web"', () => {
  assert.equal(sanitize({}).layout, 'web');
  assert.equal(sanitize({ layout: 'time' }).layout, 'time');
  assert.equal(sanitize({ layout: 'grid' }).layout, 'web');
  assert.equal(sanitize({ layout: 42 }).layout, 'web');
});

test('cài đặt: bố cục được lưu; "Đặt lại mặc định" không đổi bố cục đang dùng', () => {
  const storage = memoryStorage();
  const s = createSettings(storage);
  const patches = [];
  s.on((state, patch) => patches.push(patch));
  s.set({ layout: 'time', nodeSize: 1.5 });
  assert.equal(createSettings(storage).get().layout, 'time');
  s.reset();
  assert.equal(s.get().layout, 'time');
  assert.equal(s.get().nodeSize, 1);
  assert.ok(!('layout' in patches.at(-1)), 'đặt lại không được phát thay đổi bố cục');
  assert.equal(createSettings(storage).get().layout, 'time');
});
