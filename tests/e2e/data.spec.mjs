import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Bước 2 — dữ liệu node: mục lục cây (thời kỳ → triều đại → vua chúa) và chú giải
// được dựng từ public/data/graph.json; cây dùng được bằng chuột lẫn bàn phím.
const graph = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
const root = graph.nodes.find((n) => n.type === 'overview');
const topPeriods = graph.nodes.filter((n) => n.parent === root.id && n.type === 'period');

test.describe('Mục lục và chú giải', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await page.waitForFunction(() => window.__lichsu?.ready === true);
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('cây cấp 1 gồm tổng quan + các thời kỳ, theo thứ tự thời gian', async ({ page }) => {
    const level1 = page.locator('#tree [role="treeitem"][aria-level="1"]');
    await expect(level1).toHaveCount(1 + topPeriods.length);
    const titles = await level1.locator(':scope > .tree__row .tree__title').allTextContents();
    expect(titles[0]).toBe('Lịch sử Việt Nam');
    expect(titles[1]).toBe('Thời tiền sử');
    expect(titles.at(-1)).toBe('Kháng chiến chống Mỹ và thống nhất đất nước');
    // năm bắt đầu tăng dần
    const starts = titles.slice(1).map((t) => topPeriods.find((p) => p.title === t).start);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });

  test('chú giải hiển thị đủ 9 loại với số đếm khớp dữ liệu', async ({ page }) => {
    const items = page.locator('#legend .legend__item');
    await expect(items).toHaveCount(9);
    const ruler = page.locator('#legend .legend__item[data-type="ruler"]');
    await expect(ruler).toContainText('Vua chúa');
    await expect(ruler.locator('.num')).toHaveText(String(graph.nodes.filter((n) => n.type === 'ruler').length));
    // loại chưa có ghi chú được in chìm
    const empty = graph.nodes.some((n) => n.type === 'work') ? 0 : 1;
    await expect(page.locator('#legend .legend__item[data-type="work"].is-blind')).toHaveCount(empty);
  });

  test('bấm mũi tên để mở thời kỳ, bấm tên để chọn và mở triều đại', async ({ page }) => {
    const period = page.locator('[role="treeitem"][data-id="thoi-ly-tran-ho"]');
    await expect(period).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-id="nha-tran"] > .tree__row')).toBeHidden();

    await period.locator(':scope > .tree__row .tree__chevron').click();
    await expect(period).toHaveAttribute('aria-expanded', 'true');
    const dynasty = page.locator('[role="treeitem"][data-id="nha-tran"]');
    await expect(dynasty.locator(':scope > .tree__row')).toBeVisible();

    const selected = page.evaluate(
      () => new Promise((r) => document.addEventListener('lichsu:select', (e) => r(e.detail), { once: true })),
    );
    await dynasty.locator(':scope > .tree__row .tree__title').click();
    expect(await selected).toEqual({ id: 'nha-tran', source: 'tree' });
    await expect(dynasty).toHaveAttribute('aria-selected', 'true');
    await expect(dynasty).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[data-id="tran-nhan-tong"] .tree__years')).toHaveText('1278 – 1293');
    await expect(page.locator('[aria-selected="true"]')).toHaveCount(1);
  });

  test('điều khiển bằng bàn phím theo mẫu ARIA tree', async ({ page }) => {
    const first = page.locator('#tree [role="treeitem"]').first();
    await first.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-id="thoi-tien-su"]')).toBeFocused();
    await page.keyboard.press('End');
    const last = page.locator('[data-id="khang-chien-chong-my-va-thong-nhat-dat-nuoc"]');
    await expect(last).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(last).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-id="xay-dung-mien-bac-dau-tranh-o-mien-nam-1954-1960"]')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(last).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(last).toHaveAttribute('aria-expanded', 'false');
    // chỉ một mục trong cây nhận Tab (tabindex lưu động)
    await expect(page.locator('#tree [tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(last).toHaveAttribute('aria-selected', 'true');
  });

  test('nhóm đang gập không nhận focus (inert)', async ({ page }) => {
    const inert = await page.evaluate(() => [...document.querySelectorAll('#tree .tree__group')].every((g) => g.inert));
    expect(inert).toBe(true);
  });
});
