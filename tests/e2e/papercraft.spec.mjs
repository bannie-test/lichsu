import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Bước 4 — phong cách giấy thủ công cho đồ thị: mỗi node là mảnh giấy cắt theo hình của loại
// (màu + hình), có lớp giấy chồng bên trong; rê chuột thì mảnh giấy được nhấc lên.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
const root = data.nodes.find((n) => n.type === 'overview');

const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const settled = (page) => page.waitForFunction(() => window.__lichsu.graph.isSettled(), null, { timeout: 30_000 });

async function nodeOnPage(page, id) {
  const box = await page.locator('#graph').boundingBox();
  const p = await page.evaluate((id) => window.__lichsu.graph.nodeScreenPos(id), id);
  return { x: box.x + p.x, y: box.y + p.y, r: p.r };
}

/** Màu trung vị của ô 5×5 px quanh điểm (x, y) trong canvas — bỏ qua sợi giấy lẻ. */
function sampleAt(page, id, dx, dy) {
  return page.evaluate(
    ({ id, dx, dy }) => {
      const c = document.getElementById('graph');
      const p = window.__lichsu.graph.nodeScreenPos(id);
      const dpr = c.width / c.getBoundingClientRect().width;
      const x = Math.round((p.x + dx * p.r) * dpr) - 2;
      const y = Math.round((p.y + dy * p.r) * dpr) - 2;
      const d = c.getContext('2d').getImageData(x, y, 5, 5).data;
      const ch = [0, 1, 2].map((i) => {
        const v = [];
        for (let j = i; j < d.length; j += 4) v.push(d[j]);
        return v.sort((a, b) => a - b)[12];
      });
      return ch;
    },
    { id, dx, dy },
  );
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const near = (got, want, tol = 34) => got.every((v, i) => Math.abs(v - want[i]) <= tol);

test.describe('Đồ thị giấy thủ công', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await ready(page);
    await settled(page);
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('mảnh giấy đúng màu theo loại, có hình tượng phân loại dán chồng', async ({ page }) => {
    await page.evaluate(() => window.__lichsu.graph.focusOn('thoi-tay-son', { k: 3 }));
    await settled(page);
    // thời kỳ: mặt trời 14 tia màu son, giữa dán con ấn bằng giấy vàng hoa hòe
    expect(near(await sampleAt(page, 'thoi-tay-son', 0, 0), hex('#e0a93c'))).toBe(true);
    expect(near(await sampleAt(page, 'thoi-tay-son', 0.6, 0.6), hex('#a8432e'))).toBe(true);
    // triều đại: ấn vuông màu hoàng thổ, giữa là mái đình màu son
    await page.evaluate(() => window.__lichsu.graph.focusOn('nha-tay-son', { k: 3 }));
    await settled(page);
    expect(near(await sampleAt(page, 'nha-tay-son', 0, 0), hex('#94371f'))).toBe(true);
    expect(near(await sampleAt(page, 'nha-tay-son', 0, 0.7), hex('#c48a2e'))).toBe(true);
  });

  test('rê chuột nhấc mảnh giấy lên, rời chuột thì đặt xuống', async ({ page }) => {
    const lift = () => page.evaluate(() => window.__lichsu.graph.byId.get('nha-tran').lift ?? 0);
    const p = await nodeOnPage(page, 'nha-tran');
    await page.mouse.move(p.x, p.y);
    await expect.poll(lift).toBe(1);
    // khi đang nhấc, mảnh giấy to hơn một chút
    const q = await page.evaluate(() => window.__lichsu.graph.byId.get('nha-tran')._screen.rd);
    expect(q).toBeGreaterThan(p.r * 1.1);
    await page.mouse.move(10, 10);
    await expect.poll(lift).toBe(0);
  });

  test('vùng trỏ theo cỡ hiển thị: node vẫn dễ trỏ khi nhìn toàn cảnh', async ({ page }) => {
    const p = await nodeOnPage(page, root.id);
    const world = await page.evaluate((id) => {
      const g = window.__lichsu.graph;
      return g.byId.get(id).r * g.transform.k;
    }, root.id);
    expect(p.r).toBeGreaterThan(world); // ở mức toàn cảnh, node tổng quan được vẽ to hơn cỡ thật
    await page.mouse.move(p.x + p.r - 1.5, p.y);
    await expect(page.locator('#hovercard .hovercard__title')).toHaveText(root.title);
  });
});

test.describe('Giấy thủ công khi giảm chuyển động', () => {
  test.use({ reducedMotion: 'reduce' });

  test('mảnh giấy nhấc lên ngay, không nảy', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const p = await nodeOnPage(page, 'nha-tran');
    await page.mouse.move(p.x, p.y);
    await expect.poll(() => page.evaluate(() => window.__lichsu.graph.byId.get('nha-tran').lift)).toBe(1);
    const v = await page.evaluate(() => window.__lichsu.graph.byId.get('nha-tran').liftV);
    expect(v).toBe(0);
  });
});
