// Nền tranh / ảnh tĩnh cho một vài trang sử đặc biệt: khi mở ghi chú đó, mặt trống đồng phía sau
// đồ thị nhường chỗ cho tranh minh họa giấy cắt (Nam quốc sơn hà) hoặc ảnh tư liệu thật
// (Tuyên ngôn Độc lập). Dòng chú thích nói rõ đâu là minh họa, đâu là ảnh thật và nguồn ảnh.

const VB = '0 0 1600 1000';

// —— tiện ích vẽ
const f = (n) => +n.toFixed(1);
// số giả ngẫu nhiên cố định — tranh lần nào cũng giống nhau
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
// —— Như Nguyệt, đêm 1077: Lý Thường Kiệt cầm tờ thơ đọc bên bờ sông (theo cách hiểu phổ biến)
const POEM = ['南國山河南帝居', '截然定分在天書', '如何逆虜來侵犯', '汝等行看取敗虛'];

function nhuNguyet() {
  const r = rng(7);
  let stars = '';
  for (let i = 0; i < 46; i++)
    stars += `<circle class="sc-twinkle" style="--d:${f(r() * 4)}s" cx="${f(r() * 1600)}" cy="${f(r() * 380)}" r="${f(1 + r() * 1.8)}"/>`;
  // bốn cột chữ, đọc từ phải sang trái, hiện dần từng cột
  let cols = '';
  POEM.forEach((line, c) => {
    const x = 697 - c * 22;
    [...line].forEach((ch, i) => {
      cols += `<text class="sc-han" style="--d:${f(0.6 + c * 1.1 + i * 0.12)}s" x="${x}" y="${f(456 + i * 24)}">${ch}</text>`;
    });
  });
  // quân sĩ phía sau: hàng giáo và cờ hiệu
  let troops = '';
  for (let i = 0; i < 9; i++) {
    const x = 70 + i * 34 + (i % 2) * 10;
    const y = 560 + (i % 3) * 14;
    troops +=
      `<path class="sc-spear" d="M${x} ${y}L${x + 6} ${y - 210}"/>` +
      `<path class="sc-tip" d="M${x + 6} ${y - 226}L${x + 11} ${y - 206}L${x + 1} ${y - 208}Z"/>` +
      `<path class="sc-troop" d="M${x - 22} ${y + 150}C${x - 22} ${y + 40} ${x - 14} ${y + 20} ${x} ${y + 18}C${x + 14} ${y + 20} ${x + 22} ${y + 40} ${x + 22} ${y + 150}Z"/>` +
      `<circle class="sc-troop" cx="${x}" cy="${y + 4}" r="14"/>`;
  }
  const banners = [0, 1, 2]
    .map((i) => {
      const x = 110 + i * 110;
      const y = 300 + (i % 2) * 26;
      return (
        `<path class="sc-pole sc-pole--dark" d="M${x} ${y}L${x} ${y + 330}"/>` +
        `<g class="sc-wave" style="--d:${i * 0.4}s;transform-origin:${x}px ${y + 40}px">` +
        `<path class="sc-banner" d="M${x} ${y}L${x + 78} ${y + 8}L${x + 66} ${y + 42}L${x + 80} ${y + 80}L${x} ${y + 86}Z"/></g>`
      );
    })
    .join('');
  let waves = '';
  for (let i = 0; i < 7; i++) {
    const y = 700 + i * 44;
    let d = `M-200 ${y}`;
    for (let x = -200; x < 1900; x += 120) d += `q30 -${12 + (i % 3) * 3} 60 0t60 0`;
    waves += `<path class="sc-wave-line" style="--d:${f(i * -1.3)}s;--s:${9 + (i % 3) * 3}s" d="${d}"/>`;
  }
  return `
<svg class="scene__svg" viewBox="${VB}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="sc-moon-glow"><stop offset="0" stop-color="#efe2c6" stop-opacity=".55"/><stop offset="1" stop-color="#efe2c6" stop-opacity="0"/></radialGradient>
    <radialGradient id="sc-torch-glow"><stop offset="0" stop-color="#e0a93c" stop-opacity=".7"/><stop offset="1" stop-color="#e0a93c" stop-opacity="0"/></radialGradient>
  </defs>
  <rect class="sc-night" width="1600" height="1000"/>
  <g class="sc-stars">${stars}</g>
  <circle cx="1210" cy="170" r="190" fill="url(#sc-moon-glow)"/>
  <circle class="sc-moon" cx="1210" cy="170" r="64"/>
  <path class="sc-ridge-far" d="M0 470L120 400L260 440L420 360L560 430L720 380L900 450L1060 370L1240 430L1420 380L1600 440L1600 1000L0 1000Z"/>
  <path class="sc-ridge" d="M0 540L180 480L360 530L540 470L760 540L980 490L1200 540L1400 500L1600 530L1600 1000L0 1000Z"/>
  <!-- đền thờ thần sông bên kia bờ -->
  <g class="sc-temple">
    <path class="sc-roof" d="M1010 470Q1060 462 1080 430L1300 430Q1320 462 1370 470L1350 482L1030 482Z"/>
    <path class="sc-roof" d="M1080 428Q1110 420 1120 398L1260 398Q1270 420 1300 428Z"/>
    <path class="sc-wall" d="M1050 482L1330 482L1330 588L1050 588Z"/>
    <path class="sc-door" d="M1162 512L1218 512L1218 588L1162 588Z"/>
    <circle class="sc-lamp" cx="1190" cy="540" r="10"/>
  </g>
  <path class="sc-bank-far" d="M820 600C1000 580 1300 590 1600 584L1600 640L820 640Z"/>
  <!-- sông Như Nguyệt -->
  <rect class="sc-river" x="0" y="620" width="1600" height="380"/>
  <g class="sc-waves">${waves}</g>
  <!-- bờ bên này: quân sĩ, cờ hiệu, đuốc -->
  <path class="sc-bank" d="M0 560C200 548 420 560 640 600C760 624 840 700 860 1000L0 1000Z"/>
  ${banners}
  <g class="sc-troops">${troops}</g>
  <g class="sc-torch">
    <circle cx="820" cy="456" r="120" fill="url(#sc-torch-glow)" class="sc-flicker"/>
    <path class="sc-pole sc-pole--dark" d="M820 470L812 640"/>
    <path class="sc-flame sc-flicker" d="M820 470C800 450 806 428 820 404C834 428 842 450 820 470Z"/>
  </g>
  <!-- Lý Thường Kiệt: mũ trụ, áo giáp, áo bào son viền vàng, áo choàng bay -->
  <g class="sc-hero">
    <path class="sc-cape" d="M500 430C470 470 452 560 440 660C470 650 500 660 520 676C522 600 528 520 540 450Z"/>
    <path class="sc-robe" d="M508 420C530 404 576 404 598 420L620 520L640 700L470 700L488 520Z"/>
    <path class="sc-armor" d="M516 428C536 418 572 418 592 428L600 520L508 520Z"/>
    <path class="sc-trim" d="M508 520L600 520L604 534L504 534Z"/>
    <path class="sc-trim" d="M548 534L556 534L560 700L544 700Z"/>
    <path class="sc-boot" d="M500 700L540 700L540 716L494 716Z"/>
    <path class="sc-boot" d="M566 700L606 700L612 716L566 716Z"/>
    <circle class="sc-face" cx="554" cy="388" r="24"/>
    <path class="sc-helmet" d="M526 390C526 356 582 356 582 390L590 392L520 392Z"/>
    <path class="sc-plume" d="M554 362C548 340 556 322 570 312C566 330 566 346 560 364Z"/>
    <path class="sc-beard" d="M544 404C548 420 560 420 564 404Z"/>
    <!-- tay cầm hai đầu tờ thơ -->
    <path class="sc-arm" d="M590 440C612 452 628 450 640 440L644 452C628 466 606 466 586 456Z"/>
  </g>
  <g class="sc-scroll">
    <path class="sc-paper" d="M618 426L716 426L716 632L618 632Z"/>
    <rect class="sc-rod" x="610" y="418" width="114" height="10" rx="5"/>
    <rect class="sc-rod" x="610" y="630" width="114" height="10" rx="5"/>
    ${cols}
  </g>
  <!-- tiếng đọc vang ra -->
  <g class="sc-voice">
    <path style="--d:0s" d="M740 470Q770 530 740 590"/>
    <path style="--d:.8s" d="M770 450Q812 530 770 610"/>
    <path style="--d:1.6s" d="M800 430Q852 530 800 630"/>
  </g>
</svg>`;
}

// —— Quảng trường Ba Đình, ngày 2/9/1945: ảnh tư liệu thật (TTXVN), chỉnh sang tông giấy nâu
const BA_DINH_PHOTO = {
  src: 'scenes/ba-dinh-2-9-1945.jpg',
  href: 'https://nvsk.vnanet.vn/photo-quang-truong-ba-dinh-trong-thoi-khac-lich-su-1-110098.vna',
};
function baDinh() {
  return `<img class="scene__photo" src="${BA_DINH_PHOTO.src}" alt="" decoding="async">`;
}

export const SCENES = {
  'nam-quoc-son-ha': {
    draw: nhuNguyet,
    tone: 'night',
    caption:
      'Tranh minh họa: Lý Thường Kiệt đọc «Nam quốc sơn hà» bên phòng tuyến sông Như Nguyệt (1077), theo cách hiểu phổ biến — tác giả bài thơ còn chưa thống nhất, xem trong ghi chú.',
  },
  'tuyen-ngon-doc-lap': {
    draw: baDinh,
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
  // màn hẹp (điện thoại, tấm ghi chú che nửa dưới): thu tranh vừa bề ngang, đặt sát mép trên
  // (phần nhìn thấy được) cho thấy cả nhân vật chính, thay vì cắt lấy phần giữa
  const narrow = matchMedia('(max-width: 860px)');
  const fit = (el) =>
    el.querySelector('svg')?.setAttribute('preserveAspectRatio', narrow.matches ? 'xMidYMin meet' : 'xMidYMid slice');
  narrow.addEventListener('change', () => cache.forEach(fit));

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
      fit(el);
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
