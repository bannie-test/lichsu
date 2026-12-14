// Nền cảnh chuyển động cho một vài trang sử đặc biệt: khi mở ghi chú đó, mặt trống đồng phía sau
// đồ thị nhường chỗ cho một bức tranh giấy cắt có chuyển động nhẹ (CSS). Tranh là minh họa,
// có dòng chú thích nói rõ; khi người dùng giảm chuyển động, tranh đứng yên.

const VB = '0 0 1600 1000';

// —— tiện ích vẽ
const f = (n) => +n.toFixed(1);
function star(cx, cy, r, inner = 0.38) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)}`;
  }
  return d + 'Z';
}
// số giả ngẫu nhiên cố định — tranh lần nào cũng giống nhau
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
/** Cờ đỏ sao vàng trên cán: (x, y) là đỉnh cán, w = bề ngang lá cờ. */
function flag(x, y, w, cls = '', delay = 0) {
  const h = w * 0.66;
  return (
    `<path class="sc-pole" d="M${f(x)} ${f(y)}L${f(x)} ${f(y + h * 2.6)}"/>` +
    `<g class="sc-wave ${cls}" style="--d:${delay}s;transform-origin:${f(x)}px ${f(y + h / 2)}px">` +
    `<path class="sc-flag" d="M${f(x)} ${f(y)}L${f(x + w)} ${f(y)}L${f(x + w)} ${f(y + h)}L${f(x)} ${f(y + h)}Z"/>` +
    `<path class="sc-star" d="${star(x + w / 2, y + h / 2, h * 0.32)}"/></g>`
  );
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

// —— Quảng trường Ba Đình, ngày 2/9/1945: Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập
function baDinh() {
  const r = rng(29);
  // đám đông: nhiều hàng người, nón lá, cờ đỏ sao vàng giơ cao
  let crowd = '';
  for (let row = 0; row < 7; row++) {
    const y = 700 + row * 46;
    const s = 0.8 + row * 0.12;
    let g = '';
    for (let x = -20 + (row % 2) * 18; x < 1640; x += 30 * s + r() * 10) {
      const yy = y + r() * 12;
      const tone = ['#6b4a32', '#7d5a3a', '#5b3f2c', '#8a6a4a'][Math.floor(r() * 4)];
      g += `<path fill="${tone}" d="M${f(x - 13 * s)} ${f(yy + 60 * s)}C${f(x - 13 * s)} ${f(yy + 14 * s)} ${f(x - 8 * s)} ${f(yy + 8 * s)} ${f(x)} ${f(yy + 8 * s)}C${f(x + 8 * s)} ${f(yy + 8 * s)} ${f(x + 13 * s)} ${f(yy + 14 * s)} ${f(x + 13 * s)} ${f(yy + 60 * s)}Z"/>`;
      if (r() < 0.45) g += `<path class="sc-hat" d="M${f(x - 15 * s)} ${f(yy + 2 * s)}L${f(x)} ${f(yy - 12 * s)}L${f(x + 15 * s)} ${f(yy + 2 * s)}Z"/>`;
      else g += `<circle class="sc-head" cx="${f(x)}" cy="${f(yy - 2 * s)}" r="${f(8 * s)}"/>`;
      if (r() < 0.16) {
        const fx = x + 6 * s;
        const fy = yy - 70 * s;
        g +=
          `<path class="sc-stick" d="M${f(fx)} ${f(fy)}L${f(fx)} ${f(yy + 6 * s)}"/>` +
          `<g class="sc-wave sc-wave--small" style="--d:${f(r() * 2)}s;transform-origin:${f(fx)}px ${f(fy + 8 * s)}px">` +
          `<path class="sc-flag" d="M${f(fx)} ${f(fy)}h${f(26 * s)}v${f(17 * s)}h${f(-26 * s)}Z"/>` +
          `<path class="sc-star" d="${star(fx + 13 * s, fy + 8.5 * s, 5.5 * s)}"/></g>`;
      }
    }
    crowd += `<g class="sc-sway" style="--d:${f(row * -0.7)}s">${g}</g>`;
  }
  let trees = '';
  for (let i = 0; i < 16; i++) {
    const x = i * 108 + r() * 30;
    const h = 120 + r() * 70;
    trees += `<path class="${i % 2 ? 'sc-tree' : 'sc-tree sc-tree--b'}" d="M${f(x - 60)} 560C${f(x - 70)} ${f(560 - h)} ${f(x + 70)} ${f(560 - h)} ${f(x + 60)} 560Z"/>`;
  }
  let clouds = '';
  for (let i = 0; i < 5; i++) {
    const x = r() * 1600;
    const y = 70 + r() * 200;
    const w = 120 + r() * 120;
    clouds += `<path class="sc-cloud" style="--d:${f(i * -14)}s;--s:${f(60 + r() * 30)}s" d="M${f(x)} ${f(y)}c${f(w * 0.2)} -40 ${f(w * 0.5)} -40 ${f(w * 0.6)} -6c${f(w * 0.2)} -24 ${f(w * 0.5)} -10 ${f(w * 0.4)} 14h${f(-w)}Z"/>`;
  }
  return `
<svg class="scene__svg" viewBox="${VB}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <rect class="sc-day" width="1600" height="1000"/>
  <circle class="sc-sun" cx="1320" cy="150" r="58"/>
  <g class="sc-clouds">${clouds}</g>
  <g>${trees}</g>
  <path class="sc-lawn" d="M0 540L1600 540L1600 1000L0 1000Z"/>
  <!-- lễ đài -->
  <g class="sc-stage">
    <path class="sc-pole sc-pole--tall" d="M420 150L420 560"/>
    <g class="sc-wave sc-wave--big" style="--d:0s;transform-origin:420px 205px">
      <path class="sc-flag" d="M420 150L590 150L590 262L420 262Z"/>
      <path class="sc-star" d="${star(505, 206, 38)}"/>
    </g>
    <path class="sc-platform" d="M320 470L760 470L780 600L300 600Z"/>
    <path class="sc-drape" d="M320 470L760 470L756 500C700 520 640 500 580 518C520 500 460 520 400 500C360 516 330 506 324 500Z"/>
    <path class="sc-step" d="M440 600L640 600L652 640L428 640Z"/>
    <path class="sc-rail" d="M330 470L330 430M760 470L760 430M330 430L760 430"/>
    <!-- người đọc Tuyên ngôn: dáng mảnh, áo ka-ki, tay cầm bản Tuyên ngôn -->
    <g class="sc-speaker">
      <path class="sc-jacket" d="M520 352C534 342 562 342 576 352L586 440L510 440Z"/>
      <path class="sc-trousers" d="M512 440L584 440L582 470L514 470Z"/>
      <circle class="sc-face" cx="548" cy="326" r="20"/>
      <path class="sc-hair" d="M530 318C532 300 566 300 568 318C560 310 538 310 530 318Z"/>
      <path class="sc-beard" d="M542 340C544 354 552 354 554 340Z"/>
      <path class="sc-sheet" d="M574 384L606 378L610 410L578 416Z"/>
    </g>
    <path class="sc-mic" d="M630 470L630 380M622 372h16v14h-16Z"/>
  </g>
  <g class="sc-crowd">${crowd}</g>
</svg>`;
}

export const SCENES = {
  'nam-quoc-son-ha': {
    draw: nhuNguyet,
    tone: 'night',
    caption:
      'Minh họa: Lý Thường Kiệt đọc «Nam quốc sơn hà» bên phòng tuyến sông Như Nguyệt (1077), theo cách hiểu phổ biến — tác giả bài thơ còn chưa thống nhất, xem trong ghi chú.',
  },
  'tuyen-ngon-doc-lap': {
    draw: baDinh,
    tone: 'day',
    caption: 'Minh họa: Quảng trường Ba Đình (Hà Nội), ngày 2/9/1945 — Chủ tịch Hồ Chí Minh đọc bản Tuyên ngôn Độc lập.',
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
      cap.textContent = sc.caption;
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
