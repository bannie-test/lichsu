import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { nextSelect } from './helpers/events.mjs';

// Bước 11 — hộp bản đồ theo thời kỳ: mở từ thanh công cụ (thời kỳ của ghi chú đang xem) hoặc từ
// nút "Xem trên bản đồ" trong ghi chú; danh sách bên cạnh ↔ dấu trên bản đồ ↔ chú thích nổi; đổi
// thời kỳ; phóng / kéo / bàn phím; Esc; điện thoại toàn màn hình với hai thẻ Bản đồ / Danh sách.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
const byId = new Map(data.nodes.map((n) => [n.id, n]));
const kids = new Map();
for (const n of data.nodes) if (n.parent) kids.set(n.parent, [...(kids.get(n.parent) || []), n]);
/** Các ghi chú có toạ độ trong cây con của thời kỳ (kể cả chính nó). */
const locatedIn = (id) => {
  const out = [];
  const walk = (n) => {
    if (n.loc && n.type !== 'overview') out.push(n);
    for (const c of kids.get(n.id) || []) walk(c);
  };
  walk(byId.get(id));
  return out;
};

const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const dlg = (page) => page.locator('#map-dialog');
/** Hệ số phóng hiện tại của lớp nền (đọc từ transform của nhóm map__world). */
const zoomK = (page) =>
  page.locator('.map__world').evaluate((g) => Number(/scale\(([\d.e-]+)\)/.exec(g.getAttribute('transform'))?.[1] ?? NaN));

async function openFromToolbar(page) {
  await page.locator('#btn-map').click();
  await expect(dlg(page)).toHaveAttribute('open', '');
  await expect(dlg(page).locator('.mapdlg__loading')).toBeHidden();
  await expect(dlg(page).locator('.map__marks .mk').first()).toBeVisible();
}

test.describe('Bản đồ theo thời kỳ', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('mở từ thanh công cụ: đúng thời kỳ của ghi chú đang xem, đủ địa điểm, có nền và hai quần đảo', async ({ page }) => {
    await page.goto('/#/n/tran-hung-dao');
    await ready(page);
    await openFromToolbar(page);
    const d = dlg(page);
    await expect(d.locator('#map-period')).toHaveValue('thoi-ly-tran-ho');
    await expect(d.locator('#map-title')).toContainText('Thời Lý – Trần – Hồ');
    // nền: đất liền, sông, biên giới đã vẽ
    for (const sel of ['.map__land', '.map__rivers', '.map__borders']) {
      expect((await d.locator(sel).getAttribute('d'))?.length).toBeGreaterThan(1000);
    }
    // danh sách "Trên bản đồ" = mọi ghi chú có toạ độ trong cây con của thời kỳ
    const located = locatedIn('thoi-ly-tran-ho');
    const list = d.locator('.mapdlg__sec').first();
    await expect(list.locator('.mapdlg__sec-title .num')).toHaveText(String(located.length));
    await expect(list.locator('.maplist__row')).toHaveCount(located.length);
    await expect(list.locator('.maplist__item[data-pick="tran-hung-dao"]')).toBeVisible();
    // nhãn tên nước theo đúng thời kỳ
    await expect(d.locator('text.lbl--realm').filter({ hasText: 'Đại Việt' })).toHaveCount(1);
    // Hoàng Sa, Trường Sa: ô nhỏ ở góc (hai quần đảo nằm ngoài khung nhìn của thời kỳ này)
    const inset = d.locator('.mapdlg__inset');
    await expect(inset).toBeVisible();
    await expect(inset).toContainText('Hoàng Sa, Trường Sa');
    await expect(inset).toContainText('(Việt Nam)');
    await inset.click();
    await expect(inset).toBeHidden(); // đã phóng tới hai quần đảo → ô nhỏ tự ẩn
    await expect(d.locator('text.lbl--arch').filter({ hasText: 'Quần đảo Hoàng Sa' })).toContainText('(Việt Nam)');
    await expect(d.locator('text.lbl--arch').filter({ hasText: 'Quần đảo Trường Sa' })).toContainText('(Việt Nam)');
    // ghi chú bản đồ: chủ quyền, nguồn nền
    await d.locator('.mapdlg__notes > summary').click();
    await expect(d.locator('.mapdlg__notes')).toContainText('lãnh thổ thuộc chủ quyền của Việt Nam');
    await expect(d.locator('.mapdlg__notes')).toContainText('Natural Earth');
  });

  test('chọn trong danh sách → dấu được chọn + chú thích nổi; "Mở ghi chú" → đóng hộp, mở ghi chú', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await openFromToolbar(page);
    const d = dlg(page);
    await expect(d.locator('#map-period')).toHaveValue('lich-su-viet-nam');
    await d.locator('#map-period').selectOption('thoi-tay-son');
    await expect(d.locator('#map-period-title')).toHaveText('Thời Tây Sơn');
    const item = d.locator('.maplist__item[data-pick="tran-ngoc-hoi-dong-da"]');
    await item.click();
    await expect(item).toHaveAttribute('aria-current', 'true');
    const callout = d.locator('.mapdlg__callout');
    await expect(callout).toBeVisible();
    await expect(callout.locator('.callout__title')).toHaveText('Trận Ngọc Hồi – Đống Đa');
    await expect(callout.locator('.callout__where')).toContainText(byId.get('tran-ngoc-hoi-dong-da').where);
    await expect(d.locator('.mk.is-sel[data-id="tran-ngoc-hoi-dong-da"]')).toHaveCount(1);
    await expect(d.locator('#map-status')).toContainText('Trận Ngọc Hồi – Đống Đa');
    // dấu được chọn nằm trong khung bản đồ, không bị chú thích nổi che
    const stage = await d.locator('.mapdlg__stage').boundingBox();
    await expect(async () => {
      const mk = await d.locator('.mk.is-sel').boundingBox();
      const cb = await callout.boundingBox();
      expect(mk.x).toBeGreaterThan(stage.x);
      expect(mk.x + mk.width).toBeLessThan(stage.x + stage.width);
      expect(mk.x + mk.width <= cb.x || mk.x >= cb.x + cb.width || mk.y + mk.height <= cb.y || mk.y >= cb.y + cb.height).toBe(true);
    }).toPass();
    const selected = await nextSelect(page);
    await callout.locator('.callout__open').click();
    expect(await selected()).toEqual({ id: 'tran-ngoc-hoi-dong-da', source: 'map' });
    await expect(d).not.toHaveAttribute('open', '');
    await expect(page).toHaveURL(/#\/n\/tran-ngoc-hoi-dong-da$/);
    await expect(page.locator('#note-title')).toHaveText('Trận Ngọc Hồi – Đống Đa');
    await expect(page.locator('#note-title')).toBeFocused();
  });

  test('"Xem trên bản đồ" trong ghi chú chỉ ngay vị trí; Esc đóng chú thích rồi mới đóng hộp', async ({ page }) => {
    await page.goto('/#/n/hoi-an');
    await ready(page);
    const btn = page.locator('#note .note__map');
    await expect(btn).toHaveText('Xem trên bản đồ');
    await btn.click();
    const d = dlg(page);
    await expect(d).toHaveAttribute('open', '');
    await expect(d.locator('#map-period')).toHaveValue('dai-viet-the-ky-xvi-xviii');
    await expect(d.locator('.mapdlg__callout .callout__title')).toHaveText('Hội An');
    expect(await page.evaluate(() => window.__lichsu.map.selected)).toBe('hoi-an');
    // dấu Hội An ở gần giữa khung
    const stage = await d.locator('.mapdlg__stage').boundingBox();
    const mk = await d.locator('.mk.is-sel').boundingBox();
    expect(Math.abs(mk.x + mk.width / 2 - (stage.x + stage.width / 2))).toBeLessThan(40);
    expect(Math.abs(mk.y + mk.height / 2 - (stage.y + stage.height / 2))).toBeLessThan(40);
    // Esc lần 1: chỉ đóng chú thích nổi; lần 2: đóng hộp, focus về nút đã mở hộp
    await page.keyboard.press('Escape');
    await expect(d.locator('.mapdlg__callout')).toBeHidden();
    await expect(d).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(d).not.toHaveAttribute('open', '');
    await expect(btn).toBeFocused();
    // Esc của hộp bản đồ không đóng luôn tấm ghi chú phía sau
    await expect(page.locator('#note')).toHaveClass(/is-open/);
    await expect(page).toHaveURL(/#\/n\/hoi-an$/);
  });

  test('ghi chú không có toạ độ: nút "Bản đồ thời kỳ" mở bản đồ của thời kỳ chứa nó', async ({ page }) => {
    await page.goto('/#/n/tran-nhan-tong');
    await ready(page);
    const btn = page.locator('#note .note__map');
    await expect(btn).toHaveText('Bản đồ thời kỳ');
    await btn.click();
    const d = dlg(page);
    await expect(d.locator('#map-period')).toHaveValue('thoi-ly-tran-ho');
    await expect(d.locator('.mapdlg__callout')).toBeHidden();
    await d.locator('.mapdlg__close').click();
    await expect(d).not.toHaveAttribute('open', '');
    await expect(btn).toBeFocused();
  });

  test('đổi thời kỳ: tiêu đề, danh sách và các lớp vẽ thêm đổi theo', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await openFromToolbar(page);
    const d = dlg(page);
    const pick = d.locator('#map-period');
    // mọi thời kỳ đều có trong ô chọn
    await expect(pick.locator('option')).toHaveCount(1 + data.nodes.filter((n) => n.type === 'period').length);

    await pick.selectOption('khang-chien-chong-my-va-thong-nhat-dat-nuoc');
    await expect(d.locator('text.lbl--line').filter({ hasText: 'Vĩ tuyến 17 – sông Bến Hải' })).toContainText('giới tuyến quân sự tạm thời');
    await expect(d.locator('text.lbl--line').filter({ hasText: 'Đường Trường Sơn' })).toHaveCount(1);
    await expect(d.locator('path.ln--line')).toHaveCount(1);
    await expect(d.locator('path.ln--trail')).toHaveCount(1);
    await expect(d.locator('text.lbl--realm')).toHaveText(['Miền Bắchậu phương lớn', 'Miền Namtiền tuyến lớn']);

    await pick.selectOption('thoi-tay-son');
    await expect(d.locator('path.ln--route')).toHaveCount(1);
    await expect(d.locator('path.ln__head')).toHaveCount(1);
    await expect(d.locator('text.lbl--line')).toHaveCount(1);
    await expect(d.locator('text.lbl--line')).toContainText('Cuộc hành quân thần tốc của vua Quang Trung');

    await pick.selectOption('cac-quoc-gia-co-o-phuong-nam');
    await expect(d.locator('.ms__tag')).toHaveCount(10);
    await expect(d.locator('.ms__tag').filter({ hasText: '1698' })).toContainText('lập phủ Gia Định');
    await expect(d.locator('.mapdlg__sec').first().locator('.maplist__row')).toHaveCount(locatedIn('cac-quoc-gia-co-o-phuong-nam').length);
    // nguồn cho các lớp vẽ thêm
    await d.locator('.mapdlg__notes > summary').click();
    await expect(d.locator('.mapdlg__notes ol.sources > li').first()).toContainText('Đại Việt sử ký toàn thư');
  });

  test('phóng to / thu nhỏ / về khung, bàn phím; dấu ở xa thành mũi tên trên mép khung', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await openFromToolbar(page);
    const d = dlg(page);
    await expect(d.locator('.mapdlg__scale-text')).toHaveText(/^\d+ km$/);
    const k0 = await zoomK(page);
    await d.locator('[data-zoom="in"]').click();
    await expect.poll(() => zoomK(page)).toBeGreaterThan(k0 * 1.5);
    await d.locator('[data-zoom="fit"]').click();
    await expect.poll(() => zoomK(page)).toBeCloseTo(k0, 3);
    // bàn phím trên vùng bản đồ: + phóng, 0 về khung
    await d.locator('.mapdlg__stage').focus();
    await page.keyboard.press('+');
    await expect.poll(() => zoomK(page)).toBeGreaterThan(k0 * 1.4);
    await page.keyboard.press('0');
    await expect.poll(() => zoomK(page)).toBeCloseTo(k0, 3);
    // Pa-ri, Véc-xai, Giơ-ne-vơ: một mũi tên "châu Âu" trên mép khung; bấm → danh sách các ghi chú đó
    const europe = data.nodes.filter((n) => n.loc && n.loc[1] < 32 && n.loc[0] > 34);
    const chip = d.locator('.mk--edge').filter({ hasText: 'châu Âu' });
    await expect(chip).toHaveCount(1);
    await expect(chip).toContainText(`châu Âu · ${europe.length}`);
    await chip.click();
    const picks = d.locator('.mapdlg__callout .callout__pick');
    await expect(picks).toHaveCount(europe.length);
    const paris = byId.get('hiep-dinh-paris-1973').title;
    await picks.filter({ hasText: paris }).click();
    await expect(d.locator('.mapdlg__callout .callout__title')).toHaveText(paris);
  });

  test('hộp bản đồ đang mở: Ctrl K không mở tìm kiếm phía sau; bấm ra nền mờ thì đóng', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await openFromToolbar(page);
    await page.keyboard.press('Control+k');
    await expect(page.locator('#search-input')).not.toBeFocused();
    await expect(dlg(page)).toHaveAttribute('open', '');
    await page.mouse.click(8, 450); // nền mờ bên trái tấm bản đồ
    await expect(dlg(page)).not.toHaveAttribute('open', '');
    await expect(page.locator('#btn-map')).toBeFocused();
  });

  test('điện thoại: toàn màn hình, thẻ Bản đồ / Danh sách; chọn trong danh sách → về bản đồ @mobile', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await openFromToolbar(page);
    const d = dlg(page);
    const vp = page.viewportSize();
    const box = await d.boundingBox();
    expect(Math.round(box.width)).toBe(vp.width);
    expect(Math.round(box.height)).toBe(vp.height);
    await expect(d.locator('.mapdlg__side')).toBeHidden();
    const tabs = d.locator('.mapdlg__tabs');
    await expect(tabs.locator('[data-view="map"]')).toHaveAttribute('aria-pressed', 'true');
    await tabs.locator('[data-view="list"]').click();
    await expect(d.locator('.mapdlg__side')).toBeVisible();
    await expect(d.locator('.mapdlg__stage')).toBeHidden();
    await d.locator('#map-period').selectOption('thoi-ly-tran-ho');
    await expect(tabs.locator('[data-count]')).toHaveText(String(locatedIn('thoi-ly-tran-ho').length));
    await d.locator('.maplist__item[data-pick="nha-tran"]').click();
    await expect(d.locator('.mapdlg__stage')).toBeVisible();
    await expect(tabs.locator('[data-view="map"]')).toHaveAttribute('aria-pressed', 'true');
    const callout = d.locator('.mapdlg__callout');
    await expect(callout).toHaveClass(/is-docked/);
    await expect(callout.locator('.callout__title')).toHaveText('Nhà Trần');
    // chú thích neo ở đáy, nằm trọn trong màn hình
    const cb = await callout.boundingBox();
    expect(cb.y + cb.height).toBeLessThanOrEqual(vp.height);
    expect(cb.x).toBeGreaterThanOrEqual(0);
    expect(cb.x + cb.width).toBeLessThanOrEqual(vp.width);
  });
});
