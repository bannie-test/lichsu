// Bộ sinh số ngẫu nhiên có hạt giống (mulberry32).
// Mọi chi tiết "thủ công" (sợi giấy, mép xé, nét mực rung) đều lấy từ đây
// để giống hệt nhau giữa các lần vẽ — không nhấp nháy, chụp ảnh tái lập được.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Băm chuỗi FNV-1a 32 bit → hạt giống ổn định cho từng node / từng cạnh.
export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Nhiễu giá trị 1 chiều (value noise) mượt, dùng cho mép xé.
export function noise1D(random, segments) {
  const pts = Array.from({ length: segments + 1 }, () => random() * 2 - 1);
  return (t) => {
    const x = Math.min(Math.max(t, 0), 1) * segments;
    const i = Math.min(Math.floor(x), segments - 1);
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    return pts[i] * (1 - s) + pts[i + 1] * s;
  };
}
