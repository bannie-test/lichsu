import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Bước 10 — trích dẫn nguồn và vị trí trong tấm ghi chú: số [n] nhảy tới nguồn, ↩ quay lại chỗ
// trích, chú thích nổi khi rê chuột, nguồn web mở thẻ mới, dòng "Kinh đô / Địa bàn", bảng số liệu.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
// graph.json chỉ có khung đồ thị; nội dung + nguồn của từng ghi chú nằm ở data/notes/<id>.json
for (const n of data.nodes) Object.assign(n, JSON.parse(readFileSync(`public/data/notes/${n.id}.json`, 'utf8')));
const byId = new Map(data.nodes.map((n) => [n.id, n]));

const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const sheet = (page) => page.locator('#note');

/** Phần tử có nằm trong vùng nhìn thấy của khung cuộn tấm ghi chú không. */
const inScrollView = (loc) =>
  loc.evaluate((el) => {
    const box = el.closest('.note__scroll').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
  });

test.describe('Nguồn tham khảo và vị trí trong ghi chú', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('Hùng Vương: dòng kinh đô, bảng 18 đời, mục nguồn đánh số khớp dữ liệu', async ({ page }) => {
    const n = byId.get('hung-vuong');
    await page.goto('/#/n/hung-vuong');
    await ready(page);
    const note = sheet(page);
    await expect(note.locator('#note-title')).toHaveText('Hùng Vương');
    // vị trí: nhãn riêng "Kinh đô" (thay cho mặc định "Quê quán" của vua chúa)
    const where = note.locator('.note__where');
    await expect(where).toContainText('Kinh đô');
    await expect(where).toContainText('Phong Châu');
    // bảng số liệu: vùng cuộn có nhãn, nhận focus bằng bàn phím, đủ 18 đời
    const table = note.locator('.prose__table');
    await expect(table).toHaveAttribute('role', 'region');
    await expect(table).toHaveAttribute('aria-label', 'Bảng số liệu');
    await expect(table.locator('tbody tr')).toHaveCount(18);
    await expect(table.locator('tbody tr').last()).toContainText('Hùng Duệ Vương');
    // mục nguồn: tiêu đề + số lượng, danh sách đánh số theo thứ tự trích dẫn
    const src = note.locator('.note__sources');
    await expect(src.locator('#note-sources-title')).toContainText('Nguồn tham khảo');
    await expect(src.locator('#note-sources-title .num')).toHaveText(String(n.sources.length));
    await expect(src.locator('ol.sources > li')).toHaveCount(n.sources.length);
    await expect(src.locator('ol.sources > li').first()).toContainText('Đại Việt sử ký toàn thư');
    // mọi số trích dẫn trong bài trỏ tới một mục có thật
    const nums = await note.locator('.note__body a.fn-ref').evaluateAll((as) => as.map((a) => Number(a.dataset.fn)));
    expect(Math.min(...nums)).toBe(1);
    expect(Math.max(...nums)).toBe(n.sources.length);
  });

  test('bấm số trích dẫn → nhảy tới nguồn; bấm ↩ → về chỗ trích; địa chỉ không đổi', async ({ page }) => {
    // số của nguồn Maspero (1918) — tính từ dữ liệu, không ghi cứng
    const k = byId.get('hung-vuong').sources.findIndex((s) => s.includes('Maspero')) + 1;
    expect(k).toBeGreaterThan(1);
    await page.goto('/#/n/hung-vuong');
    await ready(page);
    const note = sheet(page);
    const ref = note.locator(`.note__body a.fn-ref[data-fn="${k}"]`).first();
    // chú thích nổi: rê chuột thấy ngay nguồn, không cần nhảy
    await expect(ref).toHaveAttribute('title', new RegExp(`^\\[${k}\\] Henri Maspero`));
    await ref.click();
    const item = note.locator(`#fn-hung-vuong-${k}`);
    await expect(item).toBeFocused();
    await expect(item).toHaveClass(/is-target/);
    await expect.poll(() => inScrollView(item)).toBe(true);
    await expect(page).toHaveURL(/#\/n\/hung-vuong$/);

    await item.locator('a.fn-back').click();
    await expect(ref).toBeFocused();
    await expect(ref).toHaveClass(/is-target/);
    await expect.poll(() => inScrollView(ref)).toBe(true);
    await expect(page).toHaveURL(/#\/n\/hung-vuong$/);
    // thanh địa chỉ, ghi chú đang mở, node được chọn đều giữ nguyên
    expect(await page.evaluate(() => window.__lichsu.graph.selected)).toBe('hung-vuong');
  });

  test('bàn phím: Tab tới số trích dẫn rồi Enter cũng nhảy tới nguồn', async ({ page }) => {
    await page.goto('/#/n/hung-vuong');
    await ready(page);
    const ref = sheet(page).locator('.note__body a.fn-ref').first();
    await ref.focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page).locator('#fn-hung-vuong-1')).toBeFocused();
  });

  test('nguồn web mở thẻ mới, an toàn; liên kết tới sách trong vault điều hướng tại chỗ', async ({ page }) => {
    await page.goto('/#/n/chong-chien-luoc-chien-tranh-cuc-bo-1965-1968');
    await ready(page);
    const note = sheet(page);
    await expect(note.locator('.note__where')).toContainText('Địa bàn');
    const ext = note.locator('ol.sources a.ext');
    expect(await ext.count()).toBeGreaterThan(5);
    for (const a of await ext.all()) {
      await expect(a).toHaveAttribute('target', '_blank');
      await expect(a).toHaveAttribute('rel', /noopener/);
      await expect(a).toHaveAttribute('href', /^https:\/\//);
    }
    // bảng các cuộc phản công: có nhãn, có liên kết tới trận Vạn Tường
    await expect(note.locator('.prose__table tbody tr')).toHaveCount(4);
    await note.locator('.prose__table a.wikilink[data-id="tran-van-tuong"]').click();
    await expect(page).toHaveURL(/#\/n\/tran-van-tuong$/);
    await expect(note.locator('#note-title')).toHaveText('Trận Vạn Tường');

    // từ ghi chú Hùng Vương: tên sách trong mục nguồn dẫn tới ghi chú về bộ sử đó
    await page.goto('/#/n/hung-vuong');
    await ready(page);
    await note.locator('#fn-hung-vuong-1 a.wikilink').click();
    await expect(page).toHaveURL(/#\/n\/dai-viet-su-ky-toan-thu$/);
  });

  test('ghi chú chưa có nguồn / vị trí thì không hiện mục trống', async ({ page }) => {
    // Các ghi chú lần lượt được bổ sung nguồn, nên bài này tự dựng một ghi chú "trơn" từ dữ liệu
    // thật: lấy Trần Nhân Tông, bỏ danh sách nguồn, dòng vị trí, toạ độ và các số trích dẫn.
    const id = 'tran-nhan-tong';
    expect(byId.get(id)).toBeTruthy();
    await page.route('**/data/graph.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      const n = json.nodes.find((x) => x.id === id);
      delete n.where;
      delete n.loc;
      n.nsrc = 0;
      await route.fulfill({ response: res, json });
    });
    await page.route(`**/data/notes/${id}.json`, async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      json.sources = [];
      json.html = json.html.replace(/<sup class="fn">.*?<\/sup>/g, '');
      await route.fulfill({ response: res, json });
    });
    await page.goto(`/#/n/${id}`);
    await ready(page);
    const note = sheet(page);
    await expect(note.locator('#note-title')).toHaveText('Trần Nhân Tông');
    await expect(note.locator('.note__body')).not.toBeEmpty();
    await expect(note.locator('.note__body sup.fn')).toHaveCount(0);
    await expect(note.locator('.note__sources')).toHaveCount(0);
    await expect(note.locator('.note__where')).toHaveCount(0);
  });
});

test.describe('Nguồn tham khảo trên điện thoại @mobile', () => {
  test('số trích dẫn nhảy tới nguồn trong tấm ghi chú kéo từ đáy @mobile', async ({ page }) => {
    await page.goto('/#/n/hung-vuong');
    await ready(page);
    const note = sheet(page);
    await expect(note.locator('#note-title')).toHaveText('Hùng Vương');
    const ref = note.locator('.note__body a.fn-ref[data-fn="3"]').first();
    await ref.scrollIntoViewIfNeeded();
    await ref.tap();
    const item = note.locator('#fn-hung-vuong-3');
    await expect(item).toHaveClass(/is-target/);
    await expect.poll(() => inScrollView(item)).toBe(true);
    // bảng 18 đời vừa khung hẹp: cuộn ngang trong vùng của nó, không làm tràn trang
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
