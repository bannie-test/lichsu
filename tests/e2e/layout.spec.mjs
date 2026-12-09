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

// Thanh công cụ của tờ đồ thị (Bản đồ · Mạng lưới / Dòng thời gian · Cài đặt): đủ chữ khi rộng, chỉ
// còn biểu tượng khi chật — tờ hẹp, hoặc tấm ghi chú lấy mất phần lớn bề ngang. Ở mọi cỡ màn hình:
// không tràn khỏi tờ giấy, không đè tên tờ đang hiện, không chui xuống dưới tấm ghi chú.
const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);

/** Đợi mọi chuyển tiếp CSS đang chạy (thanh công cụ lùi sang trái, tên tờ mờ dần…) xong hẳn. */
const transitionsDone = (page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished.catch(() => {})),
    ),
  );

const toolbarFit = (page) =>
  page.evaluate(() => {
    const r = (el) => el.getBoundingClientRect();
    const plate = r(document.querySelector('.plate'));
    const tb = r(document.querySelector('.plate__toolbar'));
    const title = document.querySelector('.plate__title');
    const titleShown = Number(getComputedStyle(title).opacity) > 0.05;
    const label = title.querySelector('.label');
    const sub = title.querySelector('p');
    // phần chữ nhìn thấy được của tên tờ (bị cắt "…" thì chỉ tới mép hộp chữ)
    const range = document.createRange();
    range.selectNodeContents(label);
    const textRight = Math.min(range.getBoundingClientRect().right, r(label).right);
    const subRight = getComputedStyle(sub).display === 'none' ? -Infinity : r(sub).right;
    const note = document.querySelector('#note');
    const nb = note.classList.contains('is-open') ? r(note) : null;
    const beside = nb && nb.top < tb.bottom && nb.bottom > tb.top; // tấm ghi chú ở mép phải (máy tính)
    return {
      inside: tb.left >= plate.left + 8 && tb.right <= plate.right - 8,
      clearOfTitle: !titleShown || Math.max(textRight, subRight) <= tb.left,
      clearOfNote: !beside || tb.right <= nb.left,
      compact: getComputedStyle(document.querySelector('#btn-layout-web > span')).position === 'absolute',
      titleCut: label.scrollWidth > label.clientWidth + 1,
    };
  });

test.describe('Thanh công cụ của tờ đồ thị luôn vừa chỗ', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  for (const [w, h] of [
    [900, 800],
    [1024, 768],
    [1100, 800],
    [1280, 800],
    [1366, 768],
    [1440, 900],
    [1680, 1050],
  ]) {
    test(`${w}×${h}: không tràn, không đè tên tờ, không chui dưới tấm ghi chú`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/');
      await ready(page);
      await page.evaluate(() => document.fonts.ready);
      await transitionsDone(page);
      const free = await toolbarFit(page);
      expect(free).toMatchObject({ inside: true, clearOfTitle: true, titleCut: false });
      // còn đủ chỗ thì giữ chữ trên nút
      if (w >= 1100) expect(free.compact).toBe(false);

      await page.evaluate(() => (location.hash = '#/n/nha-tran'));
      await expect(page.locator('#note')).toHaveClass(/is-open/);
      await transitionsDone(page);
      const withNote = await toolbarFit(page);
      expect(withNote).toMatchObject({ inside: true, clearOfTitle: true, clearOfNote: true });
      if (w >= 1366) expect(withNote.compact).toBe(false);
      if (w <= 1280) expect(withNote.compact).toBe(true);
    });
  }

  test('điện thoại: thanh công cụ gọn trong tờ, tên tờ vẫn hiện, nút Bản đồ bấm được @mobile', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    await transitionsDone(page);
    expect(await toolbarFit(page)).toMatchObject({ inside: true, clearOfTitle: true, compact: true, titleCut: false });
    await expect(page.locator('.plate__title .label')).toBeVisible();
    // chữ trên nút đã ẩn nhưng tên nút vẫn còn cho trình đọc màn hình
    await expect(page.getByRole('button', { name: 'Mạng lưới' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dòng thời gian' })).toBeVisible();
    // mở ghi chú (kéo lên từ đáy): thanh công cụ đứng yên, tên tờ không mờ đi
    await page.evaluate(() => (location.hash = '#/n/nha-tran'));
    await expect(page.locator('#note')).toHaveClass(/is-open/);
    await transitionsDone(page);
    expect(await toolbarFit(page)).toMatchObject({ inside: true, clearOfTitle: true });
    await expect(page.locator('.plate__title')).toHaveCSS('opacity', '1');
    await page.evaluate(() => (location.hash = '#/'));
    await expect(page.locator('#note')).not.toHaveClass(/is-open/);
    await page.locator('#btn-map').click();
    await expect(page.locator('#map-dialog')).toHaveAttribute('open', '');
  });
});
