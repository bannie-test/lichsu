import { test, expect } from '@playwright/test';

// Bước 1 — khung giao diện giấy: các vùng chính hiển thị, font tiếng Việt nạp đúng,
// vân giấy và mép xé được sinh, không có lỗi console.
test.describe('Khung giao diện', () => {
  test('các vùng chính hiển thị và không lỗi console', async ({ page }) => {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await page.waitForFunction(() => window.__lichsu?.ready === true);

    await expect(page.locator('.masthead')).toBeVisible();
    await expect(page.locator('.brand__title')).toHaveText('Sơ đồ Lịch sử Việt Nam');
    await expect(page.locator('#sidebar')).toBeVisible();
    await expect(page.locator('#graph')).toBeVisible();
    await expect(page.locator('#timeline')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('font Alegreya có dấu tiếng Việt được nạp', async ({ page }) => {
    await page.goto('/');
    const ok = await page.evaluate(async () => {
      await document.fonts.ready;
      await document.fonts.load('500 20px "Alegreya SC"', 'Sơ đồ Lịch sử Việt Nam');
      await document.fonts.load('400 17px "Alegreya"', 'Trần Hưng Đạo – Điện Biên Phủ');
      return (
        document.fonts.check('500 20px "Alegreya SC"', 'Sơ đồ Lịch sử') &&
        document.fonts.check('400 17px "Alegreya"', 'Trần Hưng Đạo')
      );
    });
    expect(ok).toBe(true);
  });

  test('vân giấy và mép xé được áp dụng', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__lichsu?.ready === true);
    const fibre = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fibre'));
    expect(fibre).toContain('data:image/png');
    const tear = await page.evaluate(() => document.getElementById('masthead').style.getPropertyValue('--tear'));
    expect(tear).toMatch(/^polygon\(/);
    // khung bản đồ có viền ngoài, đường kẻ trong và vạch chia
    await expect(page.locator('#plate-frame path')).toHaveCount(3);
  });

  test('không dùng màu đen/trắng tuyệt đối trong CSS', async ({ page }) => {
    await page.goto('/');
    const offenders = await page.evaluate(() => {
      const bad = [];
      for (const sheet of document.styleSheets) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const r of rules) {
          const t = r.cssText || '';
          if (/@font-face/.test(t)) continue;
          if (/#000\b|#000000\b|#fff\b|#ffffff\b|\bblack\b|\bwhite\b/i.test(t.replace(/white-space/g, ''))) bad.push(t.slice(0, 120));
        }
      }
      return bad;
    });
    expect(offenders).toEqual([]);
  });
});
