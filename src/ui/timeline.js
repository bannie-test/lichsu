// Dải thời gian dưới cùng: các thời kỳ lớn in thành những dải giấy theo đúng thang của bố cục dòng
// thời gian; một hàng mũi chỉ nhỏ đánh dấu năm của từng trang sử (thấy chỗ nào dày, chỗ nào thưa).
// Thanh "Đến năm": kéo, bấm vào dải, hoặc dùng phím — ← → nhảy tới năm của trang sử kế tiếp,
// Page Up / Page Down sang thời kỳ kế tiếp, Home / End về đầu / cuối. Nút phát cho lịch sử "mở ra"
// dần từ thời tiền sử đến 1975; những gì chưa diễn ra trên đồ thị chỉ còn nét in chìm.
import { escapeHtml, formatRange, formatYear } from '../lib/text.js';
import { MAX_YEAR } from '../lib/types.js';
import { yearOf } from '../lib/timescale.js';

const STEPS = 1000;
const DURATION = 36_000; // ms để phát hết trục (thang đã giãn theo mật độ trang sử)
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pct = (p) => `${(p * 100).toFixed(3)}%`;

export function mountTimeline({ track, output, play, scale, store, onChange, announce }) {
  const years = [...new Set(store.nodes.map(yearOf).filter((y) => y != null && y <= MAX_YEAR))].sort((a, b) => a - b);
  const anchors = [...scale.anchors];

  // hàng mũi chỉ: một vạch nhỏ cho mỗi trang sử, vẽ bằng một path SVG duy nhất
  const rug = years.map((y) => `M${(scale.pos(y) * STEPS).toFixed(1)} 0v10`).join('');
  track.innerHTML =
    `<div class="tl__scale">` +
    `<div class="tl__bands" aria-hidden="true">` +
    scale.bands
      .map(
        (b, i) =>
          `<div class="tl__band${i % 2 ? ' tl__band--alt' : ''}" data-band="${b.id}" style="left:${pct(b.p0)};width:${pct(b.p1 - b.p0)}"` +
          ` title="${escapeHtml(b.title)} (${escapeHtml(formatRange(b.start, b.end))})"><span>${escapeHtml(b.short)}</span></div>`,
      )
      .join('') +
    `</div>` +
    `<div class="tl__parallel" aria-hidden="true">` +
    scale.parallel
      .map(
        (b) =>
          `<div class="tl__strip" style="left:${pct(b.p0)};width:${pct(b.p1 - b.p0)}"` +
          ` title="${escapeHtml(b.title)} (${escapeHtml(formatRange(b.start, b.end))}) — song song với các thời kỳ trên"><span>${escapeHtml(b.short)}</span></div>`,
      )
      .join('') +
    `</div>` +
    `<svg class="tl__rug" viewBox="0 0 ${STEPS} 10" preserveAspectRatio="none" aria-hidden="true"><path d="${rug}"/></svg>` +
    `<div class="tl__ticks" aria-hidden="true"></div>` +
    `<div class="tl__future" aria-hidden="true"></div>` +
    `<span class="tl__now num" aria-hidden="true"></span>` +
    `</div>` +
    `<input class="tl__range" id="year-range" type="range" min="0" max="${STEPS}" step="1" value="${STEPS}" aria-label="Đến năm" aria-describedby="year-help" />` +
    `<span class="visually-hidden" id="year-help">Mũi tên trái, phải: năm của trang sử trước, sau. Page Up, Page Down: thời kỳ sau, trước. Home, End: đầu, cuối.</span>`;

  const range = track.querySelector('.tl__range');
  const ticksEl = track.querySelector('.tl__ticks');
  const now = track.querySelector('.tl__now');
  const bands = [...track.querySelectorAll('.tl__band')];
  let current = MAX_YEAR;

  /** Vạch năm theo bề rộng thật của rãnh: nhãn không bao giờ chen vào nhau. */
  function layoutTicks() {
    const w = ticksEl.clientWidth || 1;
    let right = -Infinity;
    const out = [];
    for (const t of scale.ticks(56 / w)) {
      const x = t.p * w;
      const half = (t.label.length * 6.4) / 2;
      if (x - half < right + 8 || x - half < 2 || x + half > w - 2) continue;
      right = x + half;
      out.push(`<span class="tl__tick${t.major ? ' is-major' : ''}" style="left:${pct(t.p)}">${escapeHtml(t.label)}</span>`);
    }
    ticksEl.innerHTML = out.join('');
  }
  new ResizeObserver(layoutTicks).observe(track);
  layoutTicks();

  let say = 0;
  function setYear(y, { fromRange = false, quiet = false } = {}) {
    current = Math.min(MAX_YEAR, Math.max(scale.first, y));
    const p = scale.pos(current);
    if (!fromRange) range.value = String(Math.round(p * STEPS));
    const text = formatYear(current);
    range.setAttribute('aria-valuetext', current >= MAX_YEAR ? 'Năm 1975, toàn bộ lịch sử' : `Năm ${text}`);
    output.textContent = text;
    // ô năm có bề rộng cố định (dải thời gian không co giãn theo chữ): năm dài thì chữ nhỏ lại
    output.classList.toggle('is-long', text.length >= 8 && text.length < 10);
    output.classList.toggle('is-longer', text.length >= 10);
    now.textContent = text;
    now.classList.toggle('is-flip', p > 0.78);
    track.style.setProperty('--at', pct(p));
    track.classList.toggle('is-capped', current < MAX_YEAR);
    for (const [i, b] of bands.entries()) {
      const band = scale.bands[i];
      b.classList.toggle('is-current', current >= band.start && (current < band.end || (i === bands.length - 1 && current <= band.end)));
    }
    onChange?.(current >= MAX_YEAR ? null : current);
    clearTimeout(say);
    if (!quiet) say = setTimeout(() => announce?.(current), 650);
  }

  // —— phát
  let playing = false;
  let frame = 0;
  let timer = 0;
  let last = 0;
  let at = 0;
  const icon = play.querySelector('use');
  function setPlaying(on) {
    playing = on;
    play.setAttribute('aria-pressed', String(on));
    play.setAttribute('aria-label', on ? 'Tạm dừng' : 'Phát lịch sử theo năm');
    icon?.setAttribute('href', on ? '#i-pause' : '#i-play');
  }
  function step(t) {
    at += (t - last) / DURATION;
    last = t;
    if (at >= 1) {
      stop();
      setYear(MAX_YEAR);
      return;
    }
    setYear(scale.year(at), { quiet: true });
    frame = requestAnimationFrame(step);
  }
  function start() {
    if (current >= MAX_YEAR) setYear(scale.first, { quiet: true });
    setPlaying(true);
    if (reduceMotion()) {
      // không hoạt ảnh: nhảy từng thời kỳ một
      timer = setInterval(() => {
        const next = anchors.find((a) => a > current) ?? MAX_YEAR;
        setYear(next, { quiet: next < MAX_YEAR });
        if (next >= MAX_YEAR) stop();
      }, 1400);
      return;
    }
    at = scale.pos(current);
    last = performance.now();
    frame = requestAnimationFrame(step);
  }
  function stop() {
    if (!playing) return;
    cancelAnimationFrame(frame);
    clearInterval(timer);
    setPlaying(false);
    announce?.(current);
  }
  play.addEventListener('click', () => (playing ? stop() : start()));

  // —— kéo / bấm / phím
  range.addEventListener('input', () => {
    stop();
    setYear(scale.year(Number(range.value) / STEPS), { fromRange: true });
  });
  range.addEventListener('pointerdown', stop);
  range.addEventListener('keydown', (e) => {
    const y = current;
    const next = {
      ArrowRight: () => years.find((v) => v > y) ?? MAX_YEAR,
      ArrowUp: () => years.find((v) => v > y) ?? MAX_YEAR,
      ArrowLeft: () => years.findLast((v) => v < y) ?? scale.first,
      ArrowDown: () => years.findLast((v) => v < y) ?? scale.first,
      PageUp: () => anchors.find((a) => a > y) ?? MAX_YEAR,
      PageDown: () => anchors.findLast((a) => a < y) ?? scale.first,
      Home: () => scale.first,
      End: () => MAX_YEAR,
    }[e.key];
    if (!next) return;
    e.preventDefault();
    stop();
    setYear(next());
  });

  setYear(MAX_YEAR, { quiet: true });
  setPlaying(false);

  return {
    setYear,
    get year() {
      return current;
    },
    get playing() {
      return playing;
    },
    play: start,
    stop,
  };
}
