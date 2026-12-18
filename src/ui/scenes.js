// Nền ảnh tĩnh cho một vài trang sử đặc biệt: khi mở ghi chú đó, mặt trống đồng phía sau đồ thị
// nhường chỗ cho ảnh minh họa (tượng Lý Thường Kiệt — Nam quốc sơn hà) hoặc ảnh tư liệu thật
// (Tuyên ngôn Độc lập). Dòng chú thích nói rõ đâu là minh họa, đâu là ảnh tư liệu và nguồn ảnh.

// —— Nam quốc sơn hà: ảnh tượng Thái úy Lý Thường Kiệt (tay cầm cuộn thư) — ảnh của Báo Dân trí
const LTK_PHOTO = { src: 'images/ly-thuong-kiet-tuong.jpg', pos: '50% 18%' };

// —— Quảng trường Ba Đình, ngày 2/9/1945: ảnh tư liệu thật (TTXVN), chỉnh sang tông giấy nâu
const BA_DINH_PHOTO = {
  src: 'scenes/ba-dinh-2-9-1945.jpg',
  pos: '42% 30%',
  href: 'https://nvsk.vnanet.vn/photo-quang-truong-ba-dinh-trong-thoi-khac-lich-su-1-110098.vna',
};
const photo = ({ src, pos }) => () =>
  `<img class="scene__photo" src="${src}" alt="" decoding="async"${pos ? ` style="--pos:${pos}"` : ''}>`;

export const SCENES = {
  'nam-quoc-son-ha': {
    draw: photo(LTK_PHOTO),
    tone: 'photo',
    caption:
      'Ảnh minh họa: tượng Thái úy Lý Thường Kiệt (1019 – 1105), người theo cách hiểu phổ biến đã đọc «Nam quốc sơn hà» bên sông Như Nguyệt (1077) — tác giả bài thơ còn chưa thống nhất, xem trong ghi chú. Ảnh: Báo Dân trí.',
  },
  'tuyen-ngon-doc-lap': {
    draw: photo(BA_DINH_PHOTO),
    tone: 'photo',
    caption:
      'Ảnh tư liệu: Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập tại Quảng trường Ba Đình (Hà Nội), ngày 2/9/1945. ' +
      `Nguồn: <a href="${BA_DINH_PHOTO.href}" target="_blank" rel="noopener noreferrer">Tư liệu TTXVN</a>.`,
  },
};

/** Gắn lớp nền cảnh vào tờ đồ thị. `show(id)` đổi cảnh theo ghi chú đang mở (null = không cảnh). */
export function mountScenes(plate, { onChange = () => {} } = {}) {
  const host = document.createElement('div');
  host.className = 'scene';
  host.setAttribute('aria-hidden', 'true');
  plate.prepend(host);
  const cap = document.createElement('p');
  cap.className = 'scene__caption';
  cap.hidden = true;
  plate.appendChild(cap);
  const cache = new Map();
  let current = null;

  function show(id) {
    const sc = (id && SCENES[id]) || null;
    const key = sc ? id : null;
    if (key === current) return;
    current = key;
    for (const el of host.children) el.classList.remove('is-on');
    if (sc) {
      let el = cache.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = `scene__art scene__art--${sc.tone}`;
        el.dataset.scene = key;
        el.innerHTML = sc.draw();
        host.appendChild(el);
        cache.set(key, el);
        void el.offsetWidth; // để lớp mới mờ dần lên
      }
      el.classList.add('is-on');
      cap.innerHTML = sc.caption; // chú thích do mã viết sẵn (không lấy từ dữ liệu ngoài)
      cap.hidden = false;
    } else cap.hidden = true;
    plate.classList.toggle('has-scene', !!sc);
    plate.dataset.scene = key || '';
    onChange(key);
  }

  return {
    show,
    get current() {
      return current;
    },
  };
}
