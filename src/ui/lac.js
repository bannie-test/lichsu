// Chim Lạc bay ngang nền trang (chỉ trên máy tính): hình chim mỏ dài, mào và đuôi lông dài
// cách điệu theo lối hoa văn trống đồng, cắt bằng giấy son – vàng hoa hòe. Mỗi 5 phút bay qua
// một lần (lần đầu sau ít giây), không nhận chuột, bị bỏ hẳn khi người dùng giảm chuyển động.

const EVERY_MS = 5 * 60 * 1000;
const FIRST_MS = 12 * 1000;
const DESKTOP = '(min-width: 861px) and (hover: hover)';
const REDUCE = '(prefers-reduced-motion: reduce)';

// Hình chim quay đầu sang phải (bay từ trái qua phải), hộp 0 0 200 90.
const BIRD = `
<svg class="lac__svg" viewBox="0 0 200 90" aria-hidden="true" focusable="false">
  <g class="lac__far">
    <path d="M104 44C108 30 116 20 128 12C122 24 118 34 116 46Z"/>
  </g>
  <g class="lac__body">
    <path class="lac__tail" d="M64 50C46 42 26 34 4 34C20 42 36 48 58 54Z"/>
    <path class="lac__tail" d="M64 53C46 56 28 62 10 72C30 70 46 64 64 57Z"/>
    <path class="lac__tail lac__tail--gold" d="M62 51C48 49 34 48 18 52C34 53 48 54 62 54Z"/>
    <path class="lac__crest" d="M150 33C146 22 138 14 126 10C134 18 140 25 143 34Z"/>
    <path class="lac__crest lac__crest--gold" d="M146 33C140 26 132 22 122 21C130 26 136 30 139 35Z"/>
    <path class="lac__paper" d="M60 50C76 40 104 37 126 40C136 35 144 31 152 32C158 32 163 35 166 37L196 40L166 41C160 44 152 46 146 46C140 50 130 54 120 55C100 58 78 57 60 54Z"/>
    <circle class="lac__eye" cx="155" cy="36" r="2.2"/>
    <g class="lac__dots">
      <circle cx="84" cy="48" r="2.4"/><circle cx="96" cy="47" r="2.4"/><circle cx="108" cy="47" r="2.4"/>
    </g>
    <path class="lac__leg" d="M108 55L104 66M116 54L114 65"/>
  </g>
  <g class="lac__wing">
    <path class="lac__paper" d="M90 46C84 30 74 16 58 4C66 6 74 9 80 14C82 9 84 6 88 4C90 12 92 18 96 24C100 18 104 14 110 12C108 22 108 32 112 44Z"/>
    <path class="lac__vein" d="M94 42C90 32 84 22 74 12M102 42C100 34 100 26 104 18"/>
  </g>
</svg>`;

/** Gắn chim Lạc vào trang. Trả về { fly(), stop(), get flights() } — dùng cho kiểm thử. */
export function mountLac(root = document.body) {
  const desktop = matchMedia(DESKTOP);
  const reduce = matchMedia(REDUCE);
  let el = null;
  let timer = 0;
  let flights = 0;
  let next = FIRST_MS;

  const allowed = () => desktop.matches && !reduce.matches;

  function ensure() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'lac';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="lac__bob">${BIRD}</div>`;
    el.addEventListener('animationend', (e) => {
      if (e.target === el) el.classList.remove('is-flying');
    });
    root.appendChild(el);
    return el;
  }

  function fly() {
    if (!allowed()) return false;
    const b = ensure();
    // mỗi lần một độ cao khác (phần trên khung hình), bay chếch lên nhẹ
    b.style.setProperty('--lac-y', `${Math.round(9 + Math.random() * 26)}vh`);
    b.classList.remove('is-flying');
    void b.offsetWidth; // chạy lại hoạt ảnh
    b.classList.add('is-flying');
    flights++;
    return true;
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = 0;
    if (!allowed()) return;
    timer = setTimeout(() => {
      // tab đang ẩn thì để dành, khi quay lại mới bay
      if (document.hidden) return void (next = 0);
      fly();
      schedule(EVERY_MS);
    }, ms);
  }

  const restart = () => {
    if (!allowed()) {
      clearTimeout(timer);
      el?.classList.remove('is-flying');
    } else if (!timer) schedule(next);
  };
  desktop.addEventListener('change', restart);
  reduce.addEventListener('change', restart);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && next === 0) {
      next = EVERY_MS;
      fly();
      schedule(EVERY_MS);
    }
  });
  schedule(FIRST_MS);

  return {
    fly,
    stop() {
      clearTimeout(timer);
      timer = 0;
    },
    get flights() {
      return flights;
    },
    get every() {
      return EVERY_MS;
    },
    get element() {
      return el;
    },
  };
}
