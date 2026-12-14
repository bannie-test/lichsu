import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Bước 5 — tấm ghi chú + định tuyến #/n/<slug>: mở bằng địa chỉ, bằng đồ thị, bằng mục lục,
// bằng liên kết trong ghi chú; Back/Forward; đóng bằng nút hoặc Esc; slug lạ; điện thoại.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
// graph.json chỉ có khung đồ thị; nội dung + nguồn của từng ghi chú nằm ở data/notes/<id>.json
for (const n of data.nodes) Object.assign(n, JSON.parse(readFileSync(`public/data/notes/${n.id}.json`, 'utf8')));
const byId = new Map(data.nodes.map((n) => [n.id, n]));

const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const settled = (page) => page.waitForFunction(() => window.__lichsu.graph.isSettled(), null, { timeout: 30_000 });
const sheet = (page) => page.locator('#note');

async function nodeOnPage(page, id) {
  const box = await page.locator('#graph').boundingBox();
  const p = await page.evaluate((id) => window.__lichsu.graph.nodeScreenPos(id), id);
  return { x: box.x + p.x, y: box.y + p.y, r: p.r };
}

test.describe('Tấm ghi chú và định tuyến', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('mở thẳng bằng địa chỉ #/n/<slug>', async ({ page }) => {
    await page.goto('/#/n/tran-nhan-tong');
    await ready(page);
    const note = sheet(page);
    await expect(note).toBeVisible();
    await expect(note.locator('#note-title')).toHaveText('Trần Nhân Tông');
    await expect(note).toHaveAttribute('aria-labelledby', 'note-title');
    // vị trí: tổng quan › thời kỳ › triều đại
    await expect(note.locator('.note__crumbs li')).toHaveText(['Lịch sử Việt Nam', 'Thời Lý – Trần – Hồ', 'Nhà Trần']);
    await expect(note.locator('.note__meta')).toContainText('1278 – 1293');
    await expect(note.locator('.note__aka')).toContainText('Trần Khâm');
    // thân ghi chú dựng đủ mọi mục danh sách có trong dữ liệu (đếm theo dữ liệu, không theo một con số
    // cố định, vì nội dung ghi chú còn được bổ sung dần)
    const lis = (byId.get('tran-nhan-tong').html.match(/<li[\s>]/g) || []).length;
    expect(lis).toBeGreaterThan(0);
    await expect(note.locator('.note__body li')).toHaveCount(lis);
    // kế tục: vua trước / vua sau
    await expect(note.locator('.note__step--prev .note__step-title')).toHaveText('Trần Thánh Tông');
    await expect(note.locator('.note__step--next .note__step-title')).toHaveText('Trần Anh Tông');
    await expect(note.locator('.note__file')).toHaveText('vault/Vua chúa/Trần Nhân Tông.md');
    // mục lục và đồ thị cùng chọn node này; tiêu đề trang đổi theo
    await expect(page.locator('[role="treeitem"][data-id="tran-nhan-tong"]')).toHaveAttribute('aria-selected', 'true');
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBe('tran-nhan-tong');
    await expect(page).toHaveTitle(/^Trần Nhân Tông — /);
    await expect(page.locator('#status')).toHaveText('Đang mở ghi chú: Trần Nhân Tông');
  });

  test('bấm node trên đồ thị → địa chỉ đổi, ghi chú mở; node nằm trong phần còn thấy', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await settled(page);
    await expect(sheet(page)).toBeHidden();
    // node ở mép phải đồ thị — đúng chỗ tấm ghi chú sẽ trượt vào
    const id = 'thoi-ngo-dinh-tien-le';
    const p = await nodeOnPage(page, id);
    await page.mouse.click(p.x, p.y);
    await expect(page).toHaveURL(new RegExp(`#/n/${id}$`));
    await expect(sheet(page).locator('#note-title')).toHaveText('Thời Ngô – Đinh – Tiền Lê');
    await settled(page);
    const sb = await sheet(page).boundingBox();
    // camera dịch để node không bị che
    const q = await nodeOnPage(page, id);
    expect(q.x + q.r).toBeLessThan(sb.x);
    // thanh công cụ lùi sang trái, không bị tấm ghi chú che
    const tb = await page.locator('.plate__toolbar').boundingBox();
    expect(tb.x + tb.width).toBeLessThan(sb.x);
  });

  test('liên kết trong ghi chú, Back / Forward của trình duyệt', async ({ page }) => {
    await page.goto('/#/n/nha-tran');
    await ready(page);
    const note = sheet(page);
    await expect(note.locator('#note-title')).toHaveText('Nhà Trần');
    // danh sách các vua (con) theo thời gian — là danh sách đầu tiên; một vua còn có thể hiện lại
    // ở mục "Được nhắc đến trong" nếu ghi chú của vua đó dẫn liên kết về Nhà Trần
    const kingList = note.locator('.note__list').first();
    await expect(kingList.locator('.note__item-title').first()).toHaveText('Trần Thái Tông');
    await kingList.locator('.note__item[data-id="tran-nhan-tong"]').click();
    await expect(page).toHaveURL(/#\/n\/tran-nhan-tong$/);
    await expect(note.locator('#note-title')).toHaveText('Trần Nhân Tông');
    await expect(note.locator('#note-title')).toBeFocused(); // đi từ liên kết trong ghi chú → focus về đầu ghi chú
    // thẻ "Sau →"
    await note.locator('.note__step--next').click();
    await expect(note.locator('#note-title')).toHaveText('Trần Anh Tông');
    // breadcrumb
    await note.locator('.note__crumbs a', { hasText: 'Thời Lý – Trần – Hồ' }).click();
    await expect(note.locator('#note-title')).toHaveText('Thời Lý – Trần – Hồ');
    await page.goBack();
    await expect(note.locator('#note-title')).toHaveText('Trần Anh Tông');
    await page.goBack();
    await expect(note.locator('#note-title')).toHaveText('Trần Nhân Tông');
    await page.goForward();
    await expect(note.locator('#note-title')).toHaveText('Trần Anh Tông');
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBe('tran-anh-tong');
  });

  test('wikilink trong nội dung dẫn tới ghi chú khác', async ({ page }) => {
    const withLink = data.nodes.find((n) => n.refs?.length && n.html.includes('class="wikilink"'));
    const target = byId.get(withLink.refs[0]);
    await page.goto(`/#/n/${withLink.id}`);
    await ready(page);
    await sheet(page).locator(`.note__body a.wikilink[data-id="${target.id}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`#/n/${target.id}$`));
    await expect(sheet(page).locator('#note-title')).toHaveText(target.title);
    // và ghi chú đích liệt kê ghi chú nguồn trong "Được nhắc đến trong"
    await expect(sheet(page).locator(`.note__section--back .note__item[data-id="${withLink.id}"]`)).toBeVisible();
  });

  test('đóng bằng nút ✕ và bằng phím Esc', async ({ page }) => {
    await page.goto('/#/n/nha-ly');
    await ready(page);
    const note = sheet(page);
    await expect(note).toBeVisible();
    await note.locator('.note__close').click();
    await expect(note).toBeHidden();
    await expect(page).toHaveURL(/#\/$/);
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBeNull();
    await expect(page.locator('[role="treeitem"][aria-selected="true"]')).toHaveCount(0);
    await expect(page).toHaveTitle(/^Sơ đồ Lịch sử Việt Nam/);
    // mở lại rồi đóng bằng Esc (focus đang ở trong ghi chú)
    await page.goBack();
    await expect(note).toBeVisible();
    await note.locator('#note-title').focus();
    await page.keyboard.press('Escape');
    await expect(note).toBeHidden();
  });

  test('slug không tồn tại → báo không tìm thấy', async ({ page }) => {
    await page.goto('/#/n/khong-co-ghi-chu-nay');
    await ready(page);
    await expect(sheet(page).locator('#note-title')).toHaveText('Không tìm thấy ghi chú');
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBeNull();
  });

  test('đồ thị cục bộ: node đang mở ở giữa, láng giềng bấm được', async ({ page }) => {
    await page.goto('/#/n/thoi-tay-son');
    await ready(page);
    const local = sheet(page).locator('svg.note__local');
    await expect(local).toBeVisible();
    const n = byId.get('thoi-tay-son');
    const kids = data.nodes.filter((m) => m.parent === n.id).length;
    // cha + kế trước + kế sau + các con (tối đa 14)
    const expected = Math.min(14, kids + (n.parent ? 1 : 0) + (n.prev ? 1 : 0) + (n.next ? 1 : 0));
    expect(await local.locator('a.local__node').count()).toBeGreaterThanOrEqual(expected);
    await local.locator(`a.local__node[data-id="${n.parent}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#/n/${n.parent}$`));
  });
});

test.describe('Nội dung ghi chú tải riêng từng trang', () => {
  test('đồ thị tải nhẹ (không kèm nội dung); mở ghi chú mới tải trang đó; trang đã tải mở lại ngay', async ({ page }) => {
    const graphRaw = readFileSync('public/data/graph.json', 'utf8');
    expect(graphRaw.length).toBeLessThan(1_000_000);
    expect(graphRaw).not.toContain('"html"');
    const asked = [];
    page.on('request', (r) => {
      const m = r.url().match(/\/data\/notes\/([^/]+)\.json$/);
      if (m) asked.push(decodeURIComponent(m[1]));
    });
    await page.goto('/#/n/tran-hung-dao');
    await ready(page);
    await expect(sheet(page).locator('.note__body h2, .note__body p').first()).toBeVisible();
    await expect(sheet(page).locator('.note__body')).not.toHaveAttribute('aria-busy', 'true');
    expect(asked).toContain('tran-hung-dao');
    // chỉ trang đang mở và vài trang kề (trước / sau / cha / con) — không tải cả kho
    expect(asked.length).toBeLessThan(15);
    // ghi chú đã tải trước thì mở lại là có ngay, không chờ mạng
    await page.evaluate(() => window.__lichsu.router.go('nha-tran'));
    await expect(sheet(page).locator('#note-title')).toHaveText('Nhà Trần');
    await page.evaluate(() => window.__lichsu.router.go('tran-hung-dao'));
    await expect(sheet(page).locator('.note__body .note__loading')).toHaveCount(0);
    await expect(sheet(page).locator('.note__body')).not.toBeEmpty();
  });

  test('mạng lỗi khi tải nội dung → báo lỗi và nút "Thử lại" tải lại được', async ({ page }) => {
    let fail = true;
    await page.route('**/data/notes/ly-thuong-kiet.json', (route) => (fail ? route.abort() : route.continue()));
    await page.goto('/#/n/ly-thuong-kiet');
    await ready(page);
    const note = sheet(page);
    await expect(note.locator('#note-title')).toHaveText('Lý Thường Kiệt');
    const alert = note.locator('.note__loading.is-error');
    await expect(alert).toBeVisible();
    fail = false;
    await alert.getByRole('button', { name: 'Thử lại' }).click();
    await expect(alert).toHaveCount(0);
    await expect(note.locator('.note__body sup.fn').first()).toBeVisible();
  });
});

test.describe('Tấm ghi chú trên điện thoại @mobile', () => {
  test('kéo lên từ đáy, node được chọn nằm trên phần còn thấy @mobile', async ({ page }) => {
    await page.goto('/#/n/nha-tran');
    await ready(page);
    await settled(page);
    const note = sheet(page);
    await expect(note.locator('#note-title')).toHaveText('Nhà Trần');
    const sb = await note.boundingBox();
    const vp = page.viewportSize();
    expect(sb.x).toBeGreaterThanOrEqual(0);
    expect(sb.x + sb.width).toBeLessThanOrEqual(vp.width);
    expect(sb.y + sb.height).toBeLessThanOrEqual(vp.height);
    const p = await nodeOnPage(page, 'nha-tran');
    expect(p.y).toBeLessThan(sb.y);
    expect(p.y).toBeGreaterThan(60);
    await note.locator('.note__close').click();
    await expect(note).toBeHidden();
  });
});
