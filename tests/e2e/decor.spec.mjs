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

// Bước 19 – 21 — nền ảnh tĩnh cho hai trang sử: Nam quốc sơn hà (ảnh tượng Lý Thường Kiệt) và
// Tuyên ngôn Độc lập (ảnh tư liệu thật của TTXVN, có ghi nguồn).
test.describe('Nền cảnh theo trang sử', () => {
  const scene = (page) => page.evaluate(() => window.__lichsu.scenes.current);

  test('mở Nam quốc sơn hà → ảnh tượng Thái úy Lý Thường Kiệt làm nền, có chú thích và nguồn ảnh', async ({ page }) => {
    await page.goto('/#/n/nam-quoc-son-ha');
    await ready(page);
    expect(await scene(page)).toBe('nam-quoc-son-ha');
    const art = page.locator('.scene__art[data-scene="nam-quoc-son-ha"]');
    await expect(art).toHaveClass(/is-on/);
    const photo = art.locator('img.scene__photo');
    await expect(photo).toHaveAttribute('src', 'images/ly-thuong-kiet-tuong.jpg');
    await expect.poll(() => photo.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(1000);
    const cap = page.locator('.scene__caption');
    await expect(cap).toBeVisible();
    await expect(cap).toContainText('tượng Thái úy Lý Thường Kiệt');
    await expect(cap).toContainText('chưa thống nhất');
    await expect(cap).toContainText('Báo Dân trí');
    // ảnh tĩnh: không phần tử nào chạy hoạt ảnh
    const moving = await art.evaluate((el) =>
      [...el.querySelectorAll('*')].filter((x) => getComputedStyle(x).animationName !== 'none').length,
    );
    expect(moving).toBe(0);
    // ảnh không chặn chuột: vẫn bấm được node trên đồ thị
    expect(await page.locator('.scene').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    expect(await page.locator('.scene').getAttribute('aria-hidden')).toBe('true');
  });

  test('chuyển sang Tuyên ngôn Độc lập → ảnh tư liệu thật Ba Đình 2/9/1945, ghi nguồn TTXVN; trang khác / đóng ghi chú → bỏ ảnh', async ({ page }) => {
    await page.goto('/#/n/nam-quoc-son-ha');
    await ready(page);
    await page.evaluate(() => window.__lichsu.router.go('tuyen-ngon-doc-lap'));
    await expect.poll(() => scene(page)).toBe('tuyen-ngon-doc-lap');
    await expect(page.locator('.scene__art[data-scene="tuyen-ngon-doc-lap"]')).toHaveClass(/is-on/);
    await expect(page.locator('.scene__art[data-scene="nam-quoc-son-ha"]')).not.toHaveClass(/is-on/);
    const photo = page.locator('.scene__art[data-scene="tuyen-ngon-doc-lap"] img.scene__photo');
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(600);
    await expect(page.locator('.scene__caption')).toContainText('Ảnh tư liệu');
    await expect(page.locator('.scene__caption')).toContainText('Quảng trường Ba Đình');
    await expect(page.locator('.scene__caption')).toContainText('2/9/1945');
    const src = page.locator('.scene__caption a');
    await expect(src).toHaveText('Tư liệu TTXVN');
    await expect(src).toHaveAttribute('href', /^https:\/\/nvsk\.vnanet\.vn\//);
    await expect(src).toHaveAttribute('rel', /noopener/);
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
  test('ảnh nền vẫn hiện', async ({ page }) => {
    await page.goto('/#/n/nam-quoc-son-ha');
    await ready(page);
    await expect(page.locator('.scene__art[data-scene="nam-quoc-son-ha"]')).toHaveClass(/is-on/);
    await expect(page.locator('.scene__art[data-scene="nam-quoc-son-ha"] img')).toBeVisible();
  });
});

test.describe('Nền cảnh trên điện thoại', () => {
  test('@mobile mở Tuyên ngôn Độc lập: ảnh Ba Đình hiện sau đồ thị', async ({ page }) => {
    await page.goto('/#/n/tuyen-ngon-doc-lap');
    await ready(page);
    await expect(page.locator('.scene__art[data-scene="tuyen-ngon-doc-lap"]')).toHaveClass(/is-on/);
  });
});

// Bước 21 — ảnh trong tấm ghi chú: tượng Lý Thường Kiệt, chân dung Chủ tịch Hồ Chí Minh
test.describe('Ảnh trong ghi chú', () => {
  for (const [id, src, text, credit] of [
    ['ly-thuong-kiet', 'images/ly-thuong-kiet-tuong.jpg', 'Tượng Thái úy Lý Thường Kiệt', 'Báo Dân trí'],
    ['ho-chi-minh', 'images/ho-chi-minh.jpg', 'Chân dung Chủ tịch Hồ Chí Minh', 'Tư liệu'],
  ]) {
    test(`${id}: ảnh hiện đủ, vừa tấm ghi chú, có mô tả và nguồn ảnh`, async ({ page }) => {
      await page.goto(`/#/n/${id}`);
      await ready(page);
      const img = page.locator('#note .note__figure img');
      await expect(img).toHaveAttribute('src', src);
      await expect(img).toHaveAttribute('alt', /.{12,}/);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBeGreaterThan(500);
      const cap = page.locator('#note .note__figure figcaption');
      await expect(cap).toContainText(text);
      await expect(cap).toContainText(`Ảnh: ${credit}`);
      const fit = await img.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const box = el.closest('.note__scroll').getBoundingClientRect();
        return { inside: r.left >= box.left - 1 && r.right <= box.right + 1, h: el.offsetHeight }; // cỡ thật, không tính phần nghiêng
      });
      expect(fit.inside).toBe(true);
      expect(fit.h).toBeGreaterThan(150);
      expect(fit.h).toBeLessThanOrEqual(321);
    });
  }
  test('@mobile chân dung Bác Hồ vừa bề ngang tấm ghi chú', async ({ page }) => {
    await page.goto('/#/n/ho-chi-minh');
    await ready(page);
    const img = page.locator('#note .note__figure img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBeGreaterThan(500);
    const w = await img.evaluate((el) => [el.getBoundingClientRect().right, innerWidth]);
    expect(w[0]).toBeLessThanOrEqual(w[1]);
  });
});
