// Gom các điểm đứng quá gần nhau trên màn hình thành một cụm (đếm số) — tham lam theo thứ tự ưu
// tiên: điểm quan trọng hơn làm tâm cụm, điểm sau nhập vào cụm gần nhất trong bán kính `radius`.
// Không phụ thuộc DOM để kiểm thử được.

/**
 * @param points  [{ x, y, ...}] đã sắp theo ưu tiên giảm dần
 * @param radius  khoảng cách (px) dưới mức này thì gom
 * @returns [{ x, y, members: [point…] }] — toạ độ cụm là toạ độ của điểm đầu tiên (ổn định khi zoom)
 */
export function clusterPoints(points, radius) {
  const r2 = radius * radius;
  const clusters = [];
  for (const p of points) {
    let best = null;
    let bestD = r2;
    for (const c of clusters) {
      const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
      if (d <= bestD) {
        best = c;
        bestD = d;
      }
    }
    if (best) best.members.push(p);
    else clusters.push({ x: p.x, y: p.y, members: [p] });
  }
  return clusters;
}

/**
 * Điểm nằm ngoài khung nhìn → vị trí "mũi tên chỉ hướng" trên mép khung (lùi vào `inset` px),
 * dọc theo tia từ tâm khung tới điểm. Trả về null nếu điểm ở trong khung.
 */
export function edgePoint(x, y, w, h, inset = 20) {
  if (x >= 0 && x <= w && y >= 0 && y <= h) return null;
  const cx = w / 2;
  const cy = h / 2;
  const dx = x - cx;
  const dy = y - cy;
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return { x: cx + dx * t, y: cy + dy * t, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** Đẩy các nhãn (theo trục y) cho khỏi chồng nhau: mỗi mục { y, h } — giữ thứ tự, dịch xuống. */
export function spreadVertically(items, gap = 2) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  let bottom = -Infinity;
  for (const it of sorted) {
    if (it.y < bottom + gap) it.y = bottom + gap;
    bottom = it.y + it.h;
  }
  return sorted;
}
