// Hình bóng (silhouette) của từng loại mảnh giấy, trong hộp [-1, 1], y hướng xuống.
// Trả về chuỗi path SVG — dùng cho icon SVG (chú giải, mục lục) và Path2D trên canvas.
const f = (n) => +n.toFixed(3);

function polygon(points) {
  return 'M' + points.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
}

function radial(n, rOf, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const r = rOf(i, a);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

const circle = (r = 1, cx = 0, cy = 0) =>
  `M${f(cx + r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx + r)} ${f(cy)}Z`;

export const SHAPES = {
  // la bàn 8 cánh — nút tổng quan
  compass: polygon(radial(16, (i) => (i % 2 ? 0.46 : i % 4 === 0 ? 1.12 : 0.82))),
  // ngôi sao 14 cánh giữa mặt trống đồng Đông Sơn — thời kỳ
  sun: polygon(radial(28, (i) => (i % 2 ? 0.6 : 1.12))),
  // ấn triện vuông — triều đại, nhà nước
  octagon: polygon([
    [-0.86, -0.86],
    [0.86, -0.86],
    [0.86, 0.86],
    [-0.86, 0.86],
  ]),
  // hoa thị 8 múi — vua chúa, nguyên thủ
  scallop: polygon(radial(96, (i, a) => 0.74 + 0.34 * Math.abs(Math.cos(4 * (a + Math.PI / 2))))),
  // tròn — danh nhân
  medal: circle(0.95),
  // hình thoi — sự kiện
  diamond: polygon([
    [0, -1.12],
    [0.98, 0],
    [0, 1.12],
    [-0.98, 0],
  ]),
  // sao 4 cánh — trận đánh
  star4: polygon(radial(8, (i) => (i % 2 ? 0.5 : 1.15))),
  // lục giác — văn hóa
  hexagon: polygon(radial(6, () => 1.0, 0)),
  // cuộn giấy có hai đầu cuộn — tác phẩm, văn kiện
  scroll:
    'M-0.83 -0.82Q-0.66 -0.82 -0.66 -0.6L0.66 -0.6Q0.66 -0.82 0.83 -0.82Q1 -0.82 1 -0.64L1 0.64Q1 0.82 0.83 0.82' +
    'Q0.66 0.82 0.66 0.6L-0.66 0.6Q-0.66 0.82 -0.83 0.82Q-1 0.82 -1 0.64L-1 -0.64Q-1 -0.82 -0.83 -0.82Z',
  // ghim bản đồ — địa danh
  pin: 'M0 1.12C-0.18 0.72 -0.82 0.24 -0.82 -0.24A0.82 0.82 0 1 1 0.82 -0.24C0.82 0.24 0.18 0.72 0 1.12Z',
};
