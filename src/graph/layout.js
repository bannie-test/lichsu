// Bố cục "mặt trống đồng": nút Tổng quan ở tâm, các thời kỳ toả ra như những cánh sao
// theo chiều kim đồng hồ, bắt đầu từ hướng 12 giờ (thời tiền sử) và khép lại ở năm 1975.
// Mỗi node được gán một quạt góc (tỉ lệ với số ghi chú trong nhánh của nó) và một vòng
// bán kính theo độ sâu — đó là vị trí "đích" để mô phỏng lực kéo nhẹ về; lực đẩy giữa các
// node và lực lò xo của cạnh vẫn quyết định hình dạng cuối cùng như đồ thị Obsidian.

const TAU = Math.PI * 2;
export const START_ANGLE = -Math.PI / 2;

/** Bán kính vòng thứ `depth` (vòng 1 = các thời kỳ lớn). */
export function ringRadius(depth, ring) {
  return depth <= 0 ? 0 : ring * (1 + (depth - 1) * 0.6);
}

/**
 * @param store   kho dữ liệu (children đã sắp theo thời gian, subtreeSize)
 * @param ring    bán kính vòng thời kỳ
 * @param aspect  tỉ lệ ngang/dọc của mặt trống: > 1 thì bầu dục nằm ngang để dùng hết khung
 *                bản đồ rộng; diện tích được giữ nguyên (rx·ry = r²) nên độ dày đặc không đổi
 * @returns Map id → { x, y, angle, r, a0, a1 }
 */
export function radialTargets(store, { ring = 200, pad = 0.035, aspect = 1 } = {}) {
  const out = new Map();
  if (!store.root) return out;
  const sx = Math.sqrt(aspect);
  const sy = 1 / sx;
  const weight = (n) => Math.pow(1 + store.subtreeSize(n.id), 0.6);

  const visit = (n, a0, a1, depth) => {
    const angle = (a0 + a1) / 2;
    const r = ringRadius(depth, ring);
    out.set(n.id, { x: Math.cos(angle) * r * sx, y: Math.sin(angle) * r * sy, angle, r, a0, a1 });
    const kids = store.children.get(n.id) || [];
    if (!kids.length) return;
    let ws = kids.map(weight);
    let total = ws.reduce((s, w) => s + w, 0);
    if (depth === 0) {
      // vòng thời kỳ: pha 35% chia đều để thời kỳ ít ghi chú vẫn có đủ chỗ cho nhãn
      ws = ws.map((w) => 0.65 * (w / total) + 0.35 / kids.length);
      total = 1;
    }
    // khe hở nhỏ giữa các nhánh anh em để quạt góc không dính vào nhau
    const gap = depth === 0 ? pad : Math.min(pad * 0.5, ((a1 - a0) / kids.length) * 0.15);
    let a = a0;
    kids.forEach((k, i) => {
      const span = ((a1 - a0) * ws[i]) / total;
      visit(k, a + gap / 2, a + span - gap / 2, depth + 1);
      a += span;
    });
  };

  visit(store.root, START_ANGLE, START_ANGLE + TAU, 0);
  return out;
}
