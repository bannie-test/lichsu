import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES } from '../../src/lib/types.js';
import { SHAPES, GLYPHS } from '../../src/lib/shapes.js';

// Bước 19 — mỗi loại node có mảnh giấy (hình bóng) và một hình tượng phân loại riêng.
test('mỗi loại có hình bóng và hình tượng phân loại, không loại nào trùng hình tượng', () => {
  const used = new Set();
  for (const [type, t] of Object.entries(TYPES)) {
    assert.ok(SHAPES[t.shape], `${type}: thiếu hình bóng ${t.shape}`);
    assert.ok(GLYPHS[t.glyph], `${type}: thiếu hình tượng ${t.glyph}`);
    assert.ok(!used.has(t.glyph), `${type}: hình tượng ${t.glyph} đã dùng cho loại khác`);
    used.add(t.glyph);
  }
});

test('hình tượng theo yêu cầu: danh nhân = người, văn hóa = trống đồng, thời kỳ = con ấn, trận đánh = hai thanh kiếm', () => {
  assert.equal(TYPES.person.glyph, 'person');
  assert.equal(TYPES.culture.glyph, 'drum');
  assert.equal(TYPES.period.glyph, 'seal');
  assert.equal(TYPES.battle.glyph, 'swords');
});

test('hình tượng là path SVG hợp lệ, cỡ vừa trong mảnh giấy', () => {
  for (const [k, g] of Object.entries(GLYPHS)) {
    assert.match(g.d, /^M[-\d.\sMLCQAZ]+$/, k);
    assert.ok(g.s > 0.3 && g.s <= 0.8, `${k}: cỡ ${g.s}`);
    if (g.rule) assert.ok(['evenodd', 'nonzero'].includes(g.rule), k);
  }
});
