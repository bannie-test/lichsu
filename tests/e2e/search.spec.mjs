import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { nextSelect } from './helpers/events.mjs';

// Bước 6 — tìm kiếm (combobox), bộ lọc theo loại (chú giải), bảng cài đặt đồ thị.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
const byId = new Map(data.nodes.map((n) => [n.id, n]));
const count = (type) => data.nodes.filter((n) => n.type === type).length;
const covers = (n, y) => (n.start ?? n.year) <= y && y <= (n.end ?? n.year ?? n.start);

const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const settled = (page) => page.waitForFunction(() => window.__lichsu.graph.isSettled(), null, { timeout: 30_000 });
const options = (page) => page.evaluate(() => window.__lichsu.graph.options);
const hiddenIds = (page) => page.evaluate(() => window.__lichsu.graph.nodes.filter((n) => n.hidden).map((n) => n.id));

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test.describe('Tìm kiếm', () => {
  test('Ctrl K mở ô tìm; gõ không dấu; kết quả tốt nhất chọn sẵn; Enter mở ghi chú', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const input = page.locator('#search-input');
    await expect(input).toHaveAttribute('role', 'combobox');
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await page.locator('#graph').focus();
    await page.keyboard.press('Control+k');
    await expect(input).toBeFocused();
    await page.keyboard.type('tran nhan tong');
    // danh sách kết quả thay chỗ mục lục
    await expect(page.locator('#search-panel')).toBeVisible();
    await expect(page.locator('#browse')).toBeHidden();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    const first = page.locator('#search-results [role="option"]').first();
    await expect(first).toHaveAttribute('data-id', 'tran-nhan-tong');
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(input).toHaveAttribute('aria-activedescendant', 'sr-tran-nhan-tong');
    await expect(first.locator('.result__title mark')).toHaveText('Trần Nhân Tông');
    await expect(page.locator('#status')).toHaveText(/kết quả cho “tran nhan tong”$/);

    const selected = await nextSelect(page);
    await page.keyboard.press('Enter');
    expect(await selected()).toEqual({ id: 'tran-nhan-tong', source: 'search' });
    await expect(page).toHaveURL(/#\/n\/tran-nhan-tong$/);
    await expect(page.locator('#note-title')).toHaveText('Trần Nhân Tông');
    await expect(first).toHaveClass(/is-current/);
    // máy tính: focus ở lại ô tìm để duyệt tiếp các kết quả
    await expect(input).toBeFocused();
  });

  test('phím "/" mở ô tìm; mũi tên chọn; Esc xoá ô và trả lại mục lục', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const input = page.locator('#search-input');
    await page.keyboard.press('/');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(''); // phím "/" không bị gõ vào ô
    await page.keyboard.type('nha');
    const opts = page.locator('#search-results [role="option"]');
    expect(await opts.count()).toBeGreaterThan(5);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(opts.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#search-results [aria-selected="true"]')).toHaveCount(1);
    await page.keyboard.press('ArrowUp');
    const id = await opts.nth(1).getAttribute('id');
    await expect(input).toHaveAttribute('aria-activedescendant', id);
    // đang gõ trong ô thì "/" là một ký tự bình thường
    await page.keyboard.type('/');
    await expect(input).toHaveValue('nha/');
    await expect(page.locator('#search-empty')).toContainText('Không thấy ghi chú nào khớp');
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    // Esc lần đầu: xoá ô tìm, mục lục hiện lại, focus vẫn ở ô
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('');
    await expect(page.locator('#browse')).toBeVisible();
    await expect(page.locator('#search-panel')).toBeHidden();
    await expect(input).toBeFocused();
    await expect(input).not.toHaveAttribute('aria-activedescendant', /.+/);
  });

  test('gõ một năm: những gì đang diễn ra năm đó', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const input = page.locator('#search-input');
    await input.fill('1290');
    await expect(page.locator('#search-label')).toContainText('Năm 1290');
    const ids = await page.locator('#search-results [role="option"]').evaluateAll((els) => els.map((e) => e.dataset.id));
    expect(ids[0]).toBe('tran-nhan-tong');
    for (const id of ids) expect(covers(byId.get(id), 1290), id).toBe(true);
    await input.fill('179 TCN');
    await expect(page.locator('#search-label')).toContainText('Năm 179 TCN');
    const bc = await page.locator('#search-results [role="option"]').evaluateAll((els) => els.map((e) => e.dataset.id));
    expect(bc.length).toBeGreaterThan(2);
    for (const id of bc) expect(covers(byId.get(id), -179), id).toBe(true);
  });

  test('tên khác và tóm tắt: dòng phụ cho biết vì sao khớp', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.locator('#search-input').fill('tran kham');
    const alias = page.locator('#search-results [data-id="tran-nhan-tong"]');
    await expect(alias.locator('.result__ctx')).toContainText('Còn gọi Trần Khâm');
    await expect(alias.locator('.result__ctx mark')).toHaveText('Trần Khâm');
    await page.locator('#search-input').fill('bach dang');
    const quote = page.locator('#search-results .result__ctx--quote').first();
    await expect(quote.locator('mark')).toHaveText(/Bạch Đằng/i);
  });

  test('bấm vào kết quả: mở ghi chú, ô tìm giữ focus; nút ✕ xoá ô', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const input = page.locator('#search-input');
    await input.fill('ly thai');
    await page.locator('#search-results [data-id="ly-thai-tong"]').click();
    await expect(page).toHaveURL(/#\/n\/ly-thai-tong$/);
    await expect(page.locator('#note-title')).toHaveText('Lý Thái Tông');
    await expect(input).toBeFocused();
    await expect(page.locator('#search-results [data-id="ly-thai-tong"]')).toHaveAttribute('aria-selected', 'true');
    await page.locator('#search-clear').click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(page.locator('#search-clear')).toBeHidden();
    await expect(page.locator('#browse')).toBeVisible();
  });
});

test.describe('Bộ lọc theo loại (chú giải)', () => {
  test('bấm "Vua chúa": ẩn khỏi đồ thị, không bấm trúng được, nhớ sau khi tải lại', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await settled(page);
    const btn = page.locator('#legend button[data-type="ruler"]');
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    // ô của node vua chúa trước khi ẩn (để thử bấm vào chỗ trống đó)
    const box = await page.locator('#graph').boundingBox();
    const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('ly-thai-to'));
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect((await hiddenIds(page)).length).toBe(count('ruler'));
    await page.mouse.click(box.x + p.x, box.y + p.y);
    await page.waitForTimeout(200);
    await expect(page).not.toHaveURL(/ly-thai-to/);
    // ô đánh dấu tương ứng trong bảng cài đặt cũng bỏ chọn
    await page.locator('#btn-settings').click();
    await expect(page.locator('#settings input[data-type="ruler"]')).not.toBeChecked();

    await page.reload();
    await ready(page);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect((await hiddenIds(page)).length).toBe(count('ruler'));
    // mở ghi chú một vị vua: node đang chọn vẫn hiện, kết quả tìm kiếm ghi rõ loại đang bị lọc
    await page.locator('#search-input').fill('tran nhan tong');
    await page.keyboard.press('Enter');
    await expect(page.locator('#note-title')).toHaveText('Trần Nhân Tông');
    expect(await hiddenIds(page)).not.toContain('tran-nhan-tong');
    expect((await hiddenIds(page)).length).toBe(count('ruler') - 1);
    await expect(page.locator('#search-results [data-id="tran-nhan-tong"]')).toHaveClass(/is-filtered/);
    // bật lại
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(await hiddenIds(page)).toEqual([]);
    await expect(page.locator('#search-results [data-id="tran-nhan-tong"]')).not.toHaveClass(/is-filtered/);
  });

  test('"Ẩn hết" rồi bật vài loại: chỉ còn đúng các loại đó; "Hiện hết" bật lại tất cả; nhớ sau khi tải lại', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await settled(page);
    const show = page.locator('#legend-show-all');
    const hide = page.locator('#legend-hide-all');
    await expect(show).toHaveAttribute('aria-disabled', 'true');
    await expect(hide).toHaveAttribute('aria-disabled', 'false');
    await hide.click();
    // focus vẫn ở nút vừa bấm (aria-disabled, không phải disabled)
    await expect(hide).toBeFocused();
    await expect(hide).toHaveAttribute('aria-disabled', 'true');
    await expect(show).toHaveAttribute('aria-disabled', 'false');
    for (const b of await page.locator('#legend button[data-type]').all()) await expect(b).toHaveAttribute('aria-pressed', 'false');
    expect((await hiddenIds(page)).length).toBe(data.nodes.length - 1); // chỉ còn nút tổng quan
    await expect(page.locator('#status')).toContainText('Đã ẩn tất cả');
    // bảng cài đặt cũng bỏ chọn hết
    await page.locator('#btn-settings').click();
    for (const c of await page.locator('#settings input[data-type]').all()) await expect(c).not.toBeChecked();
    await page.keyboard.press('Escape');

    // chỉ xem trận đánh + danh nhân
    await page.locator('#legend button[data-type="battle"]').click();
    await page.locator('#legend button[data-type="person"]').click();
    const visibleTypes = () =>
      page.evaluate(() => [...new Set(window.__lichsu.graph.nodes.filter((n) => !n.hidden).map((n) => n.type))].sort());
    expect(await visibleTypes()).toEqual(['battle', 'overview', 'person']);
    await expect(hide).toHaveAttribute('aria-disabled', 'false');
    await expect(show).toHaveAttribute('aria-disabled', 'false');

    await page.reload();
    await ready(page);
    expect(await visibleTypes()).toEqual(['battle', 'overview', 'person']);
    // "Hiện hết" bằng bàn phím
    await show.focus();
    await page.keyboard.press('Enter');
    expect(await hiddenIds(page)).toEqual([]);
    await expect(show).toHaveAttribute('aria-disabled', 'true');
    for (const b of await page.locator('#legend button[data-type]').all()) await expect(b).toHaveAttribute('aria-pressed', 'true');
    // nút đang in chìm (aria-disabled) — Playwright coi là không bấm được; ép bấm: không làm gì
    await expect(show).toBeDisabled();
    await show.click({ force: true });
    expect(await hiddenIds(page)).toEqual([]);
  });

  test('loại chưa có ghi chú thì nút lọc bị vô hiệu hoá', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    for (const type of ['period', 'dynasty', 'ruler', 'person', 'event', 'battle', 'culture', 'work', 'place']) {
      const b = page.locator(`#legend button[data-type="${type}"]`);
      if (count(type)) await expect(b).toBeEnabled();
      else await expect(b).toBeDisabled();
    }
  });
});

test.describe('Bảng cài đặt đồ thị', () => {
  test('mở bằng nút ⚙, focus vào hộp thoại; Esc đóng và trả focus về nút', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const btn = page.locator('#btn-settings');
    const panel = page.locator('#settings');
    await expect(panel).toBeHidden();
    await btn.click();
    await expect(panel).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toHaveAttribute('role', 'dialog');
    await expect(panel).toHaveAccessibleName('Cài đặt đồ thị');
    await expect(panel).toBeFocused();
    // nằm gọn trong tờ bản đồ
    const pb = await panel.boundingBox();
    const plate = await page.locator('#plate').boundingBox();
    expect(pb.y + pb.height).toBeLessThanOrEqual(plate.y + plate.height);
    await page.keyboard.press('Tab');
    await expect(panel.locator('.settings__close')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(btn).toBeFocused();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    // nút ✕ cũng đóng; bấm lại nút ⚙ cũng đóng
    await btn.click();
    await panel.locator('.settings__close').click();
    await expect(panel).toBeHidden();
    await btn.click();
    await btn.click();
    await expect(panel).toBeHidden();
  });

  test('hộp thoại không chặn: vẫn bấm đồ thị mở ghi chú được, Esc trong bảng không đóng ghi chú', async ({ page }) => {
    await page.goto('/#/n/nha-ly');
    await ready(page);
    await page.locator('#btn-settings').click();
    await expect(page.locator('#settings')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#settings')).toBeHidden();
    await expect(page.locator('#note')).toBeVisible(); // Esc chỉ đóng bảng cài đặt
    await page.locator('#btn-settings').click();
    // bảng cài đặt lùi sang trái cùng thanh công cụ, không bị tấm ghi chú che
    const pb = await page.locator('#settings').boundingBox();
    const nb = await page.locator('#note').boundingBox();
    expect(pb.x + pb.width).toBeLessThan(nb.x);
  });

  test('thanh trượt, ô đánh dấu đổi đồ thị ngay; lưu lại; đặt lại mặc định', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.locator('#btn-settings').click();
    await page.locator('#set-nodeSize').fill('1.5');
    expect((await options(page)).nodeSize).toBe(1.5);
    await expect(page.locator('#set-nodeSize-out')).toHaveText('1.5×');
    await expect(page.locator('#set-nodeSize')).toHaveAttribute('aria-valuetext', '1.5×');
    // bàn phím trên thanh trượt
    await page.locator('#set-labels').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect((await options(page)).labels).toBe(2);
    await expect(page.locator('#set-labels-out')).toHaveText('+2');
    // nhãn hiện sớm hơn nhưng không nhỏ hơn mức đọc được
    await page.locator('#settings .check', { hasText: 'Hoa văn mặt trống đồng' }).click();
    await page.locator('#settings .check', { hasText: 'Liên kết tham chiếu' }).click();
    expect(await options(page)).toMatchObject({ drum: false, refs: false });
    // bộ lọc trong bảng đồng bộ với chú giải
    await page.locator('#settings .check', { hasText: 'Địa danh' }).click();
    await expect(page.locator('#legend button[data-type="place"]')).toHaveAttribute('aria-pressed', 'false');
    expect((await hiddenIds(page)).length).toBe(count('place'));

    await page.reload();
    await ready(page);
    expect(await options(page)).toMatchObject({ nodeSize: 1.5, labels: 2, drum: false, refs: false });
    expect((await hiddenIds(page)).length).toBe(count('place'));
    await page.locator('#btn-settings').click();
    await expect(page.locator('#set-nodeSize')).toHaveValue('1.5');
    await expect(page.locator('#settings .check', { hasText: 'Hoa văn mặt trống đồng' }).locator('input')).not.toBeChecked();

    await page.locator('.settings__reset').click();
    expect(await options(page)).toMatchObject({ nodeSize: 1, linkWidth: 1, labels: 0, drum: true, refs: true, charge: 1, distance: 1, pull: 1 });
    expect(await hiddenIds(page)).toEqual([]);
    await expect(page.locator('#legend button[data-type="place"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#set-nodeSize')).toHaveValue('1');
  });

  test('đổi lực: mô phỏng chạy lại, bố cục giãn ra rồi lắng', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await settled(page);
    const spread = () =>
      page.evaluate(() => {
        const ns = window.__lichsu.graph.nodes;
        return ns.reduce((s, n) => s + Math.hypot(n.x, n.y), 0) / ns.length;
      });
    const before = await spread();
    await page.locator('#btn-settings').click();
    await page.locator('#set-charge').fill('2.5');
    await page.locator('#set-distance').fill('1.8');
    expect(await page.evaluate(() => window.__lichsu.graph.isSettled())).toBe(false);
    await settled(page);
    expect(await spread()).toBeGreaterThan(before * 1.05);
  });
});

test.describe('Giảm chuyển động', () => {
  test.use({ reducedMotion: 'reduce' });

  test('đổi lực: bố cục tính lại tức thì, không chạy hoạt ảnh', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const pos = () => page.evaluate(() => window.__lichsu.graph.nodes.find((n) => n.id === 'nha-tran')).then((n) => [n.x, n.y]);
    const before = await pos();
    await page.locator('#btn-settings').click();
    await page.locator('#set-distance').fill('2');
    await settled(page);
    expect(await page.evaluate(() => window.__lichsu.graph.sim.alpha())).toBeLessThan(0.002);
    expect(await pos()).not.toEqual(before);
  });
});

test.describe('Tìm kiếm trên điện thoại @mobile', () => {
  test('nút kính lúp mở ngăn kéo với ô tìm; chọn kết quả → ngăn kéo đóng, focus vào ghi chú @mobile', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    // tên trang không bị các nút trên dải tiêu đề cắt mất
    expect(await page.evaluate(() => {
      const t = document.querySelector('.brand__title');
      return t.scrollWidth <= t.clientWidth && t.getBoundingClientRect().right <= document.querySelector('.masthead__tools').getBoundingClientRect().left;
    })).toBe(true);
    await page.locator('#btn-search').click();
    await expect(page.locator('#sidebar')).toBeVisible();
    await expect(page.locator('#search-input')).toBeFocused();
    await page.keyboard.type('ly thai to');
    await page.locator('#search-results [data-id="ly-thai-to"]').click();
    await expect(page).toHaveURL(/#\/n\/ly-thai-to$/);
    await expect(page.locator('#sidebar')).toBeHidden();
    await expect(page.locator('#note-title')).toBeFocused();
  });

  test('bảng cài đặt nằm gọn trong màn hình @mobile', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.locator('#btn-settings').click();
    const pb = await page.locator('#settings').boundingBox();
    const vp = page.viewportSize();
    expect(pb.x).toBeGreaterThanOrEqual(0);
    expect(pb.x + pb.width).toBeLessThanOrEqual(vp.width);
    expect(pb.y + pb.height).toBeLessThanOrEqual(vp.height);
    await page.locator('#set-nodeSize').fill('1.3');
    expect((await options(page)).nodeSize).toBe(1.3);
  });
});
