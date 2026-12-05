/**
 * Chờ sự kiện `lichsu:select` kế tiếp. Đăng ký lắng nghe XONG rồi mới trả về, để thao tác
 * chuột/bàn phím sau đó không thể chạy trước bộ lắng nghe (tránh test chập chờn khi máy bận).
 *   const selected = await nextSelect(page);
 *   await page.click(...);
 *   expect(await selected()).toEqual({ id, source });
 */
export async function nextSelect(page) {
  await page.evaluate(() => {
    window.__nextSelect = new Promise((resolve) =>
      document.addEventListener('lichsu:select', (e) => resolve(e.detail), { once: true }),
    );
  });
  return () => page.evaluate(() => window.__nextSelect);
}
