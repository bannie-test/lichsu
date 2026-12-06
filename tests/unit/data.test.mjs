// Kiểm tra dữ liệu lịch sử trong vault/ — chạy trên CHÍNH vault thật, không phải dữ liệu giả.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVault, buildGraph } from '../../scripts/lib/vault.mjs';
import { TYPES, PARENT_RULES, MAX_YEAR } from '../../src/lib/types.js';

const notes = await readVault('vault');
const { nodes, links, errors, warnings } = buildGraph(notes);
const byId = new Map(nodes.map((n) => [n.id, n]));
const byTitle = new Map(nodes.map((n) => [n.title, n]));

test('vault dựng được, không lỗi cấu trúc', () => {
  assert.deepEqual(errors, []);
});

test('không có cảnh báo niên đại (con nằm trong khoảng năm của cha)', () => {
  assert.deepEqual(warnings, []);
});

test('có đúng một nút tổng quan, mọi nút khác đều có cha hợp lệ', () => {
  const overviews = nodes.filter((n) => n.type === 'overview');
  assert.equal(overviews.length, 1);
  for (const n of nodes) {
    if (n.type === 'overview') continue;
    const p = byId.get(n.parent);
    assert.ok(p, `${n.title} thiếu cha`);
    assert.ok(PARENT_RULES[n.type].includes(p.type), `${n.title} (${n.type}) không thể là con của ${p.type}`);
  }
});

test('slug duy nhất, chỉ gồm a-z 0-9 và gạch nối', () => {
  assert.equal(new Set(nodes.map((n) => n.id)).size, nodes.length);
  for (const n of nodes) assert.match(n.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, n.title);
});

test('mọi nút đều có năm mốc ≤ 1975 và tóm tắt đủ dài', () => {
  for (const n of nodes) {
    if (n.type !== 'overview') assert.ok(Number.isInteger(n.year) && n.year <= MAX_YEAR, `${n.title}: năm ${n.year}`);
    assert.ok(n.summary.length >= 20, `${n.title}: thiếu tóm tắt`);
    assert.ok(!n.html.includes('is-missing'), `${n.title}: có liên kết hỏng`);
  }
});

test('mỗi thời kỳ, triều đại, vua chúa đều có khoảng năm hợp lệ', () => {
  for (const n of nodes.filter((n) => ['period', 'dynasty', 'ruler'].includes(n.type))) {
    assert.ok(Number.isInteger(n.start) && Number.isInteger(n.end), n.title);
    assert.ok(n.end >= n.start, n.title);
  }
});

test('cạnh hợp lệ: đầu mút tồn tại, không tự nối, không trùng cặp', () => {
  const pairs = new Set();
  for (const l of links) {
    assert.ok(byId.has(l.source) && byId.has(l.target), `${l.source} → ${l.target}`);
    assert.notEqual(l.source, l.target);
    assert.ok(['parent', 'seq', 'ref'].includes(l.kind));
    const k = [l.source, l.target].sort().join('|');
    assert.ok(!pairs.has(k), `trùng cạnh ${k}`);
    pairs.add(k);
  }
  assert.equal(links.filter((l) => l.kind === 'parent').length, nodes.length - 1);
});

test('đồ thị liên thông: mọi nút đi được tới nút tổng quan', () => {
  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const l of links) {
    adj.get(l.source).push(l.target);
    adj.get(l.target).push(l.source);
  }
  const root = nodes.find((n) => n.type === 'overview').id;
  const seen = new Set([root]);
  const queue = [root];
  while (queue.length) for (const m of adj.get(queue.shift())) if (!seen.has(m)) seen.add(m), queue.push(m);
  assert.equal(seen.size, nodes.length);
});

test('chuỗi thời kỳ chính nối liền từ tiền sử đến 1975, theo thứ tự thời gian', () => {
  const main = nodes.filter((n) => n.type === 'period' && n.depth === 1 && !n.parallel);
  let cur = main.find((n) => !n.prev);
  const chain = [];
  while (cur) {
    chain.push(cur);
    cur = byId.get(cur.next);
  }
  assert.equal(chain.length, main.length);
  assert.equal(chain[0].title, 'Thời tiền sử');
  assert.equal(chain.at(-1).end, 1975);
  for (let i = 1; i < chain.length; i++) assert.ok(chain[i].start >= chain[i - 1].start, chain[i].title);
});

test('các vua trong một triều đại nối nhau theo năm lên ngôi', () => {
  for (const d of nodes.filter((n) => n.type === 'dynasty')) {
    const rulers = nodes.filter((n) => n.parent === d.id && n.type === 'ruler');
    for (const r of rulers) {
      if (r.next) assert.ok(byId.get(r.next).start >= r.start, `${r.title} → ${byId.get(r.next).title}`);
      if (r.prev) assert.equal(byId.get(r.prev).next, r.id);
    }
    assert.ok(rulers.filter((r) => !r.prev).length <= 1, `${d.title} có nhiều vua đầu chuỗi`);
  }
});

test('ghi chú nằm đúng thư mục theo loại', () => {
  for (const n of nodes) {
    const dir = n.file.includes('/') ? n.file.split('/')[0] : '';
    assert.equal(dir, TYPES[n.type].folder, n.file);
  }
});

test('đối chiếu một số mốc lịch sử', () => {
  const expect = {
    'Ngô Quyền': [939, 944],
    'Đinh Tiên Hoàng': [968, 979],
    'Lý Thái Tổ': [1009, 1028],
    'Nhà Trần': [1226, 1400],
    'Lê Thái Tổ': [1428, 1433],
    'Quang Trung': [1788, 1792],
    'Gia Long': [1802, 1820],
    'Nhà Nguyễn': [1802, 1945],
    'Hồ Chí Minh': [1945, 1969],
    'Kháng chiến chống Mỹ và thống nhất đất nước': [1954, 1975],
  };
  for (const [title, [start, end]] of Object.entries(expect)) {
    const n = byTitle.get(title);
    assert.ok(n, `thiếu ${title}`);
    assert.deepEqual([n.start, n.end], [start, end], title);
  }
  assert.equal(byTitle.get('Quang Trung').parent, 'nha-tay-son');
  assert.equal(byTitle.get('Thăng Long').year, 1010);
});

test('đủ mọi loại node, mỗi loại có số lượng đáng kể', () => {
  const count = (t) => nodes.filter((n) => n.type === t).length;
  const min = { period: 25, dynasty: 20, ruler: 100, person: 50, event: 40, battle: 20, culture: 10, work: 20, place: 10 };
  for (const [t, m] of Object.entries(min)) assert.ok(count(t) >= m, `${t}: ${count(t)} < ${m}`);
});

test('đối chiếu năm của các sự kiện, trận đánh, danh nhân tiêu biểu', () => {
  const expect = {
    'Trận Bạch Đằng năm 938': 938,
    'Chiếu dời đô': 1010,
    'Trận Như Nguyệt': 1077,
    'Trận Bạch Đằng năm 1288': 1288,
    'Trận Chi Lăng – Xương Giang': 1427,
    'Bình Ngô đại cáo': 1428,
    'Trận Ngọc Hồi – Đống Đa': 1789,
    'Quốc hiệu Việt Nam': 1804,
    'Chiếu Cần Vương': 1885,
    'Thành lập Đảng Cộng sản Việt Nam': 1930,
    'Cách mạng tháng Tám': 1945,
    'Tuyên ngôn độc lập': 1945,
    'Chiến dịch Điện Biên Phủ': 1954,
    'Hiệp định Paris 1973': 1973,
    'Chiến dịch Hồ Chí Minh': 1975,
  };
  for (const [title, year] of Object.entries(expect)) {
    const n = byTitle.get(title);
    assert.ok(n, `thiếu ${title}`);
    assert.equal(n.year, year, title);
  }
  const life = { 'Trần Hưng Đạo': [1228, 1300], 'Nguyễn Trãi': [1380, 1442], 'Nguyễn Du': [1766, 1820], 'Võ Nguyên Giáp': [1911, 2013] };
  for (const [title, [start, end]] of Object.entries(life)) assert.deepEqual([byTitle.get(title).start, byTitle.get(title).end], [start, end], title);
  // danh nhân thuộc đúng triều vua / sự kiện
  assert.equal(byTitle.get('Trần Hưng Đạo').parent, byTitle.get('Trần Nhân Tông').id);
  assert.equal(byTitle.get('Nguyễn Trãi').parent, byTitle.get('Khởi nghĩa Lam Sơn').id);
});

test('sự kiện cuối cùng trên dòng thời gian là Hội nghị Hiệp thương thống nhất đất nước (11/1975)', () => {
  const events = nodes.filter((n) => n.type === 'event' || n.type === 'battle').sort((a, b) => a.year - b.year);
  const last = events.filter((n) => n.year === MAX_YEAR).map((n) => n.title);
  assert.ok(last.includes('Hội nghị Hiệp thương chính trị thống nhất đất nước'));
  assert.ok(last.includes('Chiến dịch Hồ Chí Minh'));
  assert.equal(byTitle.get('Hội nghị Hiệp thương chính trị thống nhất đất nước').date, '15 – 21/11/1975');
});

// —— Trình dựng phải bắt được dữ liệu sai (dùng ghi chú giả lập)
const note = (title, data, body = 'Một đoạn tóm tắt đủ dài để qua kiểm tra.') => ({
  file: `${TYPES[data.type]?.folder ? TYPES[data.type].folder + '/' : ''}${title}.md`,
  title,
  data,
  body,
});
const base = () => [
  note('Gốc', { type: 'overview' }),
  note('Thời A', { type: 'period', parent: '[[Gốc]]', start: 1000, end: 1100 }),
  note('Nhà B', { type: 'dynasty', parent: '[[Thời A]]', start: 1010, end: 1090 }),
];

test('bắt lỗi: liên kết hỏng, cha sai loại, năm vượt 1975, thiếu tóm tắt', () => {
  const r = buildGraph([
    ...base(),
    note('Vua C', { type: 'ruler', parent: '[[Thời A]]', start: 1010, end: 1020 }),
    note('Vua D', { type: 'ruler', parent: '[[Nhà B]]', start: 1980, end: 1990 }),
    note('Vua E', { type: 'ruler', parent: '[[Nhà B]]', start: 1020, end: 1030 }, 'Nhắc [[Không có]].'),
  ]);
  const all = r.errors.join('\n');
  assert.match(all, /không thể là con của "period"/);
  assert.match(all, /vượt phạm vi/);
  assert.match(all, /liên kết hỏng \[\[Không có\]\]/);
  assert.match(all, /thiếu đoạn tóm tắt/);
});

test('bắt lỗi: vòng lặp cha, trùng slug, sai thư mục; cảnh báo lệch niên đại', () => {
  const r = buildGraph([
    ...base(),
    note('Thời X', { type: 'period', parent: '[[Thời Y]]', start: 1000, end: 1001 }),
    note('Thời Y', { type: 'period', parent: '[[Thời X]]', start: 1000, end: 1001 }),
    note('Lê Hiến', { type: 'ruler', parent: '[[Nhà B]]', start: 1010, end: 1011 }),
    note('Lê Hiển', { type: 'ruler', parent: '[[Nhà B]]', start: 1060, end: 1061 }),
    { ...note('Sai chỗ', { type: 'person', parent: '[[Nhà B]]', start: 1040 }), file: 'Thời kỳ/Sai chỗ.md' },
    note('Vua lệch', { type: 'ruler', parent: '[[Nhà B]]', start: 1095, end: 1099 }),
  ]);
  const all = r.errors.join('\n');
  assert.match(all, /vòng lặp parent/);
  assert.match(all, /Trùng slug "le-hien"/);
  assert.match(all, /phải nằm trong thư mục "Danh nhân"/);
  assert.match(r.warnings.join('\n'), /Vua lệch: năm 1095 nằm ngoài khoảng/);
});

test('slug tự đặt trong frontmatter phân biệt hai tên chỉ khác dấu', () => {
  const r = buildGraph([
    ...base(),
    note('Lê Hiến', { type: 'ruler', parent: '[[Nhà B]]', start: 1010, end: 1011 }),
    note('Lê Hiển', { type: 'ruler', slug: 'le-hien-1060', parent: '[[Nhà B]]', start: 1060, end: 1061 }),
  ]);
  assert.deepEqual(r.errors, []);
  assert.ok(r.nodes.some((n) => n.id === 'le-hien-1060'));
});
