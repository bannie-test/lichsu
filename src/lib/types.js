// Các loại node — dùng chung cho trình dựng dữ liệu và giao diện.
// Màu lấy từ bột màu dân gian (son, hòe, chàm, lá tre, gỉ đồng, sim, sen, sơn then);
// mỗi loại còn có HÌNH DẠNG riêng để không phụ thuộc vào màu (khả năng tiếp cận).
export const TYPES = {
  overview: { label: 'Tổng quan', short: 'Tổng quan', folder: '', color: '#4a2c20', accent: '#e0a93c', shape: 'compass', glyph: 'compass', rank: 0, size: 2.1 },
  period: { label: 'Thời kỳ', short: 'Thời kỳ', folder: 'Thời kỳ', color: '#a8432e', accent: '#e0a93c', shape: 'sun', glyph: 'seal', rank: 1, size: 1.75 },
  dynasty: { label: 'Triều đại – nhà nước', short: 'Triều đại', folder: 'Triều đại', color: '#c48a2e', accent: '#94371f', shape: 'octagon', glyph: 'palace', rank: 2, size: 1.4 },
  ruler: { label: 'Vua chúa – nguyên thủ', short: 'Vua chúa', folder: 'Vua chúa', color: '#e3b54a', accent: '#a8432e', shape: 'scallop', glyph: 'crown', rank: 3, size: 1.12 },
  person: { label: 'Danh nhân', short: 'Danh nhân', folder: 'Danh nhân', color: '#3f5f86', accent: '#e0a93c', shape: 'medal', glyph: 'person', rank: 4, size: 1 },
  event: { label: 'Sự kiện', short: 'Sự kiện', folder: 'Sự kiện', color: '#3e7a78', accent: '#fbf6ea', shape: 'diamond', glyph: 'flag', rank: 5, size: 1 },
  battle: { label: 'Trận đánh – chiến dịch', short: 'Trận đánh', folder: 'Trận đánh', color: '#6e2a1f', accent: '#e0a93c', shape: 'star4', glyph: 'swords', rank: 5, size: 1.05 },
  culture: { label: 'Văn hóa – khảo cổ', short: 'Văn hóa', folder: 'Văn hóa', color: '#66804f', accent: '#e0a93c', shape: 'hexagon', glyph: 'drum', rank: 6, size: 1 },
  work: { label: 'Tác phẩm – văn kiện', short: 'Tác phẩm', folder: 'Tác phẩm', color: '#7a4f6e', accent: '#fbf6ea', shape: 'scroll', glyph: 'brush', rank: 6, size: 0.95 },
  place: { label: 'Địa danh – kinh đô', short: 'Địa danh', folder: 'Địa danh', color: '#c47567', accent: '#4a2c20', shape: 'pin', glyph: 'mountain', rank: 6, size: 0.95 },
};

// Các loại tạo nên “xương sống” của mục lục: thời kỳ → triều đại → vua chúa.
export const BACKBONE = new Set(['overview', 'period', 'dynasty', 'ruler']);

export const TYPE_ORDER = ['overview', 'period', 'dynasty', 'ruler', 'person', 'event', 'battle', 'culture', 'work', 'place'];

// Loại cha hợp lệ cho từng loại — giữ cây phân cấp:
// Thời kỳ → Triều đại → Vua chúa → Danh nhân / Sự kiện / ...
const LEAF_PARENTS = ['period', 'dynasty', 'ruler', 'person', 'event', 'battle', 'culture'];
export const PARENT_RULES = {
  overview: [],
  period: ['overview', 'period'],
  dynasty: ['period'],
  ruler: ['dynasty'],
  person: LEAF_PARENTS,
  event: LEAF_PARENTS,
  battle: LEAF_PARENTS,
  culture: LEAF_PARENTS,
  work: [...LEAF_PARENTS, 'work'],
  place: LEAF_PARENTS,
};

export const MAX_YEAR = 1975;
