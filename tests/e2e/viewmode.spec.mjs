import { test, expect } from '@playwright/test';

// Bước 20 — đóng / mở các khung (dải tiêu đề, mục lục + chú giải, dòng thời gian, tấm ghi chú)
// để mở rộng phần nhìn đồ thị; phím F = chế độ tập trung; lựa chọn được nhớ khi tải lại.
const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const graphBox = (page) => page.locator('#graph').boundingBox();
const label = (page, text) => page.locator('#viewmenu label', { hasText: text });

test.describe('Khung hiển thị', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test('ẩn từng khung: đồ thị rộng ra; nhớ khi tải lại; "Hiện tất cả" trả lại', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const b0 = await graphBox(page);
    const btn = page.locator('#btn-view');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await btn.click();
    await expect(page.locator('#viewmenu')).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');

    await label(page, 'Mục lục').click();
    await expect(page.locator('#sidebar')).toBeHidden();
    await label(page, 'Dòng thời gian').click();
    await expect(page.locator('#timeline')).toBeHidden();
    await label(page, 'Dải tiêu đề').click();
    await expect(page.locator('#masthead')).toBeHidden();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await graphBox(page)).width).toBeGreaterThan(b0.width + 250);
    await expect.poll(async () => (await graphBox(page)).height).toBeGreaterThan(b0.height + 150);

    await page.reload();
    await ready(page);
    await expect(page.locator('#sidebar')).toBeHidden();
    await expect(page.locator('#timeline')).toBeHidden();
    await expect(page.locator('#masthead')).toBeHidden();

    await page.locator('#btn-view').click();
    await page.locator('#viewmenu [data-all]').click();
    await expect(page.locator('#sidebar')).toBeVisible();
    await expect(page.locator('#timeline')).toBeVisible();
    await expect(page.locator('#masthead')).toBeVisible();
    await expect(page.locator('#btn-view')).toHaveAttribute('aria-pressed', 'false');
    // Esc đóng bảng chọn, focus về nút
    await page.keyboard.press('Escape');
    await expect(page.locator('#viewmenu')).toBeHidden();
    await expect(page.locator('#btn-view')).toBeFocused();
  });

  test('phím F: tập trung (ẩn hết, ghi chú thu thành mẩu giấy); F lần nữa trả lại như cũ', async ({ page }) => {
    await page.goto('/#/n/tran-hung-dao');
    await ready(page);
    await expect(page.locator('#note')).toBeVisible();
    // trước khi tập trung đã ẩn sẵn dòng thời gian → sau khi thoát vẫn ẩn
    await page.locator('#btn-view').click();
    await label(page, 'Dòng thời gian').click();
    await page.keyboard.press('Escape');
    await page.locator('#graph').focus();

    await page.keyboard.press('f');
    await expect(page.locator('#app')).toHaveClass(/is-focus/);
    for (const id of ['masthead', 'sidebar', 'timeline']) await expect(page.locator(`#${id}`)).toBeHidden();
    await expect(page.locator('#note')).toBeHidden();
    const tab = page.locator('#note-tab');
    await expect(tab).toBeVisible();
    await expect(tab).toContainText('Trần Hưng Đạo');
    // ghi chú thu gọn: đồ thị không còn chừa chỗ cho nó
    const area = await page.evaluate(() => window.__lichsu.graph.visibleArea);
    const w = (await graphBox(page)).width;
    expect(area.x1).toBeGreaterThan(w - 120);
    // node đang chọn được đưa về trong phần nhìn
    await expect
      .poll(async () => {
        const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('tran-hung-dao'));
        return p.x > area.x0 && p.x < area.x1 && p.y > area.y0 && p.y < area.y1;
      })
      .toBe(true);

    await page.keyboard.press('f');
    await expect(page.locator('#app')).not.toHaveClass(/is-focus/);
    await expect(page.locator('#masthead')).toBeVisible();
    await expect(page.locator('#sidebar')).toBeVisible();
    await expect(page.locator('#timeline')).toBeHidden();
    await expect(page.locator('#note')).toBeVisible();
    await expect(tab).toBeHidden();
  });

  test('mẩu giấy ở mép mở lại tấm ghi chú; mở ghi chú khác thì tên trên mẩu giấy đổi theo', async ({ page }) => {
    await page.goto('/#/n/tran-hung-dao');
    await ready(page);
    await page.evaluate(() => window.__lichsu.view.set({ note: false }));
    const tab = page.locator('#note-tab');
    await expect(tab).toContainText('Trần Hưng Đạo');
    await page.evaluate(() => window.__lichsu.router.go('nha-tran'));
    await expect(tab).toContainText('Nhà Trần');
    await expect(page.locator('#note')).toBeHidden();
    await tab.click();
    await expect(page.locator('#note')).toBeVisible();
    await expect(page.locator('#note-title')).toHaveText('Nhà Trần');
    await expect(tab).toBeHidden();
  });

  test('gõ chữ f trong ô tìm kiếm không bật chế độ tập trung', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.locator('#search-input').fill('');
    await page.locator('#search-input').type('fan');
    await expect(page.locator('#app')).not.toHaveClass(/is-focus/);
    await expect(page.locator('#masthead')).toBeVisible();
  });
});

test.describe('Khung hiển thị trên điện thoại', () => {
  test('@mobile tập trung: ẩn dải tiêu đề và dòng thời gian, ghi chú thành mẩu giấy ở đáy', async ({ page }) => {
    await page.goto('/#/n/tuyen-ngon-doc-lap');
    await ready(page);
    await page.locator('#btn-view').click();
    await expect(page.locator('#viewmenu')).toBeVisible();
    await expect(page.locator('#viewmenu label', { hasText: 'Mục lục' })).toBeHidden();
    await page.locator('#viewmenu [data-focus]').click();
    await expect(page.locator('#masthead')).toBeHidden();
    await expect(page.locator('#timeline')).toBeHidden();
    const tab = page.locator('#note-tab');
    await expect(tab).toBeVisible();
    const box = await tab.boundingBox();
    const vh = page.viewportSize().height;
    expect(box.y + box.height).toBeGreaterThan(vh - 4);
  });
});
