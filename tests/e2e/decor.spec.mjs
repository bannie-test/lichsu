import { test, expect } from '@playwright/test';

// Bước 19 — chim Lạc bay ngang nền trang trên máy tính, mỗi 5 phút một lần.
const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const flights = (page) => page.evaluate(() => window.__lichsu.lac.flights);

test.describe('Chim Lạc bay ngang nền', () => {
  test('lần đầu sau ít giây, rồi cứ 5 phút một lần; không chặn chuột, ẩn với trình đọc màn hình', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await ready(page);
    expect(await page.evaluate(() => window.__lichsu.lac.every)).toBe(5 * 60 * 1000);
    await page.clock.runFor(13_000);
    expect(await flights(page)).toBe(1);
    const bird = page.locator('.lac');
    await expect(bird).toHaveClass(/is-flying/);
    await expect(bird).toHaveAttribute('aria-hidden', 'true');
    expect(await bird.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    await page.clock.runFor(4 * 60 * 1000);
    expect(await flights(page)).toBe(1);
    await page.clock.runFor(60 * 1000 + 500);
    expect(await flights(page)).toBe(2);
  });

  test('bay hết một lượt thì rời khỏi màn hình và tự dọn', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    // tắt lịch bay tự động để lượt bay tay không bị lượt tự động chen ngang
    await page.evaluate(() => {
      window.__lichsu.lac.stop();
      window.__lichsu.lac.fly();
    });
    const bird = page.locator('.lac');
    await expect(bird).toHaveClass(/is-flying/);
    await page.waitForTimeout(4000);
    const box = await bird.boundingBox();
    expect(box.x).toBeGreaterThan(-200);
    expect(box.x).toBeLessThan(1440);
    await expect(bird).not.toHaveClass(/is-flying/, { timeout: 20_000 });
  });
});

test.describe('Chim Lạc khi giảm chuyển động', () => {
  test.use({ reducedMotion: 'reduce' });
  test('không bay', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    expect(await page.evaluate(() => window.__lichsu.lac.fly())).toBe(false);
    await expect(page.locator('.lac')).toHaveCount(0);
  });
});

test.describe('Chim Lạc trên điện thoại', () => {
  test('@mobile không bay', async ({ page }) => {    await page.goto('/');
    await ready(page);
    expect(await page.evaluate(() => window.__lichsu.lac.fly())).toBe(false);
    await expect(page.locator('.lac')).toHaveCount(0);
  });
});
