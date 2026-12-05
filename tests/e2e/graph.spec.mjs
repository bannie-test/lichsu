import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { nextSelect } from './helpers/events.mjs';

// Bước 3 — đồ thị lực kiểu Obsidian: vẽ trên canvas, bố cục "mặt trống đồng" (các thời kỳ
// toả theo chiều kim đồng hồ), rê chuột hiện thẻ xem trước, bấm để chọn, đồng bộ với mục lục,
// phóng to / thu nhỏ bằng nút và bàn phím, kéo được từng node.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
const root = data.nodes.find((n) => n.type === 'overview');
const periods = data.nodes
  .filter((n) => n.parent === root.id && n.type === 'period')
  .sort((a, b) => a.start - b.start);

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const settled = (page) => page.waitForFunction(() => window.__lichsu.graph.isSettled(), null, { timeout: 30_000 });
const k = (page) => page.evaluate(() => window.__lichsu.graph.transform.k);

/** Toạ độ node trên trang (cộng thêm vị trí canvas). */
async function nodeOnPage(page, id) {
  const box = await page.locator('#graph').boundingBox();
  const p = await page.evaluate((id) => window.__lichsu.graph.nodeScreenPos(id), id);
  return { x: box.x + p.x, y: box.y + p.y, r: p.r };
}

test.describe('Đồ thị lực', () => {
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

  test('canvas vẽ đủ node và có nội dung', async ({ page }) => {
    const info = await page.evaluate(() => {
      const c = document.getElementById('graph');
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0;
      for (let i = 3; i < px.length; i += 16) if (px[i] > 0) ink++;
      return { nodes: window.__lichsu.graph.nodes.length, ink, total: px.length / 16 };
    });
    expect(info.nodes).toBe(data.nodes.length);
    expect(info.ink / info.total).toBeGreaterThan(0.01);
    await expect(page.locator('#graph')).toHaveAttribute('aria-roledescription', 'đồ thị');
  });

  test('mặt trống đồng: tổng quan ở tâm, các thời kỳ toả theo chiều kim đồng hồ từ 12 giờ', async ({ page }) => {
    const pos = await page.evaluate(
      (ids) => ids.map((id) => window.__lichsu.graph.byId.get(id)).map((n) => ({ x: n.x, y: n.y })),
      [root.id, ...periods.map((p) => p.id)],
    );
    const [c, ...ps] = pos;
    expect(Math.hypot(c.x, c.y)).toBeLessThan(1);
    // góc tính từ hướng 12 giờ, tăng theo chiều kim đồng hồ (trục y hướng xuống)
    const angles = ps.map((p) => {
      const a = Math.atan2(p.y - c.y, p.x - c.x) + Math.PI / 2;
      return (a + 2 * Math.PI) % (2 * Math.PI);
    });
    for (let i = 1; i < angles.length; i++) expect(angles[i]).toBeGreaterThan(angles[i - 1]);
    expect(angles[0]).toBeLessThan(Math.PI / 4); // thời tiền sử ở gần đỉnh
  });

  test('rê chuột lên node hiện thẻ xem trước, rời đi thì ẩn', async ({ page }) => {
    const p = await nodeOnPage(page, 'nha-tran');
    await page.mouse.move(p.x, p.y);
    const card = page.locator('#hovercard');
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute('role', 'tooltip');
    await expect(card.locator('.hovercard__title')).toHaveText('Nhà Trần');
    await expect(card).toContainText('1226');
    // thẻ không che chính node đang rê
    const cb = await card.boundingBox();
    expect(overlap(cb, { x: p.x - p.r, y: p.y - p.r, width: 2 * p.r, height: 2 * p.r })).toBe(false);
    await expect(page.locator('#graph')).toHaveCSS('cursor', 'pointer');
    await page.mouse.move(10, 10);
    await expect(card).toBeHidden();
  });

  test('bấm node → chọn node và đánh dấu trong mục lục', async ({ page }) => {
    const p = await nodeOnPage(page, 'thoi-tay-son');
    const detail = await nextSelect(page);
    await page.mouse.click(p.x, p.y);
    expect(await detail()).toEqual({ id: 'thoi-tay-son', source: 'graph' });
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBe('thoi-tay-son');
    await expect(page.locator('[role="treeitem"][data-id="thoi-tay-son"]')).toHaveAttribute('aria-selected', 'true');
  });

  test('chọn trong mục lục → camera bay tới node', async ({ page }) => {
    await page.locator('[data-id="thoi-ly-tran-ho"] > .tree__row .tree__chevron').click();
    await page.locator('[data-id="nha-tran"] > .tree__row .tree__title').click();
    await expect.poll(() => page.evaluate(() => window.__lichsu.graph.selected)).toBe('nha-tran');
    await settled(page);
    const box = await page.locator('#graph').boundingBox();
    const p = await nodeOnPage(page, 'nha-tran');
    // tâm vùng còn thấy (trừ lề tiêu đề, cụm nút phóng và tấm ghi chú vừa mở bên phải)
    const area = await page.evaluate(() => window.__lichsu.graph.visibleArea);
    expect(area.x1).toBeLessThan(box.width - 300); // tấm ghi chú đã chiếm phần bên phải
    const cx = box.x + (area.x0 + area.x1) / 2;
    const cy = box.y + (area.y0 + area.y1) / 2;
    expect(Math.abs(p.x - cx)).toBeLessThan(30);
    expect(Math.abs(p.y - cy)).toBeLessThan(30);
    expect(await k(page)).toBeGreaterThanOrEqual(1.1);
  });

  test('nút phóng to, thu nhỏ, xem toàn bộ', async ({ page }) => {
    const k0 = await k(page);
    await page.locator('#btn-zoom-in').click();
    await settled(page);
    expect(await k(page)).toBeCloseTo(k0 * 1.5, 2);
    await page.locator('#btn-zoom-out').click();
    await page.locator('#btn-zoom-out').click();
    await settled(page);
    expect(await k(page)).toBeCloseTo(k0 / 1.5, 2);
    await page.locator('#btn-zoom-fit').click();
    await settled(page);
    expect(await k(page)).toBeCloseTo(k0, 2);
  });

  test('bàn phím trên canvas: + phóng to, mũi tên di chuyển, 0 xem toàn bộ', async ({ page }) => {
    const t0 = await page.evaluate(() => ({ ...window.__lichsu.graph.transform }));
    await page.locator('#graph').focus();
    await page.keyboard.press('+');
    await settled(page);
    expect(await k(page)).toBeCloseTo(t0.k * 1.4, 2);
    const before = await page.evaluate(() => window.__lichsu.graph.transform.x);
    await page.keyboard.press('ArrowLeft');
    expect(await page.evaluate(() => window.__lichsu.graph.transform.x)).toBeCloseTo(before + 60, 1);
    await page.keyboard.press('0');
    await settled(page);
    expect(await k(page)).toBeCloseTo(t0.k, 2);
  });

  test('kéo một node: node bám theo con trỏ', async ({ page }) => {
    const p = await nodeOnPage(page, 'thoi-tay-son');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 40, p.y + 30, { steps: 6 });
    await page.mouse.move(p.x + 80, p.y + 60, { steps: 6 });
    await expect
      .poll(async () => {
        const q = await nodeOnPage(page, 'thoi-tay-son');
        return Math.hypot(q.x - (p.x + 80), q.y - (p.y + 60));
      })
      .toBeLessThan(2);
    await page.mouse.up();
    // kéo không phải là bấm: không chọn node
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBeNull();
  });
});

test.describe('Đồ thị khi giảm chuyển động', () => {
  test.use({ reducedMotion: 'reduce' });

  test('bố cục tính xong ngay, không hoạt ảnh', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    expect(await page.evaluate(() => window.__lichsu.graph.isSettled())).toBe(true);
    const k0 = await k(page);
    await page.locator('#btn-zoom-in').click();
    // không có hoạt ảnh camera: đổi mức phóng ngay lập tức
    expect(await k(page)).toBeCloseTo(k0 * 1.5, 2);
  });
});

test.describe('Đồ thị trên điện thoại @mobile', () => {
  test('tờ bản đồ chiếm hết bề ngang, mục lục là ngăn kéo, các nút không chồng nhau @mobile', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const vw = page.viewportSize().width;
    const atlas = await page.locator('#atlas').boundingBox();
    expect(atlas.width).toBeGreaterThan(vw - 40);
    expect(atlas.height).toBeGreaterThan(400);
    const canvas = await page.locator('#graph').boundingBox();
    expect(canvas.width).toBeGreaterThan(vw - 60);
    // mục lục đóng: ẩn hẳn (ngoài màn hình, không nhận Tab), không chiếm cột lưới
    await expect(page.locator('#sidebar')).toBeHidden();
    // cụm nút phóng không đè lên nút phát của dòng thời gian
    const zoom = await page.locator('.plate__zoom').boundingBox();
    const play = await page.locator('#btn-play').boundingBox();
    expect(overlap(zoom, play)).toBe(false);
    // mở ngăn kéo rồi chọn một thời kỳ: ngăn kéo tự đóng, đồ thị chọn node đó
    await page.locator('#btn-menu').click();
    await expect(page.locator('#btn-menu')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#sidebar')).toBeVisible();
    await expect
      .poll(async () => (await page.locator('#sidebar').boundingBox()).x)
      .toBeGreaterThanOrEqual(0);
    await page.locator('[data-id="thoi-tay-son"] > .tree__row .tree__title').click();
    await expect(page.locator('#btn-menu')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#sidebar')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__lichsu.graph.selected)).toBe('thoi-tay-son');
  });
});
