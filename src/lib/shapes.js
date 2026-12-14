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
  sun: polygon(radial(28, (i) => (i % 2 ? 0.8 : 1.14))),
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
  // sao 8 cánh tù — trận đánh (đủ rộng để in hình hai thanh kiếm)
  star4: polygon(radial(16, (i) => (i % 2 ? 0.74 : 1.14), -Math.PI / 2 + Math.PI / 8)),
  // lục giác — văn hóa
  hexagon: polygon(radial(6, () => 1.0, 0)),
  // cuộn giấy có hai đầu cuộn — tác phẩm, văn kiện
  scroll:
    'M-0.83 -0.82Q-0.66 -0.82 -0.66 -0.6L0.66 -0.6Q0.66 -0.82 0.83 -0.82Q1 -0.82 1 -0.64L1 0.64Q1 0.82 0.83 0.82' +
    'Q0.66 0.82 0.66 0.6L-0.66 0.6Q-0.66 0.82 -0.83 0.82Q-1 0.82 -1 0.64L-1 -0.64Q-1 -0.82 -0.83 -0.82Z',
  // ghim bản đồ — địa danh
  pin: 'M0 1.12C-0.18 0.72 -0.82 0.24 -0.82 -0.24A0.82 0.82 0 1 1 0.82 -0.24C0.82 0.24 0.18 0.72 0 1.12Z',
};

// —— Hình tượng phân loại (pictogram) in chồng lên mảnh giấy: nhìn là biết loại node.
// Cũng trong hộp [-1, 1]; `rule` = quy tắc tô (evenodd để khoét lỗ), `s` / `dy` = cỡ và độ lệch
// khi đặt lên mảnh giấy của loại đó.
function turned(points, deg) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return points.map(([x, y]) => [x * c - y * s, x * s + y * c]);
}
// một thanh kiếm dựng đứng: mũi, lưỡi, đốc chắn, chuôi, núm chuôi
const SWORD = [
  [0, -1.08],
  [0.1, -0.9],
  [0.1, 0.34],
  [0.32, 0.34],
  [0.32, 0.46],
  [0.08, 0.46],
  [0.08, 0.78],
  [0.14, 0.78],
  [0.14, 0.92],
  [-0.14, 0.92],
  [-0.14, 0.78],
  [-0.08, 0.78],
  [-0.08, 0.46],
  [-0.32, 0.46],
  [-0.32, 0.34],
  [-0.1, 0.34],
  [-0.1, -0.9],
];

export const GLYPHS = {
  // la bàn: ngôi sao 4 cánh nhỏ — tổng quan
  compass: { d: polygon(radial(8, (i) => (i % 2 ? 0.3 : 1))), s: 0.52 },
  // con ấn: núm tròn, cổ ấn, thân ấn, mặt ấn khắc chữ (lỗ vuông) — thời kỳ
  seal: {
    d:
      circle(0.25, 0, -0.66) +
      'M-0.13 -0.46L0.13 -0.46L0.16 -0.16L-0.16 -0.16Z' +
      'M-0.66 -0.16L0.66 -0.16L0.78 0.74L-0.78 0.74Z' +
      'M-0.3 0.12L0.3 0.12L0.3 0.5L-0.3 0.5Z',
    rule: 'evenodd',
    s: 0.74,
    dy: 0.02,
  },
  // mái đình hai tầng, đầu đao cong vút, cửa giữa — triều đại, nhà nước
  palace: {
    d:
      'M-0.55 -0.5Q-0.34 -0.56 -0.24 -0.86L0.24 -0.86Q0.34 -0.56 0.55 -0.5Z' +
      'M-1 -0.06Q-0.62 -0.12 -0.46 -0.48L0.46 -0.48Q0.62 -0.12 1 -0.06L1 0.04L-1 0.04Z' +
      'M-0.72 0.12L0.72 0.12L0.72 0.8L-0.72 0.8Z' +
      'M-0.22 0.34L0.22 0.34L0.22 0.8L-0.22 0.8Z',
    rule: 'evenodd',
    s: 0.56,
  },
  // mũ miện ba đỉnh có dải chân — vua chúa
  crown: {
    d:
      'M-0.8 0.38L-0.9 -0.5L-0.42 -0.08L0 -0.72L0.42 -0.08L0.9 -0.5L0.8 0.38Z' +
      'M-0.8 0.5L0.8 0.5L0.8 0.74L-0.8 0.74Z' +
      circle(0.13, -0.9, -0.62) +
      circle(0.13, 0, -0.86) +
      circle(0.13, 0.9, -0.62),
    s: 0.52,
    dy: 0.04,
  },
  // tượng bán thân: đầu + vai — danh nhân
  person: {
    d: circle(0.34, 0, -0.42) + 'M-0.7 0.86C-0.7 0.24 -0.36 0 0 0C0.36 0 0.7 0.24 0.7 0.86Z',
    s: 0.62,
    dy: -0.02,
  },
  // lá cờ bay trên cán — sự kiện
  flag: {
    d:
      'M-0.66 -0.9L-0.52 -0.9L-0.52 0.92L-0.66 0.92Z' +
      'M-0.52 -0.84C-0.12 -1 0.14 -0.62 0.8 -0.78L0.8 0.04C0.14 0.2 -0.12 -0.18 -0.52 -0.02Z',
    s: 0.5,
    dy: 0.02,
  },
  // hai thanh kiếm bắt chéo — trận đánh
  swords: { d: polygon(turned(SWORD, 45)) + polygon(turned(SWORD, -45)), s: 0.66 },
  // trống đồng nhìn nghiêng: mặt trống, tang phình, lưng thắt, chân choãi; một vành hoa văn — văn hóa
  drum: {
    d:
      'M-0.8 -0.62L0.8 -0.62C0.94 -0.46 0.9 -0.2 0.66 0C0.54 0.12 0.54 0.32 0.76 0.72L-0.76 0.72' +
      'C-0.54 0.32 -0.54 0.12 -0.66 0C-0.9 -0.2 -0.94 -0.46 -0.8 -0.62Z' +
      'M-0.76 -0.42L0.76 -0.42L0.72 -0.3L-0.72 -0.3Z' +
      'M-0.5 0.36L0.5 0.36L0.52 0.46L-0.52 0.46Z',
    rule: 'evenodd',
    s: 0.66,
  },
  // bút lông nghiêng — tác phẩm, văn kiện
  brush: {
    d:
      polygon(
        turned(
          [
            [-0.1, -1],
            [0.1, -1],
            [0.1, 0.18],
            [-0.1, 0.18],
          ],
          40,
        ),
      ) +
      polygon(
        turned(
          [
            [-0.17, 0.22],
            [0.17, 0.22],
            [0.16, 0.6],
            [0, 1.05],
            [-0.16, 0.6],
          ],
          40,
        ),
      ),
    s: 0.5,
  },
  // núi đôi — địa danh (đặt trong đầu ghim)
  mountain: { d: 'M-0.95 0.62L-0.36 -0.34L-0.06 0.12L0.32 -0.62L0.95 0.62Z', s: 0.44, dy: -0.28 },
};
