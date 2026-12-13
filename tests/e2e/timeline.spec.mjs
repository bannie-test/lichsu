import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { nextSelect } from './helpers/events.mjs';

// Bước 7 — bố cục "Dòng thời gian" (node xếp theo năm, mỗi loại một làn) và thanh "Đến năm"
// (kéo, phím, nút phát): những gì chưa diễn ra chỉ còn nét in chìm.
const data = JSON.parse(readFileSync('public/data/graph.json', 'utf8'));
const yearOf = (n) => n.start ?? n.year ?? null;
const YEARS = [...new Set(data.nodes.map(yearOf).filter((y) => y != null && y <= 1975))].sort((a, b) => a - b);
const futureAt = (y) => data.nodes.filter((n) => yearOf(n) != null && yearOf(n) > y).map((n) => n.id).sort();

const ready = (page) => page.waitForFunction(() => window.__lichsu?.ready === true);
const settled = (page) => page.waitForFunction(() => window.__lichsu.graph.isSettled(), null, { timeout: 30_000 });
const year = (page) => page.evaluate(() => window.__lichsu.timeline.year);
const futureIds = (page) => page.evaluate(() => window.__lichsu.graph.nodes.filter((n) => n.future).map((n) => n.id).sort());
const nodeState = (page, ids) =>
  page.evaluate(
    (ids) =>
      Object.fromEntries(
        ids.map((id) => {
          const n = window.__lichsu.graph.nodes.find((x) => x.id === id);
          return [id, { x: n.x, y: n.y, span: n.span, hidden: !!n.hidden, future: !!n.future }];
        }),
      ),
    ids,
  );
async function useTimeLayout(page) {
  await page.locator('#btn-layout-time').click();
  await settled(page);
}

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test.describe('Bố cục dòng thời gian', () => {
  test('nút "Dòng thời gian": node xếp theo năm, mỗi loại một làn; được nhớ khi tải lại; đổi về mạng lưới', async ({ page }) => {
    // ba lần chờ đồ thị đứng yên và một lần tải lại: khi chạy song song với các bài khác cần nhiều thời gian hơn
    test.setTimeout(90_000);
    await page.goto('/');
    await ready(page);
    await settled(page);
    const web = page.locator('#btn-layout-web');
    const time = page.locator('#btn-layout-time');
    await expect(web).toHaveAttribute('aria-pressed', 'true');
    await expect(time).toHaveAttribute('aria-pressed', 'false');

    await time.click();
    await expect(time).toHaveAttribute('aria-pressed', 'true');
    await expect(web).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#atlas')).toHaveClass(/is-timeline/);
    await expect(page.locator('#plate-sub')).toHaveText(/Trục ngang là năm/);
    await expect(page.locator('#status')).toHaveText(/dòng thời gian/i);
    await settled(page);

    const ids = ['nha-ly', 'nha-tran', 'nha-ho', 'nha-le-so', 'tran-thai-tong', 'tran-nhan-tong', 'thoi-ly-tran-ho', 'lich-su-viet-nam'];
    const s = await nodeState(page, ids);
    const start = (id) => s[id].x - s[id].span / 2;
    // trước – sau theo năm
    expect(start('nha-ly')).toBeLessThan(start('nha-tran'));
    expect(start('nha-tran')).toBeLessThan(start('nha-ho'));
    expect(start('nha-ho')).toBeLessThan(start('nha-le-so'));
    expect(start('tran-thai-tong')).toBeLessThan(start('tran-nhan-tong'));
    // triều đại, thời kỳ là dải giấy kéo dài theo năm tồn tại
    expect(s['nha-tran'].span).toBeGreaterThan(s['nha-ho'].span);
    expect(s['thoi-ly-tran-ho'].span).toBeGreaterThan(s['nha-tran'].span);
    // làn: thời kỳ ở trên triều đại, triều đại ở trên vua chúa
    expect(s['thoi-ly-tran-ho'].y).toBeLessThan(s['nha-tran'].y);
    expect(s['nha-tran'].y).toBeLessThan(s['tran-nhan-tong'].y);
    // ghi chú tổng quan không có năm: không có chỗ trên trục
    expect(s['lich-su-viet-nam'].hidden).toBe(true);

    await page.reload();
    await ready(page);
    await expect(time).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.__lichsu.graph.layout)).toBe('time');

    await web.click();
    await expect(web).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#atlas')).not.toHaveClass(/is-timeline/);
    await expect(page.locator('#status')).toHaveText(/mạng lưới/i);
    await settled(page);
    expect(await nodeState(page, ['lich-su-viet-nam'])).toEqual({ 'lich-su-viet-nam': { x: 0, y: 0, span: 0, hidden: false, future: false } });
  });

  test('bấm một mảnh giấy trên dòng thời gian mở ghi chú', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await useTimeLayout(page);
    const box = await page.locator('#graph').boundingBox();
    const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('nha-tran'));
    const selected = await nextSelect(page);
    await page.mouse.click(box.x + p.x, box.y + p.y);
    expect(await selected()).toEqual({ id: 'nha-tran', source: 'graph' });
    await expect(page.locator('#note-title')).toHaveText('Nhà Trần');
  });

  test('đang đọc một ghi chú rồi đổi bố cục: camera bay theo node đang chọn', async ({ page }) => {
    await page.goto('/#/n/tran-nhan-tong');
    await ready(page);
    await expect(page.locator('#note-title')).toHaveText('Trần Nhân Tông');
    await settled(page);
    await useTimeLayout(page);
    const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('tran-nhan-tong'));
    const area = await page.evaluate(() => window.__lichsu.graph.visibleArea);
    expect(p.x).toBeGreaterThan(area.x0);
    expect(p.x).toBeLessThan(area.x1);
    expect(p.y).toBeGreaterThan(area.y0);
    expect(p.y).toBeLessThan(area.y1);
  });
});

test.describe('Thanh "Đến năm"', () => {
  test('phím: ← → năm của trang sử trước / sau, Page Up / Down thời kỳ, Home / End; ô năm và thông báo', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const range = page.locator('#year-range');
    await expect(range).toHaveAttribute('aria-label', 'Đến năm');
    await expect(range).toHaveAttribute('aria-valuetext', 'Năm 1975, toàn bộ lịch sử');
    await expect(page.locator('#year-value')).toHaveText('1975');
    await expect(page.locator('#timeline-track')).not.toHaveClass(/is-capped/);
    const trackWidth = () => page.locator('#timeline-track').evaluate((el) => el.getBoundingClientRect().width);
    const width = await trackWidth();

    await range.focus();
    await page.keyboard.press('Home');
    expect(await year(page)).toBe(YEARS[0]);
    await expect(page.locator('#year-value')).toHaveText('400.000 TCN');
    // năm dài không làm dải thời gian co lại (ô năm có bề rộng cố định)
    expect(await trackWidth()).toBe(width);
    await expect(range).toHaveAttribute('aria-valuetext', 'Năm 400.000 TCN');
    await expect(page.locator('#timeline-track')).toHaveClass(/is-capped/);
    await page.keyboard.press('ArrowRight');
    expect(await year(page)).toBe(YEARS[1]);
    await page.keyboard.press('ArrowLeft');
    expect(await year(page)).toBe(YEARS[0]);
    // Page Up: sang đầu thời kỳ kế tiếp (Văn Lang – Âu Lạc, khoảng 700 TCN)
    await page.keyboard.press('PageUp');
    expect(await year(page)).toBe(-700);
    await page.keyboard.press('PageUp');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('PageUp');
    expect(await year(page)).toBe(1009);
    await expect(page.locator('.tl__band.is-current')).toHaveAttribute('data-band', 'thoi-ly-tran-ho');
    await page.keyboard.press('PageDown');
    expect(await year(page)).toBe(939);
    // thông báo cho trình đọc màn hình khi ngừng bấm
    await expect(page.locator('#status')).toHaveText(new RegExp(`^Đến năm 939: \\d+ trang sử đã diễn ra$`));
    await page.keyboard.press('End');
    expect(await year(page)).toBe(1975);
    await expect(page.locator('#timeline-track')).not.toHaveClass(/is-capped/);
    await expect(page.locator('#status')).toHaveText(/^Đến năm 1975: toàn bộ \d+ trang sử$/);
  });

  test('kéo về một năm: đúng những trang sử bắt đầu sau năm đó thành nét in chìm (cả ở bố cục mạng lưới)', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const range = page.locator('#year-range');
    const value = await page.evaluate(() => Math.round(window.__lichsu.graph.timeScale.pos(1288) * 1000));
    await range.fill(String(value));
    const y = await year(page);
    expect(Math.abs(y - 1288)).toBeLessThanOrEqual(3);
    await expect(page.locator('#year-value')).toHaveText(String(y));
    expect(await futureIds(page)).toEqual(futureAt(y));
    expect(await page.evaluate(() => window.__lichsu.graph.yearCap)).toBe(y);
    // đếm trong thông báo khớp với số trang sử đã diễn ra
    const shown = data.nodes.length - futureAt(y).length;
    await expect(page.locator('#status')).toHaveText(`Đến năm ${y}: ${shown} trang sử đã diễn ra`);
  });

  test('node chưa diễn ra không bấm được; mở bằng địa chỉ thì vẫn hiện rõ trong lúc đọc', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await useTimeLayout(page);
    await page.evaluate(() => window.__lichsu.timeline.setYear(1288));
    await settled(page);
    expect((await nodeState(page, ['nha-le-so']))['nha-le-so'].future).toBe(true);
    const box = await page.locator('#graph').boundingBox();
    const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('nha-le-so'));
    await page.mouse.click(box.x + p.x, box.y + p.y);
    await page.waitForTimeout(400);
    await expect(page).not.toHaveURL(/#\/n\//);
    await expect(page.locator('#note')).toBeHidden();

    // tìm kiếm / địa chỉ vẫn mở được — node đang đọc không bị in chìm
    await page.evaluate(() => (location.hash = '#/n/nha-le-so'));
    await expect(page.locator('#note-title')).toHaveText('Nhà Lê sơ');
    expect((await nodeState(page, ['nha-le-so']))['nha-le-so'].future).toBe(false);
    await page.keyboard.press('Escape');
    await expect(page.locator('#note')).toBeHidden();
    expect((await nodeState(page, ['nha-le-so']))['nha-le-so'].future).toBe(true);
  });

  test('nút phát: lịch sử mở ra dần từ thời tiền sử; bấm lần nữa để dừng', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const play = page.locator('#btn-play');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await expect(play).toHaveAttribute('aria-label', 'Phát lịch sử theo năm');
    await play.click();
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await expect(play).toHaveAttribute('aria-label', 'Tạm dừng');
    await expect(play.locator('use')).toHaveAttribute('href', '#i-pause');
    const y1 = await year(page);
    expect(y1).toBeLessThan(0);
    await expect.poll(() => year(page), { timeout: 5000 }).toBeGreaterThan(y1);
    expect(await page.evaluate(() => window.__lichsu.graph.nodes.some((n) => n.future))).toBe(true);
    await play.click();
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await expect(play.locator('use')).toHaveAttribute('href', '#i-play');
    const stopped = await year(page);
    await page.waitForTimeout(500);
    expect(await year(page)).toBe(stopped);
    // kéo thanh trong lúc phát thì dừng phát
    await play.click();
    await page.locator('#year-range').focus();
    await page.keyboard.press('End');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    expect(await year(page)).toBe(1975);
  });

  test('giảm chuyển động: nút phát nhảy lần lượt từng thời kỳ, không hoạt ảnh', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await ready(page);
    await page.locator('#btn-play').click();
    expect(await year(page)).toBe(YEARS[0]);
    await expect.poll(() => year(page), { timeout: 4000 }).toBe(-700);
    await expect.poll(() => year(page), { timeout: 4000 }).toBe(-179);
    await page.locator('#btn-play').click();
    await expect(page.locator('#btn-play')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('Dòng thời gian trên điện thoại', () => {
  test('@mobile vừa theo chiều cao khung; vạch "Đến năm" luôn nằm trong tầm nhìn', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await useTimeLayout(page);
    // các làn trải gần hết chiều cao tờ bản đồ (không bị thu thành một dải mảnh)
    const fill = await page.evaluate(() => {
      const g = window.__lichsu.graph;
      const ys = g.nodes.filter((n) => !n.hidden).map((n) => g.nodeScreenPos(n.id).y);
      const area = g.visibleArea;
      return (Math.max(...ys) - Math.min(...ys)) / (area.y1 - area.y0);
    });
    expect(fill).toBeGreaterThan(0.6);

    const range = page.locator('#year-range');
    await range.focus();
    for (const key of ['Home', 'PageUp', 'PageUp', 'PageUp', 'PageUp']) {
      await page.keyboard.press(key);
      await settled(page);
      const y = await year(page);
      const x = await page.evaluate((y) => window.__lichsu.graph.yearScreenX(y), y);
      const area = await page.evaluate(() => window.__lichsu.graph.visibleArea);
      expect(x, `năm ${y}`).toBeGreaterThanOrEqual(area.x0 - 1);
      expect(x, `năm ${y}`).toBeLessThanOrEqual(area.x1 + 1);
    }
    // bong bóng năm cạnh núm kéo (ô năm lớn chỉ có trên máy tính)
    await expect(page.locator('.tl__now')).toBeVisible();
    await expect(page.locator('.tl__now')).toHaveText('1009');
    await expect(page.locator('#year-value')).toBeHidden();
  });
});
