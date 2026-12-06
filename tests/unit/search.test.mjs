// Tìm kiếm và cài đặt đồ thị — chạy trên vault thật.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVault, buildGraph } from '../../scripts/lib/vault.mjs';
import { fold } from '../../src/lib/text.js';
import { createSearch, foldKeep, parseYear, matchRanges } from '../../src/lib/search.js';
import { createSettings, sanitize, DEFAULTS, RANGES } from '../../src/data/settings.js';

const { nodes } = buildGraph(await readVault('vault'));
const search = createSearch(nodes);
const titles = (q, n = Infinity) => search.query(q).slice(0, n).map((r) => r.n.title);
const covers = (n, y) => (n.start ?? n.year) <= y && y <= (n.end ?? n.year ?? n.start);

test('foldKeep: bỏ dấu tiếng Việt mà giữ nguyên độ dài chuỗi', () => {
  assert.equal(foldKeep('Trần Hưng Đạo'), 'tran hung dao');
  for (const n of nodes) assert.equal(foldKeep(n.title).length, n.title.length, n.title);
  // chuỗi dạng tổ hợp (NFD, hay gặp khi sao chép từ macOS) vẫn gập đúng
  assert.equal(foldKeep('Trần'.normalize('NFD')), 'tran');
});

test('parseYear: nhận năm Công nguyên và trước Công nguyên', () => {
  assert.equal(parseYear('1288'), 1288);
  assert.equal(parseYear(' 938 '), 938);
  assert.equal(parseYear('năm 1010'), 1010);
  assert.equal(parseYear('179 TCN'), -179);
  assert.equal(parseYear('179tcn'), -179);
  assert.equal(parseYear('-179'), -179);
  assert.equal(parseYear('2.000 TCN'), -2000);
  for (const q of ['Trần', '1945a', 'năm', '', '19 45']) assert.equal(parseYear(q), null, q);
});

test('gõ không dấu, có dấu, hoa thường đều ra cùng một kết quả', () => {
  for (const q of ['tran nhan tong', 'Trần Nhân Tông', 'TRAN NHAN TONG', '  tran   nhan  tong ']) {
    assert.equal(titles(q, 1)[0], 'Trần Nhân Tông', q);
  }
  assert.deepEqual(search.query(''), []);
  assert.deepEqual(search.query('   '), []);
});

test('xếp hạng: trùng khớp > đầu tên > đầu một từ > giữa tên', () => {
  const r = search.query('nhan tong');
  // cả ba vua "… Nhân Tông", theo thời gian
  assert.deepEqual(r.slice(0, 3).map((x) => x.n.title), ['Lý Nhân Tông', 'Trần Nhân Tông', 'Lê Nhân Tông']);
  const scores = r.map((x) => x.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  const exact = search.query('nha tran')[0];
  assert.equal(exact.n.title, 'Nhà Trần');
  assert.equal(exact.score, 100);
  const prefix = search.query('nha tr').find((x) => x.n.title === 'Nhà Trần');
  assert.equal(prefix.score, 85);
});

test('vị trí tô sáng trên tên gốc khớp với chuỗi đã gõ', () => {
  for (const q of ['tran', 'Lê', 'thoi', 'dinh']) {
    for (const { n, hit } of search.query(q)) {
      if (hit.field !== 'title') continue;
      assert.equal(fold(n.title.slice(hit.start, hit.end)), fold(q), `${q} → ${n.title}`);
    }
  }
});

test('matchRanges: đoạn cần tô sáng — cả cụm, hoặc từng từ', () => {
  assert.deepEqual(matchRanges('Trần Nhân Tông', 'nhan tong'), [[5, 14]]);
  assert.deepEqual(matchRanges('Trần Nhân Tông', 'tong tran'), [[0, 4], [10, 14]]);
  assert.deepEqual(matchRanges('Trần Nhân Tông', 'an'), []); // không tô giữa từ khi gõ ngắn
  assert.deepEqual(matchRanges('Trần Nhân Tông', ''), []);
  assert.deepEqual(matchRanges('Lê Lê', 'le le'), [[0, 5]]);
});

test('tìm theo tên khác (aliases)', () => {
  const [first] = search.query('Trần Khâm');
  assert.equal(first.n.title, 'Trần Nhân Tông');
  assert.deepEqual(first.hit, { field: 'alias', text: 'Trần Khâm' });
  const war = search.query('chien tranh viet nam')[0];
  assert.equal(war.n.title, 'Kháng chiến chống Mỹ và thống nhất đất nước');
  assert.equal(war.hit.text, 'Chiến tranh Việt Nam');
});

test('nhiều từ không liền nhau vẫn khớp khi mỗi từ là đầu một từ trong tên / tên khác', () => {
  const r = search.query('tran tong');
  assert.ok(r.length >= 5);
  for (const { n, hit } of r) {
    assert.equal(hit.field, 'words');
    const words = [n.title, ...(n.aliases || [])].map(fold).join(' ').split(/[\s–-]+/);
    for (const w of ['tran', 'tong']) assert.ok(words.some((x) => x.startsWith(w)), `${n.title}: ${w}`);
  }
  assert.ok(r.some((x) => x.n.title === 'Trần Thái Tông'));
});

test('gõ ngắn (1–2 ký tự) chỉ khớp ở đầu từ, không khớp giữa từ', () => {
  for (const { n, hit } of search.query('an')) {
    if (hit.field !== 'title') continue;
    assert.ok(hit.start === 0 || n.title[hit.start - 1] === ' ', n.title);
  }
  assert.ok(titles('an').includes('An Dương Vương'));
  assert.ok(!titles('an').includes('Nhà Trần'));
});

test('khớp trong tóm tắt: có đoạn trích quanh chỗ khớp', () => {
  const r = search.query('bach dang');
  const inSummary = r.filter((x) => x.hit.field === 'summary');
  assert.ok(inSummary.length >= 2);
  for (const { n, hit } of inSummary) {
    assert.equal(fold(hit.snippet.match), 'bach dang');
    assert.ok(n.summary.includes(hit.snippet.match));
    assert.ok(hit.snippet.before.length + hit.snippet.after.length < 120, 'đoạn trích ngắn gọn');
  }
  // tóm tắt xếp sau mọi khớp theo tên
  const firstSummary = r.findIndex((x) => x.hit.field === 'summary');
  assert.ok(r.slice(firstSummary).every((x) => x.hit.field === 'summary'));
});

test('gõ một năm: những gì đang diễn ra năm đó, khoảng ngắn nhất trước', () => {
  const r = search.query('1290');
  assert.ok(r.length >= 3);
  assert.equal(r[0].n.title, 'Trần Nhân Tông');
  for (const { n, hit } of r) {
    assert.ok(covers(n, 1290), n.title);
    assert.notEqual(n.type, 'overview');
    assert.deepEqual(hit, { field: 'year', year: 1290 });
  }
  const bc = search.query('179 TCN');
  assert.ok(bc.some((x) => x.n.title === 'Triệu Đà'));
  for (const { n } of bc) assert.ok(covers(n, -179), n.title);
  assert.equal(search.query('1290', { limit: 2 }).length, 2);
});

// —————————————————————————— cài đặt

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), map: m };
};

test('sanitize: dữ liệu hỏng / ngoài khoảng được kẹp về giá trị hợp lệ', () => {
  assert.deepEqual(sanitize(null), { ...DEFAULTS });
  assert.deepEqual(sanitize('rác'), { ...DEFAULTS });
  const s = sanitize({ nodeSize: 99, linkWidth: -3, labels: 2.4, charge: 'abc', hidden: ['ruler', 'ruler', 'overview', 'x'], drum: 'no' });
  assert.equal(s.nodeSize, RANGES.nodeSize[1]);
  assert.equal(s.linkWidth, RANGES.linkWidth[0]);
  assert.equal(s.labels, 2);
  assert.equal(s.charge, DEFAULTS.charge);
  assert.deepEqual(s.hidden, ['ruler']);
  assert.equal(s.drum, true);
});

test('createSettings: lưu, nạp lại, bật/tắt loại, đặt lại', () => {
  const store = memory();
  const a = createSettings(store);
  const seen = [];
  a.on((state, patch) => seen.push(patch));
  a.set({ nodeSize: 1.4, drum: false });
  a.toggleType('ruler');
  assert.deepEqual(a.get().hidden, ['ruler']);
  const b = createSettings(store); // lần mở trang sau
  assert.equal(b.get().nodeSize, 1.4);
  assert.equal(b.get().drum, false);
  assert.deepEqual(b.get().hidden, ['ruler']);
  b.toggleType('ruler');
  assert.deepEqual(b.get().hidden, []);
  b.toggleType('place', false);
  b.toggleType('place', false);
  assert.deepEqual(b.get().hidden, ['place']);
  b.reset();
  assert.deepEqual(createSettings(store).get(), { ...DEFAULTS });
  assert.equal(seen.length, 2);
});

test('createSettings: localStorage hỏng hoặc bị chặn không làm vỡ trang', () => {
  assert.deepEqual(createSettings(memory({ 'lichsu:settings:v1': '{oops' })).get(), { ...DEFAULTS });
  const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
  const s = createSettings(blocked);
  s.set({ labels: 3 });
  assert.equal(s.get().labels, 3);
  assert.deepEqual(createSettings(undefined).get(), { ...DEFAULTS });
});
