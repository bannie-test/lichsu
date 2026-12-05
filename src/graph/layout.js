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

// —————————————————————————— bố cục "Dòng thời gian"

/** Các làn ngang, từ trên xuống: khung xương lịch sử trên cùng, rồi người, việc, văn hoá. */
export const LANES = [
  { key: 'period', label: 'Thời kỳ', types: ['period'] },
  { key: 'dynasty', label: 'Triều đại – nhà nước', types: ['dynasty'] },
  { key: 'ruler', label: 'Vua chúa – nguyên thủ', types: ['ruler'] },
  { key: 'person', label: 'Danh nhân', types: ['person'] },
  { key: 'event', label: 'Sự kiện – trận đánh', types: ['event', 'battle'] },
  { key: 'culture', label: 'Văn hóa – tác phẩm – địa danh', types: ['culture', 'work', 'place'] },
];

const yearOfNode = (n) => n.start ?? n.year ?? null;

/**
 * Bố cục "Dòng thời gian": mỗi nhóm loại một làn ngang; node có khoảng thời gian (thời kỳ, triều
 * đại, triều vua…) là một dải giấy từ năm bắt đầu tới năm kết thúc, mảnh giấy của node nằm giữa
 * dải; node chỉ có một năm thì nằm đúng năm đó. Trong một làn, node được xếp vào các hàng con —
 * xếp lịch kiểu Gantt, tham lam theo mép trái — với hai điều kiện: các dải giấy trong một hàng
 * không chồng nhau (được phép nối đuôi nhau như một dải kế vị), và các mảnh giấy không đè lên
 * nhau. Nhờ vậy các đời vua nối nhau nằm chung một hàng, còn những gì song song (vua Lê – chúa
 * Trịnh – chúa Nguyễn) tách thành hàng riêng. Nhãn không giữ chỗ (node một năm được chừa một
 * phần nhỏ): khi vẽ, nhãn tự tránh nhau — lật lên trên node, hoặc chờ phóng gần hơn mới hiện.
 * @param scale  thang thời gian (createTimeScale)
 * @param size   (n) → { r, font } — bán kính và cỡ chữ của node (đơn vị thế giới)
 * @returns { targets: Map id → { x, y, span, outside? }, lanes: [{ key, label, y0, y1, rows }], width, y0, y1 }
 */
export function timeTargets(nodes, scale, { width = 3000, size = () => ({ r: 8, font: 11 }), laneGap = 36 } = {}) {
  const targets = new Map();
  const xOf = (y) => (scale.pos(y) - 0.5) * width;
  const lanes = [];
  let cursor = 0;
  for (const lane of LANES) {
    const items = nodes
      .filter((n) => lane.types.includes(n.type) && yearOfNode(n) != null)
      .map((n) => {
        const { r, font } = size(n);
        const a = xOf(yearOfNode(n));
        const span = n.end != null && n.end > yearOfNode(n) ? xOf(n.end) - a : 0;
        const x = a + span / 2;
        // mảnh giấy (kèm một phần nhãn nếu là node một năm) và dải giấy chiếm chỗ riêng
        const half = Math.max(r + 2, span ? 0 : (Math.min(font * 12, font * 0.5 * n.title.length) / 2) * 0.35);
        return { n, r, font, x, span, a, b: a + span, d0: x - half, d1: x + half };
      })
      .sort((p, q) => Math.min(p.a, p.d0) - Math.min(q.a, q.d0) || p.x - q.x);
    if (!items.length) continue;
    const rMax = Math.max(...items.map((it) => it.r));
    const rowH = 2 * rMax + Math.max(...items.map((it) => it.font)) * 2.3 + 8;
    const rows = []; // mỗi hàng: mép phải của dải và của mảnh giấy cuối cùng
    for (const it of items) {
      let row = rows.findIndex((w) => w.bar <= it.a + 0.01 && w.dot <= it.d0);
      if (row < 0) row = rows.push({ bar: -Infinity, dot: -Infinity }) - 1;
      rows[row].bar = Math.max(rows[row].bar, it.b);
      rows[row].dot = Math.max(rows[row].dot, it.d1);
      it.row = row;
    }
    const ends = rows;
    for (const it of items) targets.set(it.n.id, { x: it.x, y: cursor + it.row * rowH + rMax + 4, span: it.span });
    lanes.push({ key: lane.key, label: lane.label, y0: cursor, y1: cursor + ends.length * rowH, rows: ends.length });
    cursor += ends.length * rowH + laneGap;
  }
  // căn giữa theo chiều dọc quanh y = 0
  const shift = -(cursor - laneGap) / 2;
  for (const t of targets.values()) t.y += shift;
  for (const l of lanes) {
    l.y0 += shift;
    l.y1 += shift;
  }
  // node không có năm (tổng quan): đặt ngoài mép trái trục, ngang làn đầu tiên
  for (const n of nodes) {
    if (!targets.has(n.id)) targets.set(n.id, { x: -width / 2 - 140, y: lanes[0] ? lanes[0].y0 + 30 : 0, span: 0, outside: true });
  }
  return { targets, lanes, width, y0: lanes[0]?.y0 ?? 0, y1: lanes.at(-1)?.y1 ?? 0 };
}
