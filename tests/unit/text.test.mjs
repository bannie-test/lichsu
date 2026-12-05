import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fold,
  slugify,
  formatYear,
  formatRange,
  parseWikilinks,
  stripWikilinks,
  escapeHtml,
} from '../../src/lib/text.js';

test('fold: bỏ dấu tiếng Việt, đ → d, chữ thường', () => {
  assert.equal(fold('Trần Hưng Đạo'), 'tran hung dao');
  assert.equal(fold('ĐIỆN BIÊN PHỦ'), 'dien bien phu');
  assert.equal(fold('Lê Hiển Tông'), fold('Lê Hiến Tông'));
  assert.equal(fold(null), '');
});

test('fold: chuỗi đã tổ hợp sẵn (NFD) cho cùng kết quả', () => {
  assert.equal(fold('Nguyễn'.normalize('NFD')), 'nguyen');
});

test('slugify: tạo slug ASCII an toàn cho URL', () => {
  assert.equal(slugify('Thời Lý – Trần – Hồ'), 'thoi-ly-tran-ho');
  assert.equal(slugify('Nhà Triệu (Nam Việt)'), 'nha-trieu-nam-viet');
  assert.equal(slugify('Đại Việt thế kỷ XVI – XVIII'), 'dai-viet-the-ky-xvi-xviii');
  assert.equal(slugify('  Xây dựng miền Bắc, đấu tranh ở miền Nam 1954 – 1960 '), 'xay-dung-mien-bac-dau-tranh-o-mien-nam-1954-1960');
  assert.match(slugify('Lê Trung Tông (Lê trung hưng)'), /^[a-z0-9-]+$/);
});

test('formatYear: năm âm là trước Công nguyên, có dấu chấm hàng nghìn', () => {
  assert.equal(formatYear(938), '938');
  assert.equal(formatYear(-179), '179 TCN');
  assert.equal(formatYear(-28000), '28.000 TCN');
  assert.equal(formatYear(-400000), '400.000 TCN');
  assert.equal(formatYear(null), '');
});

test('formatRange: khoảng năm, ước đoán, vắt qua Công nguyên', () => {
  assert.equal(formatRange(1279, 1293), '1279 – 1293');
  assert.equal(formatRange(1400, 1400), '1400');
  assert.equal(formatRange(-257, -179), '257 – 179 TCN');
  assert.equal(formatRange(-179, 938), '179 TCN – 938');
  assert.equal(formatRange(-700, -208, { approx: true }), 'khoảng 700 – 208 TCN');
  assert.equal(formatRange(1010, null), '1010');
  assert.equal(formatRange(null, null), '');
});

test('parseWikilinks: [[Đích]], [[Đích|Nhãn]], [[Đích#Mục|Nhãn]]', () => {
  const links = parseWikilinks('Xem [[Thăng Long]], [[Lý Thái Tổ|Lý Công Uẩn]] và [[Nhà Trần#Kháng chiến|ba lần]].');
  assert.deepEqual(links, [
    { target: 'Thăng Long', heading: null, label: 'Thăng Long' },
    { target: 'Lý Thái Tổ', heading: null, label: 'Lý Công Uẩn' },
    { target: 'Nhà Trần', heading: 'Kháng chiến', label: 'ba lần' },
  ]);
});

test('stripWikilinks: giữ lại nhãn hiển thị', () => {
  assert.equal(stripWikilinks('Vua [[Lý Thái Tổ|Lý Công Uẩn]] dời đô về [[Thăng Long]].'), 'Vua Lý Công Uẩn dời đô về Thăng Long.');
});

test('escapeHtml: thoát ký tự HTML', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});
