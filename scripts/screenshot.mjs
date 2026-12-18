#!/usr/bin/env node
/**
 * Chụp ảnh màn hình cho tài liệu (docs/screenshots/).
 *   node scripts/screenshot.mjs <tên-ảnh> [--mobile] [--scale 2] [--keep]
 * Script tự bật máy chủ Vite, mở trang bằng Playwright, chạy kịch bản tương ứng
 * với tên ảnh (xem SHOTS bên dưới), rồi lưu JPEG. Lỗi console sẽ làm script thất bại.
 */
import { createServer } from 'vite';
import { chromium, devices } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const WITH_VALUE = new Set(['--scale', '--hash']);
const names = args.filter((a, i) => !a.startsWith('--') && !WITH_VALUE.has(args[i - 1]));
const flag = (f) => args.includes(f);
const opt = (f, d) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : d;
};

const settle = (page, ms = 600) => page.waitForTimeout(ms);
const waitReady = (page) => page.waitForFunction(() => window.__lichsu?.ready === true, null, { timeout: 20_000 });
const waitGraphStill = (page) =>
  page.waitForFunction(() => window.__lichsu?.graph?.isSettled?.() ?? true, null, { timeout: 30_000 });

// Kịch bản cho từng ảnh: nhận page đã tải xong.
const SHOTS = {
  'step-01-khung-giao-dien': async () => {},

  // Mục lục dựng từ vault: mở thời kỳ Lý – Trần – Hồ, chọn Nhà Trần để thấy các vua.
  'step-02-du-lieu-node': async (page) => {
    await page.locator('[data-id="thoi-ly-tran-ho"] > .tree__row .tree__chevron').click();
    await settle(page, 500);
    await page.locator('[data-id="nha-tran"] > .tree__row .tree__title').click();
    await settle(page, 700);
    await page.evaluate(() => {
      const row = document.querySelector('[data-id="thoi-ly-tran-ho"] > .tree__row');
      const box = document.getElementById('tree');
      box.scrollTop = row.offsetTop - box.offsetTop - 8;
    });
    await page.locator('[data-id="tran-nhan-tong"] > .tree__row').hover();
  },

  // Đồ thị lực kiểu Obsidian: toàn cảnh sau khi mô phỏng đã ổn định.
  'step-03-do-thi-luc': async () => {},

  // Chọn Nhà Trần trong mục lục → camera bay tới; rê chuột lên Trần Nhân Tông → thẻ xem trước.
  'step-03-do-thi-hover': async (page) => {
    await page.locator('[data-id="thoi-ly-tran-ho"] > .tree__row .tree__chevron').click();
    await settle(page, 450);
    await page.locator('[data-id="nha-tran"] > .tree__row .tree__title').click();
    await waitGraphStill(page);
    const box = await page.locator('#graph').boundingBox();
    const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('tran-nhan-tong'));
    await page.mouse.move(box.x + p.x, box.y + p.y, { steps: 4 });
    await settle(page, 700);
  },

  // Điện thoại: đồ thị lấp đầy tờ bản đồ dọc, mục lục thu vào ngăn kéo.
  'step-03-do-thi-mobile': async () => {},

  // Giấy thủ công: toàn cảnh mặt trống đồng với các mảnh giấy cắt.
  'step-04-giay-thu-cong': async () => {},

  // Cận cảnh: chọn Nhà Trần (vòng mực son), rê chuột "nhấc" Trần Nhân Tông lên.
  'step-04-giay-can-canh': async (page) => {
    await page.evaluate(() => {
      const g = window.__lichsu.graph;
      g.select('nha-tran');
      g.focusOn('nha-tran', { k: 2.4 });
    });
    await waitGraphStill(page);
    const box = await page.locator('#graph').boundingBox();
    const p = await page.evaluate(() => window.__lichsu.graph.nodeScreenPos('tran-nhan-tong'));
    await page.mouse.move(box.x + p.x, box.y + p.y, { steps: 4 });
    await settle(page, 900);
  },

  // Tấm ghi chú mở bằng địa chỉ #/n/tran-nhan-tong: vị trí, nội dung, kế tục, liên kết ngược.
  'step-05-ghi-chu': async (page) => {
    await page.evaluate(() => (location.hash = '#/n/tran-nhan-tong'));
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 400);
  },

  // Ghi chú một thời kỳ: các triều đại con, văn hoá, địa danh và đồ thị cục bộ.
  'step-05-ghi-chu-thoi-ky': async (page) => {
    await page.evaluate(() => (location.hash = '#/n/thoi-dung-nuoc-van-lang-au-lac'));
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => {
      const box = document.querySelector('.note__scroll');
      box.scrollTop = box.querySelector('.note__section--local').offsetTop - 260;
    });
    await settle(page, 400);
  },

  // Điện thoại: tấm ghi chú kéo lên từ đáy, đồ thị căn node vào phần còn thấy.
  'step-05-ghi-chu-mobile': async (page) => {
    await page.evaluate(() => (location.hash = '#/n/nha-tran'));
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 500);
  },

  // Tìm kiếm không dấu: gõ "tran nhan" → kết quả tô sáng thay chỗ mục lục, Enter mở ghi chú.
  'step-06-tim-kiem': async (page) => {
    await page.keyboard.press('Control+k');
    await page.keyboard.type('tran nhan', { delay: 40 });
    await settle(page, 300);
    await page.keyboard.press('Enter');
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 400);
  },

  // Gõ một năm: những gì đang diễn ra năm 1288 (khoảng ngắn nhất trước).
  'step-06-tim-theo-nam': async (page) => {
    await page.locator('#search-input').click();
    await page.keyboard.type('1288', { delay: 40 });
    await page.keyboard.press('ArrowDown');
    await settle(page, 400);
  },

  // Bảng cài đặt đồ thị + bộ lọc: ẩn "Vua chúa" (chú giải), node to hơn, nhãn dày hơn.
  'step-06-cai-dat': async (page) => {
    await page.locator('#legend button[data-type="ruler"]').click();
    await page.locator('#btn-settings').click();
    await page.evaluate(() => window.__lichsu.settings.set({ nodeSize: 1.4, labels: 2 }));
    await settle(page, 500);
  },

  // Điện thoại: nút kính lúp mở ngăn kéo với ô tìm sẵn sàng.
  'step-06-tim-kiem-mobile': async (page) => {
    await page.locator('#btn-search').click();
    await settle(page, 700);
    await page.keyboard.type('ly thai', { delay: 40 });
    await settle(page, 400);
  },

  // Dòng thời gian: trục ngang là năm (giãn theo mật độ trang sử), mỗi loại một làn; triều đại,
  // vua, nhân vật là những dải giấy dài đúng thời gian trị vì / sống.
  'step-07-dong-thoi-gian': async (page) => {
    await page.locator('#btn-layout-time').click();
    await settle(page, 300);
    await waitGraphStill(page);
  },

  // Thanh "Đến năm" kéo về 1288 (Bạch Đằng lần ba): những gì chưa diễn ra chỉ còn nét in chìm.
  'step-07-den-nam': async (page) => {
    await page.locator('#btn-layout-time').click();
    await settle(page, 300);
    await waitGraphStill(page);
    await page.locator('#year-range').focus();
    await page.evaluate(() => window.__lichsu.timeline.setYear(1288));
    await settle(page, 300);
  },

  // Cận cảnh: đọc ghi chú Trần Nhân Tông ngay trên dòng thời gian — dải trị vì của các vua Trần
  // nối đuôi nhau; nhà Trần, vua trước – vua sau sáng lên.
  'step-07-can-canh': async (page) => {
    await page.locator('#btn-layout-time').click();
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => (location.hash = '#/n/tran-nhan-tong'));
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => window.__lichsu.graph.focusOn('tran-nhan-tong', { k: 1.9 }));
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 400);
  },

  // Điện thoại: dòng thời gian dọc khung hẹp, năm đang chọn nổi cạnh núm kéo.
  'step-07-dong-thoi-gian-mobile': async (page) => {
    await page.locator('#btn-layout-time').click();
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => window.__lichsu.timeline.setYear(1428));
    await settle(page, 300);
  },

  // Bước 8: toàn bộ dữ liệu (≈ 360 trang sử) trên mặt trống đồng.
  'step-08-toan-canh': async (page) => {
    await waitGraphStill(page);
    await settle(page, 400);
  },

  // Danh nhân: ghi chú Trần Hưng Đạo — con của vua Trần Nhân Tông, cha của Hịch tướng sĩ.
  'step-08-danh-nhan': async (page) => {
    await waitGraphStill(page);
    await page.evaluate(() => (location.hash = '#/n/tran-hung-dao'));
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => window.__lichsu.graph.focusOn('tran-hung-dao', { k: 1.6 }));
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 400);
  },

  // Dòng thời gian đầy đủ: làn sự kiện, trận đánh, tác phẩm dày lên ở thế kỷ XX.
  'step-08-dong-thoi-gian': async (page) => {
    await page.locator('#btn-layout-time').click();
    await settle(page, 300);
    await waitGraphStill(page);
  },

  // Đích đến: năm 1975 — Chiến dịch Hồ Chí Minh và Hội nghị Hiệp thương thống nhất đất nước.
  'step-08-nam-1975': async (page) => {
    await page.locator('#btn-layout-time').click();
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => (location.hash = '#/n/hoi-nghi-hiep-thuong-chinh-tri-thong-nhat-dat-nuoc'));
    await settle(page, 300);
    await waitGraphStill(page);
    await page.evaluate(() => window.__lichsu.graph.focusOn('hoi-nghi-hiep-thuong-chinh-tri-thong-nhat-dat-nuoc', { k: 1.6 }));
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 400);
  },

  // Điện thoại: ghi chú Chiến dịch Điện Biên Phủ mở từ ô tìm kiếm.
  'step-08-dien-bien-phu-mobile': async (page) => {
    await page.locator('#btn-search').click();
    await settle(page, 600);
    await page.keyboard.type('chien dich dien bien', { delay: 30 });
    await settle(page, 300);
    await page.keyboard.press('Enter');
    await settle(page, 300);
    await waitGraphStill(page);
    await settle(page, 600);
  },

  // Bước 9: chú giải chọn nhanh — "Ẩn hết" rồi bật Trận đánh + Danh nhân: trên bản đồ chỉ còn
  // các trận đánh và danh nhân (cùng nút tổng quan).
  'step-09-chu-giai-loc-nhanh': async (page) => {
    await waitGraphStill(page);
    await page.locator('#legend-hide-all').click();
    await page.locator('#legend button[data-type="battle"]').click();
    await page.locator('#legend button[data-type="person"]').click();
    await settle(page, 300);
    await page.locator('#legend-hide-all').hover();
    await settle(page, 300);
  },

  // Điện thoại: ngăn kéo mục lục, chú giải sau khi bấm "Ẩn hết".
  'step-09-chu-giai-mobile': async (page) => {
    await page.locator('#btn-menu').click();
    await settle(page, 800);
    await page.locator('#legend-hide-all').click();
    await page.locator('#legend button[data-type="event"]').click();
    await settle(page, 400);
  },

  // Ghi chú Hùng Vương: dòng kinh đô, bảng 18 đời theo thế phả, số trích dẫn [n] trong bài.
  'step-10-hung-vuong': async (page) => {
    await openNote(page, 'hung-vuong');
    await scrollNoteTo(page, '.prose__table', 150);
  },

  // Bấm một số trích dẫn: tấm ghi chú cuộn xuống mục "Nguồn tham khảo", nguồn tương ứng sáng lên.
  'step-10-nguon-tham-khao': async (page) => {
    await openNote(page, 'hung-vuong');
    await page.locator('.note__body a.fn-ref[data-fn="10"]').first().click();
    await settle(page, 450);
  },

  // Thời kỳ chống "Chiến tranh cục bộ": đầu ghi chú — dòng "Địa bàn", tóm tắt có số trích dẫn,
  // mục "Tính chất và mục đích của Mỹ".
  'step-10-chien-tranh-cuc-bo': async (page) => {
    await openNote(page, 'chong-chien-luoc-chien-tranh-cuc-bo-1965-1968');
  },

  // … và bảng các cuộc phản công của Mỹ: quân số, vũ khí, kết quả — mỗi số liệu có nguồn.
  'step-10-bang-phan-cong': async (page) => {
    await openNote(page, 'chong-chien-luoc-chien-tranh-cuc-bo-1965-1968');
    await scrollNoteTo(page, '.prose__table', 60);
  },

  // Điện thoại: dòng "Kinh đô", tóm tắt có số trích dẫn, mục "Theo sử cũ và truyền thuyết".
  'step-10-nguon-mobile': async (page) => {
    await openNote(page, 'hung-vuong');
    await scrollNoteTo(page, '.note__where', 12);
  },

  // Bản đồ thời Lý – Trần – Hồ (mở bằng nút "Bản đồ" khi đang đọc Trần Hưng Đạo): tên nước theo
  // thời kỳ, mốc mở cõi, các dấu gom cụm; chọn Trần Hưng Đạo trong danh sách → chú thích nổi.
  'step-11-ban-do-ly-tran': async (page) => {
    await openNote(page, 'tran-hung-dao');
    await openMap(page);
    await page.locator('.maplist__item[data-pick="tran-hung-dao"]').click();
    await settle(page, 900);
  },

  // Kháng chiến chống Mỹ: Miền Bắc – Miền Nam, giới tuyến vĩ tuyến 17, đường Trường Sơn,
  // Hoàng Sa – Trường Sa (Việt Nam), mũi tên "châu Âu" chỉ Hội nghị Pa-ri.
  'step-11-ban-do-chong-my': async (page) => {
    await openMap(page);
    await page.locator('#map-period').selectOption('khang-chien-chong-my-va-thong-nhat-dat-nuoc');
    await settle(page, 1000);
  },

  // Thời Tây Sơn: đường hành quân thần tốc ra Bắc của vua Quang Trung (1788 – 1789).
  'step-11-ban-do-tay-son': async (page) => {
    await openMap(page);
    await page.locator('#map-period').selectOption('thoi-tay-son');
    await settle(page, 1000);
    await page.locator('.maplist__item[data-pick="tran-ngoc-hoi-dong-da"]').click();
    await settle(page, 900);
  },

  // Từ ghi chú Hội An bấm "Xem trên bản đồ": bản đồ Đại Việt thế kỷ XVI – XVIII, chỉ ngay Hội An;
  // sông Gianh (ranh giới Đàng Ngoài – Đàng Trong) và các mốc mở cõi phương Nam.
  'step-11-ban-do-tu-ghi-chu': async (page) => {
    await openNote(page, 'hoi-an');
    await page.locator('#note .note__map').click();
    await page.locator('#map-dialog .mapdlg__callout').waitFor();
    await settle(page, 1000);
  },

  // Điện thoại: bản đồ toàn màn hình; chọn trong thẻ "Danh sách" → quay về bản đồ, chú thích neo đáy.
  'step-11-ban-do-mobile': async (page) => {
    await openNote(page, 'tran-hung-dao');
    await openMap(page);
    await page.locator('.mapdlg__tabs [data-view="list"]').click();
    await page.locator('.maplist__item[data-pick="tran-bach-dang-nam-1288"]').click();
    await settle(page, 1100);
  },

  // Khởi nghĩa Hai Bà Trưng: bảng diễn biến 40 – 44, mỗi mốc có số trích dẫn (Hậu Hán thư, Toàn thư, SGK).
  'step-12-hai-ba-trung': async (page) => {
    await openNote(page, 'khoi-nghia-hai-ba-trung');
    await scrollNoteTo(page, '.prose__table', 150);
  },

  // Vương quốc Chăm Pa: bảng kinh đô qua các thời kỳ, kinh tế – xã hội theo SGK.
  'step-12-cham-pa': async (page) => {
    await openNote(page, 'vuong-quoc-cham-pa');
    await scrollNoteTo(page, '.prose__table', 120);
  },

  // Chế Bồng Nga: mục "Những điểm chưa thống nhất" rồi tới danh mục nguồn (Toàn thư, Minh thực lục, Maspero).
  'step-12-diem-chua-thong-nhat': async (page) => {
    await openNote(page, 'che-bong-nga');
    await scrollNoteToText(page, 'Những điểm chưa thống nhất', 40);
  },

  // Điện thoại: Phù Nam — truyền thuyết lập nước theo Lương thư, tấm ghi chú kéo từ đáy.
  'step-12-phu-nam-mobile': async (page) => {
    await openNote(page, 'vuong-quoc-phu-nam');
    await scrollNoteToText(page, 'Truyền thuyết lập nước', 12);
  },

  // Bước 13 — Ngô, Đinh, Tiền Lê, Lý, Trần, Hồ.
  // Trận Bạch Đằng 938: kế hoạch cắm cọc và diễn biến, mỗi chi tiết có số trích dẫn.
  'step-13-bach-dang-938': async (page) => {
    await openNote(page, 'tran-bach-dang-nam-938');
    await scrollNoteToText(page, 'Kế hoạch và diễn biến', 40);
  },

  // Nam quốc sơn hà: bảng nguyên văn chữ Hán – phiên âm – dịch thơ.
  'step-13-nam-quoc-son-ha': async (page) => {
    await openNote(page, 'nam-quoc-son-ha');
    await scrollNoteTo(page, '.prose__table', 120);
  },

  // Nhà Hồ: mục "Nhìn từ sử liệu nhà Minh" — Minh thực lục (bản dịch Geoff Wade) đặt cạnh SGK.
  'step-13-nha-ho-minh-thuc-luc': async (page) => {
    await openNote(page, 'nha-ho');
    await scrollNoteToText(page, 'Nhìn từ sử liệu nhà Minh', 40);
  },

  // Thành nhà Hồ (Tây Đô): kiến trúc, số liệu khối đá, theo Cục Di sản văn hóa và báo chí.
  'step-13-thanh-nha-ho': async (page) => {
    await openNote(page, 'tay-do');
    await scrollNoteToText(page, 'Kiến trúc', 40);
  },

  // Cải cách Hồ Quý Ly: niên biểu các chính sách 1392 – 1404.
  'step-13-cai-cach-ho-quy-ly': async (page) => {
    await openNote(page, 'cai-cach-ho-quy-ly');
    await scrollNoteTo(page, '.prose__table', 120);
  },

  // Điện thoại: Phạm Ngũ Lão — bài "Thuật hoài" (chữ Hán, phiên âm, dịch thơ).
  'step-13-pham-ngu-lao-mobile': async (page) => {
    await openNote(page, 'pham-ngu-lao');
    await scrollNoteToText(page, 'Thơ văn', 12);
  },

  // Bước 14 — Lam Sơn, Lê sơ, thế kỷ XVI – XVIII, Tây Sơn.
  // Bình Ngô đại cáo: bảng đối chiếu bản dịch Bùi Kỷ với bản dịch nghĩa trong Việt Nam sử lược.
  'step-14-binh-ngo-dai-cao': async (page) => {
    await openNote(page, 'binh-ngo-dai-cao');
    await scrollNoteToText(page, 'Văn bản và các bản dịch', 40);
  },

  // Nhà Lê sơ: bảng 10 đời vua (theo Việt Nam sử lược), niên hiệu và mốc trị vì.
  'step-14-nha-le-so': async (page) => {
    await openNote(page, 'nha-le-so');
    await scrollNoteToText(page, 'Các đời vua', 40);
  },

  // Lê Cung Hoàng: bảng những người tuẫn tiết năm 1527 cùng chức vụ, theo Việt Nam sử lược.
  'step-14-le-cung-hoang-tuan-tiet': async (page) => {
    await openNote(page, 'le-cung-hoang');
    await scrollNoteToText(page, 'Những người tuẫn tiết', 40);
  },

  // Lương Thế Vinh: Đại thành toán pháp, thơ Nôm dạy toán, bàn tính gẩy.
  'step-14-luong-the-vinh': async (page) => {
    await openNote(page, 'luong-the-vinh');
    await scrollNoteToText(page, 'Đại thành toán pháp', 40);
  },

  // Đại Việt sử ký toàn thư: các lần biên soạn từ Lê Văn Hưu (1272) đến bản khắc 1697.
  'step-14-toan-thu': async (page) => {
    await openNote(page, 'dai-viet-su-ky-toan-thu');
    await scrollNoteToText(page, 'Các lần biên soạn', 40);
  },

  // Điện thoại: Quốc triều hình luật — bảng điều luật về buôn bán ở Vân Đồn (điều 612 – 616).
  'step-14-quoc-trieu-hinh-luat-mobile': async (page) => {
    await openNote(page, 'quoc-trieu-hinh-luat');
    await scrollNoteToText(page, 'Vân Đồn', 12);
  },

  // Nhà Mạc: bảng các đời vua (năm trị vì, niên hiệu, thụy hiệu) và Dương Kinh.
  'step-14-nha-mac': async (page) => {
    await openNote(page, 'nha-mac');
    await scrollNoteToText(page, 'Các đời vua', 40);
  },

  // Mạc Thái Tổ: việc ra hàng nhà Minh ở cửa Nam Quan (1540) và lời bình của các nguồn.
  'step-14-mac-thai-to-nam-quan': async (page) => {
    await openNote(page, 'mac-thai-to');
    await scrollNoteToText(page, 'Hàng nhà Minh', 40);
  },

  // Chiến tranh Nam – Bắc triều: bảng diễn biến 1527 – 1593.
  'step-14-nam-bac-trieu': async (page) => {
    await openNote(page, 'chien-tranh-nam-bac-trieu');
    await scrollNoteToText(page, 'Diễn biến chính', 40);
  },

  // Mạc Mậu Hợp: bảng ba cách chép về cái chết của ông (cuối năm 1592).
  'step-14-mac-mau-hop': async (page) => {
    await openNote(page, 'mac-mau-hop');
    await scrollNoteTo(page, '.prose__table', 260);
  },

  // Điện thoại: Nguyễn Bỉnh Khiêm — bảng những lời khuyên được truyền tụng, ghi rõ nguồn.
  'step-14-nguyen-binh-khiem-mobile': async (page) => {
    await openNote(page, 'nguyen-binh-khiem');
    await scrollNoteToText(page, 'Những lời khuyên', 12);
  },

  // Nhà Lê trung hưng: bảng 16 đời vua và kết cục của từng vua.
  'step-14-nha-le-trung-hung': async (page) => {
    await openNote(page, 'nha-le-trung-hung');
    await scrollNoteToText(page, 'Các đời vua', 40);
  },

  // Nhà Lê trung hưng: ba thời kỳ của họ Trịnh theo Việt Nam sử lược.
  'step-14-ba-thoi-ky-ho-trinh': async (page) => {
    await openNote(page, 'nha-le-trung-hung');
    await scrollNoteToText(page, 'Ba thời kỳ của họ Trịnh', 40);
  },

  // Lê Chiêu Thống: cầu viện nhà Thanh và những điểm chưa thống nhất giữa các nguồn.
  'step-14-le-chieu-thong': async (page) => {
    await openNote(page, 'le-chieu-thong');
    await scrollNoteToText(page, 'Cầu viện nhà Thanh', 40);
  },

  // Lê Quý Đôn: bảng quan lộ 1752 – 1783.
  'step-14-le-quy-don': async (page) => {
    await openNote(page, 'le-quy-don');
    await scrollNoteToText(page, 'Quan lộ', 40);
  },

  // Chúa Trịnh: bảng 12 đời chúa, tước hiệu và năm cầm quyền.
  'step-14-chua-trinh': async (page) => {
    await openNote(page, 'chua-trinh');
    await scrollNoteToText(page, 'Các đời chúa', 40);
  },

  // Trịnh Doanh: bảng đánh dẹp các cuộc khởi nghĩa giữa thế kỷ XVIII.
  'step-14-trinh-doanh': async (page) => {
    await openNote(page, 'trinh-doanh');
    await scrollNoteToText(page, 'Đánh dẹp các cuộc khởi nghĩa', 40);
  },

  // Điện thoại: Trịnh Khải — loạn kiêu binh và Tây Sơn ra Bắc năm 1786.
  'step-14-trinh-khai-mobile': async (page) => {
    await openNote(page, 'trinh-khai');
    await scrollNoteToText(page, 'Loạn kiêu binh', 12);
  },

  // Chúa Nguyễn — bảng 9 đời chúa và thể chế Đàng Trong.
  'step-14-chua-nguyen': async (page) => {
    await openNote(page, 'chua-nguyen');
    await scrollNoteToText(page, 'Các đời chúa', 40);
  },

  // Chiến tranh Trịnh – Nguyễn — bảng bảy lần giao tranh 1627 – 1672.
  'step-14-chien-tranh-trinh-nguyen': async (page) => {
    await openNote(page, 'chien-tranh-trinh-nguyen');
    await scrollNoteToText(page, 'Bảy lần giao tranh', 40);
  },

  // Điện thoại: Đào Duy Từ — lũy Trường Dục và lũy Thầy.
  'step-14-dao-duy-tu-mobile': async (page) => {
    await openNote(page, 'dao-duy-tu');
    await scrollNoteToText(page, 'Lũy Trường Dục và lũy Thầy', 12);
  },

  // Tây Sơn: vua Quang Trung — bảng việc nước.
  'step-14-quang-trung': async (page) => {
    await openNote(page, 'quang-trung');
    await scrollNoteToText(page, 'Việc nước', 40);
  },

  // Tây Sơn: trận Ngọc Hồi – Đống Đa — tiến quân và các điểm chưa thống nhất.
  'step-14-ngoc-hoi-dong-da': async (page) => {
    await openNote(page, 'tran-ngoc-hoi-dong-da');
    await scrollNoteToText(page, 'Cuộc tiến quân của vua Quang Trung', 40);
  },

  // Điện thoại: Rạch Gầm – Xoài Mút — bảng kết quả theo từng nguồn.
  'step-14-rach-gam-mobile': async (page) => {
    await openNote(page, 'tran-rach-gam-xoai-mut');
    await scrollNoteToText(page, 'Kết quả', 12);
  },

  // Điện thoại: Hải Thượng Lãn Ông — chuyến lên kinh năm 1782.
  'step-14-hai-thuong-lan-ong-mobile': async (page) => {
    await openNote(page, 'hai-thuong-lan-ong');
    await scrollNoteToText(page, 'Chuyến lên kinh', 12);
  },
  // Bước 15 — nhà Nguyễn, Pháp thuộc, 1930 – 1945.
  // Nhà Nguyễn: bảng 13 đời vua (niên hiệu, tên húy, năm trị vì).
  'step-15-nha-nguyen': async (page) => {
    await openNote(page, 'nha-nguyen');
    await scrollNoteToText(page, 'Mười ba đời vua', 40);
  },

  // Minh Mạng: bảng cải cách bộ máy nhà nước (1820 – 1839).
  'step-15-minh-mang': async (page) => {
    await openNote(page, 'minh-mang');
    await scrollNoteToText(page, 'Cải cách bộ máy', 40);
  },

  // Tự Đức: bảng diễn tiến thực dân Pháp xâm lược (1856 – 1883) kèm chú thích «lấy cớ».
  'step-15-tu-duc-phap-xam-luoc': async (page) => {
    await openNote(page, 'tu-duc');
    await scrollNoteToText(page, 'Pháp xâm lược', 40);
  },

  // Hiệp ước Nhâm Tuất: các điều khoản bất bình đẳng và các con số bồi thường chưa thống nhất.
  'step-15-hiep-uoc-nham-tuat': async (page) => {
    await openNote(page, 'hiep-uoc-nham-tuat');
    await scrollNoteToText(page, 'Các điều khoản chính', 40);
  },

  // Hoàng Diệu: giữ thành Hà Nội năm 1882.
  'step-15-hoang-dieu': async (page) => {
    await openNote(page, 'hoang-dieu');
    await scrollNoteToText(page, 'Giữ thành Hà Nội', 40);
  },

  // Điện thoại: Hoàng Việt luật lệ — quá trình soạn và ban hành (1811 – 1815).
  'step-15-hoang-viet-luat-le-mobile': async (page) => {
    await openNote(page, 'hoang-viet-luat-le');
    await scrollNoteToText(page, 'Quá trình soạn', 12);
  },

  // Nguyễn Trung Trực: trận Nhật Tảo đốt tàu Espérance (10/12/1861).
  'step-15-nguyen-trung-truc': async (page) => {
    await openNote(page, 'nguyen-trung-truc');
    await scrollNoteToText(page, 'Trận Nhật Tảo', 40);
  },

  // Nguyễn Đình Chiểu: thơ văn chống Pháp (1859 – 1888).
  'step-15-nguyen-dinh-chieu': async (page) => {
    await openNote(page, 'nguyen-dinh-chieu');
    await scrollNoteToText(page, 'Thơ văn chống Pháp', 40);
  },

  // Văn tế nghĩa sĩ Cần Giuộc: các số liệu chưa thống nhất giữa các nguồn.
  'step-15-van-te-can-giuoc': async (page) => {
    await openNote(page, 'van-te-nghia-si-can-giuoc');
    await scrollNoteToText(page, 'Những điểm chưa thống nhất', 40);
  },

  // Lê Văn Duyệt: Tổng trấn Gia Định thành.
  'step-15-le-van-duyet': async (page) => {
    await openNote(page, 'le-van-duyet');
    await scrollNoteToText(page, 'Tổng trấn Gia Định', 40);
  },

  // Điện thoại: Truyện Kiều — văn bản và lưu truyền.
  'step-15-truyen-kieu-mobile': async (page) => {
    await openNote(page, 'truyen-kieu');
    await scrollNoteToText(page, 'Văn bản và lưu truyền', 12);
  },
  'step-15-chieu-can-vuong': async (page) => {
    await openNote(page, 'chieu-can-vuong');
    await scrollNoteToText(page, 'Hưởng ứng', 16);
  },
  'step-15-ham-nghi': async (page) => {
    await openNote(page, 'ham-nghi');
    await scrollNoteToText(page, 'Bị bắt và lưu đày', 16);
  },
  'step-15-ton-that-thuyet': async (page) => {
    await openNote(page, 'ton-that-thuyet');
    await scrollNoteToText(page, 'Phụ chính đại thần', 16);
  },
  'step-15-phan-cong-kinh-thanh-hue': async (page) => {
    await openNote(page, 'cuoc-phan-cong-o-kinh-thanh-hue');
    await scrollNoteToText(page, 'Diễn biến', 16);
  },
  'step-15-bao-dai': async (page) => {
    await openNote(page, 'bao-dai');
    await scrollNoteToText(page, 'Thoái vị', 16);
  },
  'step-15-hiep-uoc-patenotre-mobile': async (page) => {
    await openNote(page, 'hiep-uoc-patenotre');
    await scrollNoteToText(page, 'Nội dung', 12);
  },  'step-15-khoi-nghia-ba-dinh': async (page) => {
    await openNote(page, 'khoi-nghia-ba-dinh');
    await scrollNoteToText(page, 'Diễn biến', 16);
  },
  'step-15-khoi-nghia-huong-khe': async (page) => {
    await openNote(page, 'khoi-nghia-huong-khe');
    await scrollNoteToText(page, '15 quân thứ', 16);
  },
  'step-15-cao-thang': async (page) => {
    await openNote(page, 'cao-thang');
    await scrollNoteToText(page, 'Chế tạo súng trường', 16);
  },
  'step-15-khoi-nghia-yen-the': async (page) => {
    await openNote(page, 'khoi-nghia-yen-the');
    await scrollNoteToText(page, 'Hai lần giảng hòa', 16);
  },
  'step-15-phong-trao-can-vuong-mobile': async (page) => {
    await openNote(page, 'phong-trao-can-vuong');
    await scrollNoteToText(page, 'Những cuộc khởi nghĩa tiêu biểu', 12);
  },
  'step-15-phan-boi-chau': async (page) => {
    await openNote(page, 'phan-boi-chau');
    await scrollNoteToText(page, 'Bị bắt và những năm ở Bến Ngự', 16);
  },
  'step-15-phong-trao-dong-du': async (page) => {
    await openNote(page, 'phong-trao-dong-du');
    await scrollNoteToText(page, 'Tổ chức và học tập', 16);
  },
  'step-15-phan-chau-trinh': async (page) => {
    await openNote(page, 'phan-chau-trinh');
    await scrollNoteToText(page, 'Án chém và Côn Đảo', 16);
  },
  'step-15-khoi-nghia-thai-nguyen': async (page) => {
    await openNote(page, 'khoi-nghia-thai-nguyen');
    await scrollNoteToText(page, 'Quang Phục quân', 16);
  },
  'step-15-phong-trao-yeu-nuoc-dau-the-ky-xx-mobile': async (page) => {
    await openNote(page, 'phong-trao-yeu-nuoc-dau-the-ky-xx');
    await scrollNoteToText(page, 'Các sự kiện chính', 12);
  },
  'step-15-yeu-sach-cua-nhan-dan-an-nam': async (page) => {
    await openNote(page, 'yeu-sach-cua-nhan-dan-an-nam');
    await scrollNoteToText(page, 'Tám điểm yêu sách', 16);
  },
  'step-15-thanh-lap-dang-cong-san-viet-nam': async (page) => {
    await openNote(page, 'thanh-lap-dang-cong-san-viet-nam');
    await scrollNoteToText(page, 'Cương lĩnh chính trị đầu tiên', 16);
  },
  'step-15-khoi-nghia-yen-bai': async (page) => {
    await openNote(page, 'khoi-nghia-yen-bai');
    await scrollNoteToText(page, 'Diễn biến đêm 9', 16);
  },
  'step-15-duong-kach-menh': async (page) => {
    await openNote(page, 'duong-kach-menh');
    await scrollNoteToText(page, 'Tư cách người cách mệnh', 16);
  },
  'step-15-phong-trao-dan-toc-dan-chu-1919-1930-mobile': async (page) => {
    await openNote(page, 'phong-trao-dan-toc-dan-chu-1919-1930');
    await scrollNoteToText(page, 'Các sự kiện chính', 12);
  },
  'step-15-tran-phu': async (page) => {
    await openNote(page, 'tran-phu');
    await scrollNoteToText(page, 'Luận cương chính trị tháng 10/1930', 16);
  },
  'step-15-mat-tran-viet-minh': async (page) => {
    await openNote(page, 'mat-tran-viet-minh');
    await scrollNoteToText(page, 'Mười chính sách', 16);
  },
  'step-15-nan-doi-at-dau': async (page) => {
    await openNote(page, 'nan-doi-nam-at-dau');
    await scrollNoteToText(page, 'Nguyên nhân', 16);
  },
  'step-15-cach-mang-thang-tam': async (page) => {
    await openNote(page, 'cach-mang-thang-tam');
    await scrollNoteToText(page, 'Hà Nội, 19/8', 16);
  },
  'step-15-cuoc-van-dong-1930-1945-mobile': async (page) => {
    await openNote(page, 'cuoc-van-dong-giai-phong-dan-toc-1930-1945');
    await scrollNoteToText(page, '1939 – 1945', 12);
  },
  'step-16-tong-tuyen-cu': async (page) => {
    await openNote(page, 'tong-tuyen-cu-bau-quoc-hoi-khoa-i');
  },
  'step-16-hiep-dinh-so-bo': async (page) => {
    await openNote(page, 'hiep-dinh-so-bo-1946');
    await scrollNoteToText(page, 'Nội dung', 16);
  },
  'step-16-doi-vntt-giai-phong-quan': async (page) => {
    await openNote(page, 'doi-viet-nam-tuyen-truyen-giai-phong-quan');
    await scrollNoteToText(page, 'Trận đầu', 16);
  },
  'step-16-giu-vung-chinh-quyen-mobile': async (page) => {
    await openNote(page, 'giu-vung-chinh-quyen-cach-mang-1945-1946');
    await scrollNoteToText(page, 'Chống nạn mù chữ', 12);
  },
  'step-16-viet-bac-1947': async (page) => {
    await openNote(page, 'chien-dich-viet-bac-thu-dong-1947');
    await scrollNoteToText(page, 'Diễn biến', 16);
  },
  'step-16-dien-bien-phu': async (page) => {
    await openNote(page, 'chien-dich-dien-bien-phu');
    await scrollNoteToText(page, 'Ba đợt tiến công', 16);
  },
  'step-16-hiep-dinh-geneve': async (page) => {
    await openNote(page, 'hiep-dinh-geneve-1954');
    await scrollNoteToText(page, 'Diễn biến đàm phán', 16);
  },
  'step-16-quoc-gia-viet-nam-mobile': async (page) => {
    await openNote(page, 'quoc-gia-viet-nam');
    await scrollNoteToText(page, 'Các bước thành lập', 12);
  },
  'step-16-chien-tranh-cuc-bo': async (page) => {
    await openNote(page, 'chong-chien-luoc-chien-tranh-cuc-bo-1965-1968');
    await scrollNoteToText(page, 'Tính chất và mục đích của Mỹ', 16);
  },
  'step-16-dien-bien-phu-tren-khong': async (page) => {
    await openNote(page, 'dien-bien-phu-tren-khong');
    await scrollNoteToText(page, 'Diễn biến', 16);
  },
  'step-16-duong-9-nam-lao': async (page) => {
    await openNote(page, 'chien-dich-duong-9-nam-lao');
    await scrollNoteToText(page, 'Những điểm chưa thống nhất', 16);
  },
  'step-16-khang-chien-chong-my': async (page) => {
    await openNote(page, 'khang-chien-chong-my-va-thong-nhat-dat-nuoc');
    await scrollNoteToText(page, 'Các giai đoạn', 16);
  },
  'step-16-ton-duc-thang-mobile': async (page) => {
    await openNote(page, 'ton-duc-thang');
    await scrollNoteToText(page, 'Mười lăm năm ở Côn Đảo', 12);
  },
  'step-16-vo-nguyen-giap': async (page) => {
    await openNote(page, 'vo-nguyen-giap');
  },
  'step-16-le-duc-tho': async (page) => {
    await openNote(page, 'le-duc-tho');
    await scrollNoteToText(page, 'Trong kháng chiến chống Mỹ', 16);
  },
  'step-16-vo-thi-sau': async (page) => {
    await openNote(page, 'vo-thi-sau');
    await scrollNoteToText(page, 'Những điểm chưa thống nhất', 16);
  },
  'step-16-nha-tu-con-dao': async (page) => {
    await openNote(page, 'nha-tu-con-dao');
    await scrollNoteToText(page, 'Hệ thống trại giam', 16);
  },
  'step-16-ho-chi-minh-mobile': async (page) => {
    await openNote(page, 'ho-chi-minh');
    await scrollNoteToText(page, 'Ra đi tìm đường cứu nước', 12);
  },

  // Bước 19 — icon phân loại: con ấn (thời kỳ), mái đình (triều đại), mũ miện (vua chúa),
  // tượng người (danh nhân), lá cờ (sự kiện), hai thanh kiếm (trận đánh), trống đồng (văn hóa)…
  'step-19-icon-toan-canh': async () => {},
  'step-19-icon-can-canh': async (page) => {
    await page.evaluate(() => {
      const g = window.__lichsu.graph;
      g.select('nha-tran');
      g.focusOn('nha-tran', { k: 2.8 });
    });
    await waitGraphStill(page);
    await settle(page, 900);
  },
  'step-19-icon-ghi-chu': async (page) => {
    await openNote(page, 'thoi-ly-tran-ho');
    await settle(page, 900);
  },
  'step-19-icon-ban-do': async (page) => {
    await openNote(page, 'tran-hung-dao');
    await openMap(page);
    await page.locator('.maplist__item[data-pick="tran-hung-dao"]').click();
    await settle(page, 900);
  },

  // Chim Lạc bay ngang nền (máy tính) — gọi bay ngay rồi chụp khi chim tới giữa khung hình.
  'step-19-chim-lac': async (page) => {
    await page.evaluate(() => {
      window.__lichsu.lac.fly();
      window.__lichsu.lac.element.style.setProperty('--lac-y', '22vh');
    });
    await settle(page, 7600);
  },

  // Nền cảnh chuyển động: Nam quốc sơn hà (sông Như Nguyệt) và Tuyên ngôn Độc lập (Ba Đình 2/9/1945)
  'step-19-nen-nam-quoc-son-ha': async (page) => {
    await openNote(page, 'nam-quoc-son-ha');
    await settle(page, 6000);
  },
  'step-19-nen-tuyen-ngon-doc-lap': async (page) => {
    await openNote(page, 'tuyen-ngon-doc-lap');
    await settle(page, 2500);
  },
  'step-19-nen-tuyen-ngon-mobile': async (page) => {
    await openNote(page, 'tuyen-ngon-doc-lap');
    await settle(page, 2500);
  },

  // Bước 20 — đóng / mở các khung; chế độ tập trung; nền ảnh tư liệu / tranh tĩnh
  'step-20-khung-hien-thi': async (page) => {
    await openNote(page, 'tran-hung-dao');
    await page.locator('#btn-view').click();
    await page.locator('#viewmenu label', { hasText: 'Mục lục' }).click();
    await page.locator('#viewmenu label', { hasText: 'Dòng thời gian' }).click();
    await settle(page, 1200);
  },
  'step-20-tap-trung': async (page) => {
    await openNote(page, 'tran-hung-dao');
    await page.keyboard.press('f');
    await settle(page, 1400);
  },
  'step-20-tuyen-ngon-anh-that': async (page) => {
    await openNote(page, 'tuyen-ngon-doc-lap');
    await settle(page, 1500);
  },
  'step-20-nam-quoc-son-ha-tinh': async (page) => {
    await openNote(page, 'nam-quoc-son-ha');
    await settle(page, 1500);
  },
  'step-20-tap-trung-mobile': async (page) => {
    await openNote(page, 'tuyen-ngon-doc-lap');
    await page.evaluate(() => window.__lichsu.view.toggleFocus());
    await settle(page, 1400);
  },
  'step-21-nam-quoc-son-ha-tuong': async (page) => {
    await openNote(page, 'nam-quoc-son-ha');
    await settle(page, 1500);
  },
  'step-21-ly-thuong-kiet': async (page) => {
    await openNote(page, 'ly-thuong-kiet');
    await page.locator('#note .note__figure img').evaluate((img) => img.decode());
    await settle(page, 1200);
  },
  'step-21-ho-chi-minh': async (page) => {
    await openNote(page, 'ho-chi-minh');
    await page.locator('#note .note__figure img').evaluate((img) => img.decode());
    await settle(page, 1200);
  },
  'step-21-ho-chi-minh-mobile': async (page) => {
    await openNote(page, 'ho-chi-minh');
    await page.evaluate(() => window.__lichsu.view.set({ head: true }));
    const img = page.locator('#note .note__figure img');
    await img.evaluate((el) => el.decode());
    await img.scrollIntoViewIfNeeded();
    await settle(page, 1200);
  },
};

/** Cuộn tấm ghi chú tới tiêu đề mục có chứa `text`. */
async function scrollNoteToText(page, text, gap) {
  await page.evaluate(
    ([text, gap]) => {
      const box = document.querySelector('.note__scroll');
      const el = [...box.querySelectorAll('h2, h3, h4')].find((h) => h.textContent.includes(text));
      box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - gap;
    },
    [text, gap],
  );
  await settle(page, 300);
}

/** Mở hộp bản đồ bằng nút trên thanh công cụ và chờ nền vẽ xong. */
async function openMap(page) {
  await page.locator('#btn-map').click();
  await page.locator('#map-dialog .map__marks .mk').first().waitFor();
  await settle(page, 700);
}

/** Mở ghi chú qua địa chỉ #/n/<id> và chờ đồ thị đứng yên. */
async function openNote(page, id) {
  await waitGraphStill(page);
  await page.evaluate((id) => (location.hash = `#/n/${id}`), id);
  await settle(page, 300);
  await waitGraphStill(page);
  await settle(page, 300);
}

/** Cuộn khung tấm ghi chú để phần tử `sel` nằm cách mép trên `gap` px. */
async function scrollNoteTo(page, sel, gap) {
  await page.evaluate(
    ([sel, gap]) => {
      const box = document.querySelector('.note__scroll');
      const el = box.querySelector(sel);
      box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - gap;
    },
    [sel, gap],
  );
  await settle(page, 300);
}

async function main() {
  if (!names.length) {
    console.log('Dùng: node scripts/screenshot.mjs <tên> …\nCó:', Object.keys(SHOTS).join(', '));
    process.exit(1);
  }
  const server = await createServer({ logLevel: 'error', server: { port: 5188, strictPort: false } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch();
  const outDir = path.resolve('docs/screenshots');
  await mkdir(outDir, { recursive: true });
  let failed = false;
  try {
    for (const name of names) {
      const shot = SHOTS[name];
      if (!shot) throw new Error(`Không có kịch bản chụp "${name}"`);
      const mobile = flag('--mobile') || name.includes('mobile');
      const context = await browser.newContext(
        mobile
          ? { ...devices['Pixel 7'] }
          : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(opt('--scale', 2)) },
      );
      const page = await context.newPage();
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(url + (opt('--hash', '') || ''), { waitUntil: 'networkidle' });
      await waitReady(page);
      // chim Lạc chỉ bay trong ảnh dành riêng cho nó (ảnh khác chụp lúc nào cũng giống nhau)
      await page.evaluate(() => window.__lichsu.lac?.stop());
      await page.evaluate(() => document.fonts.ready);
      await waitGraphStill(page);
      await shot(page);
      await settle(page);
      const file = path.join(outDir, `${name}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
      console.log(`✓ ${path.relative(process.cwd(), file)}`);
      if (errors.length) {
        failed = true;
        console.error(`✗ Lỗi console ở "${name}":\n  ` + errors.join('\n  '));
      }
      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (failed) process.exit(1);
}

export { SHOTS, settle, waitReady, waitGraphStill };

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
