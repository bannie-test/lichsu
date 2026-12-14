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

// Bước 19 — nền cảnh chuyển động cho hai trang sử: Nam quốc sơn hà và Tuyên ngôn Độc lập.
test.describe('Nền cảnh theo trang sử', () => {
  const scene = (page) => page.evaluate(() => window.__lichsu.scenes.current);

  test('mở Nam quốc sơn hà → tranh sông Như Nguyệt, tờ thơ đủ 4 câu chữ Hán, có chú thích minh họa', async ({ page }) => {
    await page.goto('/#/n/nam-quoc-son-ha');
    await ready(page);
    expect(await scene(page)).toBe('nam-quoc-son-ha');
    const art = page.locator('.scene__art[data-scene="nam-quoc-son-ha"]');
    await expect(art).toHaveClass(/is-on/);
    expect(await art.locator('.sc-han').count()).toBe(28);
    const poem = await art.locator('.sc-han').allTextContents();
    expect(poem.join('')).toBe('南國山河南帝居截然定分在天書如何逆虜來侵犯汝等行看取敗虛');
    const cap = page.locator('.scene__caption');
    await expect(cap).toBeVisible();
    await expect(cap).toContainText('Minh họa');
    await expect(cap).toContainText('chưa thống nhất');
    // tranh không chặn chuột: vẫn bấm được node trên đồ thị
    expect(await page.locator('.scene').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    expect(await page.locator('.scene').getAttribute('aria-hidden')).toBe('true');
  });

  test('chuyển sang Tuyên ngôn Độc lập → tranh Ba Đình 2/9/1945; trang khác / đóng ghi chú → bỏ tranh', async ({ page }) => {
    await page.goto('/#/n/nam-quoc-son-ha');
    await ready(page);
    await page.evaluate(() => window.__lichsu.router.go('tuyen-ngon-doc-lap'));
    await expect.poll(() => scene(page)).toBe('tuyen-ngon-doc-lap');
    await expect(page.locator('.scene__art[data-scene="tuyen-ngon-doc-lap"]')).toHaveClass(/is-on/);
    await expect(page.locator('.scene__art[data-scene="nam-quoc-son-ha"]')).not.toHaveClass(/is-on/);
    await expect(page.locator('.scene__caption')).toContainText('Quảng trường Ba Đình');
    await expect(page.locator('.scene__caption')).toContainText('2/9/1945');
    await expect(page.locator('#plate')).toHaveClass(/has-scene/);
    await page.evaluate(() => window.__lichsu.router.go('ho-chi-minh'));
    await expect.poll(() => scene(page)).toBe(null);
    await expect(page.locator('#plate')).not.toHaveClass(/has-scene/);
    await expect(page.locator('.scene__caption')).toBeHidden();
    await page.evaluate(() => window.__lichsu.router.go('tuyen-ngon-doc-lap'));
    await expect.poll(() => scene(page)).toBe('tuyen-ngon-doc-lap');
    await page.keyboard.press('Escape');
    await expect.poll(() => scene(page)).toBe(null);
  });
});

test.describe('Nền cảnh khi giảm chuyển động', () => {
  test.use({ reducedMotion: 'reduce' });
  test('tranh vẫn hiện nhưng đứng yên; chữ trên tờ thơ hiện đủ ngay', async ({ page }) => {
    await page.goto('/#/n/nam-quoc-son-ha');
    await ready(page);
    const han = page.locator('.sc-han').first();
    expect(await han.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await han.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    expect(await page.locator('.sc-wave').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
});

test.describe('Nền cảnh trên điện thoại', () => {
  test('@mobile mở Tuyên ngôn Độc lập: tranh Ba Đình hiện sau đồ thị', async ({ page }) => {
    await page.goto('/#/n/tuyen-ngon-doc-lap');
    await ready(page);
    await expect(page.locator('.scene__art[data-scene="tuyen-ngon-doc-lap"]')).toHaveClass(/is-on/);
  });
});
