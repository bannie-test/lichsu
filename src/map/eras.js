// Cấu hình bản đồ cho từng thời kỳ: khung nhìn, tên nước – vùng theo đúng thời đó, các đường và
// mốc vẽ thêm (ranh giới, mốc mở cõi, đường hành quân), những địa điểm "bối cảnh" mượn từ thời
// kỳ khác (kinh đô, căn cứ). Mọi vị trí ở đây là ƯỚC LƯỢNG để người xem định hướng — không phải
// bản đồ biên giới chính xác. Toạ độ điểm: [vĩ độ, kinh độ]; khung nhìn: [kinh tây, vĩ nam, kinh
// đông, vĩ bắc].
//
// Thời kỳ con (vd. "Bắc thuộc lần thứ ba") kế thừa cấu hình của thời kỳ cha; trường nào khai báo
// ở thời kỳ con thì thay trường đó.

const VIEW = {
  all: [101.6, 8.2, 110.4, 23.6], // toàn bộ đất liền Việt Nam
  north: [102.6, 18.0, 108.2, 23.3], // Bắc Bộ và bắc Trung Bộ
};

// —————————————————————————— nguồn cho các lớp vẽ thêm

const SRC = {
  tt:
    '<i><a href="#/n/dai-viet-su-ky-toan-thu" data-id="dai-viet-su-ky-toan-thu">Đại Việt sử ký toàn thư</a></i> — Ngô Sĩ Liên và các sử thần triều Lê, ' +
    'bản Nội các quan bản (1697), Viện Khoa học xã hội Việt Nam dịch, NXB Khoa học xã hội, Hà Nội, 1998',
  dntl: '<i>Đại Nam thực lục</i> — Quốc sử quán triều Nguyễn, Viện Sử học dịch, 10 tập, NXB Giáo dục, Hà Nội, 2002 – 2007',
  lsvn: 'Viện Sử học, <i>Lịch sử Việt Nam</i>, 15 tập, NXB Khoa học xã hội, Hà Nội, 2013 – 2017',
  sgk8:
    'Bộ Giáo dục và Đào tạo, <i>Lịch sử và Địa lí 8</i> (bộ Chân trời sáng tạo), bài «Quá trình khai phá vùng đất phía Nam ' +
    'từ thế kỉ XVI đến thế kỉ XVIII», NXB Giáo dục Việt Nam',
  hlntc: 'Ngô gia văn phái, <i>Hoàng Lê nhất thống chí</i>, hồi thứ mười bốn',
  geneva:
    'Hiệp định đình chỉ chiến sự ở Việt Nam (Giơ-ne-vơ, 20/7/1954), Điều 1: giới tuyến quân sự tạm thời — xem ' +
    '<a href="#/n/hiep-dinh-geneve-1954" data-id="hiep-dinh-geneve-1954">Hiệp định Giơ-ne-vơ 1954</a>',
};

// —————————————————————————— lớp dùng chung cho mọi thời kỳ

/** Tên biển, vịnh — luôn hiện. */
export const BASE_LABELS = [
  { text: 'Biển Đông', at: [13.6, 111.2], kind: 'sea' },
  { text: 'Vịnh Bắc Bộ', at: [20.15, 107.35], kind: 'bay' },
  { text: 'Vịnh Thái Lan', at: [9.75, 102.15], kind: 'bay' },
];

/**
 * Hai quần đảo thuộc chủ quyền Việt Nam: đường viền nét đứt + tên. Một vài đảo nhỏ không có trong
 * dữ liệu đất liền 1:10 triệu được chấm thêm (`dots`).
 */
export const ARCHIPELAGOS = [
  { id: 'hoang-sa', text: 'Quần đảo Hoàng Sa', center: [16.4, 112.05], radius: [1.05, 0.8], dots: [] },
  { id: 'truong-sa', text: 'Quần đảo Trường Sa', center: [9.75, 113.85], radius: [2.55, 2.2], dots: [[8.645, 111.92]] },
];

/**
 * Vùng xa ngoài khung nền (châu Âu, Nhật Bản): dấu ở đó hiện thành mũi tên trên mép bản đồ, ghi
 * tên vùng. Khung: [kinh tây, vĩ nam, kinh đông, vĩ bắc].
 */
export const FAR_REGIONS = [
  { name: 'châu Âu', box: [-12, 34, 32, 62] },
  { name: 'Nhật Bản', box: [128, 30, 146, 46] },
];

/** Tên vùng xa chứa toạ độ [vĩ độ, kinh độ], hoặc null. */
export function farRegion([lat, lon]) {
  return FAR_REGIONS.find(({ box: [w, s, e, n] }) => lon >= w && lon <= e && lat >= s && lat <= n)?.name ?? null;
}

/** Chú thích chung — in dưới mọi bản đồ. */
export const MAP_NOTES = [
  'Mỗi dấu là vị trí <b>tương đối, ước lượng</b> của một ghi chú, lấy từ dòng nơi chốn (quê quán, kinh đô, địa điểm) của ghi chú đó.',
  'Đường nét đứt mảnh là <b>biên giới trên đất liền hiện nay</b>, chỉ để định hướng — không phải biên giới của thời kỳ đang xem.',
  'Quần đảo Hoàng Sa và quần đảo Trường Sa là lãnh thổ thuộc chủ quyền của Việt Nam.',
  'Địa danh hành chính trong dòng nơi chốn ghi theo tên huyện, tỉnh quen dùng <b>trước đợt sắp xếp đơn vị hành chính năm 2025</b>, cho dễ đối chiếu với sách sử và tài liệu đã xuất bản.',
  'Nền bản đồ: Natural Earth (phạm vi công cộng) — đất liền tỉ lệ 1:10 triệu, sông hồ và biên giới tỉ lệ 1:50 triệu.',
];

// —————————————————————————— mốc mở cõi phương Nam (dùng ở nhiều thời kỳ)

const M = {
  1069: { year: 1069, at: [16.9, 107.18], text: 'Địa Lý, Ma Linh, Bố Chính' },
  1306: { year: 1306, at: [16.2, 108.13], text: 'châu Ô, châu Lý' },
  1402: { year: 1402, at: [14.65, 109.05], text: 'Chiêm Động, Cổ Lũy' },
  1471: { year: 1471, at: [12.9, 109.38], text: 'đến núi Thạch Bi' },
  1611: { year: 1611, at: [13.09, 109.3], text: 'lập phủ Phú Yên' },
  1653: { year: 1653, at: [11.56, 109.0], text: 'đến sông Phan Rang' },
  1697: { year: 1697, at: [10.93, 108.1], text: 'lập phủ Bình Thuận' },
  1698: { year: 1698, at: [10.78, 106.7], text: 'lập phủ Gia Định' },
  1708: { year: 1708, at: [10.38, 104.49], text: 'Hà Tiên quy thuộc', side: 'left' },
  1757: { year: 1757, at: [10.7, 105.12], text: 'Tầm Phong Long (Châu Đốc, Sa Đéc)' },
};
const milestones = (...years) => years.map((y) => M[y]);
const SRC_MILESTONES = [SRC.tt, SRC.dntl, SRC.sgk8];

const RIVER_HONG = { text: 'sông Hồng', at: [22.05, 104.42], kind: 'river', rotate: 40 };
const RIVER_MEKONG = { text: 'sông Mê Kông', at: [12.35, 105.72], kind: 'river', rotate: 62 };

const MODERN = [
  { text: 'Trung Quốc', at: [23.75, 106.9], kind: 'polity' },
  { text: 'Lào', at: [19.25, 102.75], kind: 'polity' },
  { text: 'Campuchia', at: [12.75, 104.55], kind: 'polity' },
  { text: 'Thái Lan', at: [15.6, 101.95], kind: 'polity' },
];

// Vĩ tuyến 17 – sông Bến Hải: từ biên giới Lào (≈ 106,43° Đ) đến cửa Tùng.
const BEN_HAI = {
  text: 'Vĩ tuyến 17 – sông Bến Hải',
  sub: 'giới tuyến quân sự tạm thời (1954 – 1975)',
  kind: 'line',
  points: [
    [17.0, 106.43],
    [17.0, 106.62],
    [16.98, 106.8],
    [16.99, 106.95],
    [17.02, 107.12],
  ],
};

// —————————————————————————— từng thời kỳ

export const ERA_MAPS = {
  'lich-su-viet-nam': {
    view: VIEW.all,
    labels: [...MODERN, RIVER_HONG, RIVER_MEKONG],
  },

  'thoi-tien-su': {
    view: [102.4, 13.8, 109.8, 23.3],
    labels: [RIVER_HONG, { text: 'Bắc Bộ', at: [21.75, 105.75], kind: 'region' }, { text: 'Trung Bộ', at: [16.6, 106.9], kind: 'region' }],
    caption: 'Các di chỉ khảo cổ tiêu biểu của thời tiền sử trên đất Việt Nam.',
  },

  'thoi-dung-nuoc-van-lang-au-lac': {
    view: VIEW.north,
    labels: [
      { text: 'Văn Lang – Âu Lạc', at: [20.55, 104.85], kind: 'realm', sub: 'địa bàn ước lượng: Bắc Bộ và bắc Trung Bộ ngày nay' },
      { text: 'Lạc Việt', at: [20.75, 106.3], kind: 'people' },
      { text: 'Âu Việt (Tây Âu)', at: [22.55, 106.05], kind: 'people' },
      RIVER_HONG,
    ],
    caption: 'Văn Lang có trung tâm ở vùng ngã ba sông Hồng, sông Đà, sông Lô (Phong Châu); Âu Lạc dời trung tâm về Cổ Loa.',
    sources: [SRC.tt, SRC.lsvn],
  },

  'thoi-bac-thuoc-va-chong-bac-thuoc': {
    view: [102.8, 15.0, 114.2, 24.2],
    labels: [
      { text: 'Nam Việt', at: [23.75, 110.6], kind: 'polity', sub: 'nhà Triệu, 207 – 111 TCN' },
      { text: 'Giao Chỉ – Giao Châu', at: [21.55, 106.55], kind: 'region' },
      { text: 'Cửu Chân', at: [19.75, 105.15], kind: 'region' },
      { text: 'Nhật Nam', at: [17.05, 106.6], kind: 'region' },
      { text: 'Hợp Phố', at: [22.1, 109.4], kind: 'region' },
      { text: 'Lâm Ấp', at: [15.55, 107.95], kind: 'polity', sub: 'từ năm 192' },
    ],
    caption: 'Tên các quận, châu do chính quyền đô hộ phương Bắc đặt; vị trí chữ chỉ là ước lượng vùng trung tâm.',
    sources: [SRC.tt, SRC.lsvn],
  },
  'bac-thuoc-lan-thu-ba': {
    labels: [
      { text: 'An Nam đô hộ phủ', at: [21.55, 106.55], kind: 'region', sub: 'từ năm 679' },
      { text: 'Ái Châu', at: [19.85, 105.15], kind: 'region' },
      { text: 'Hoan Châu', at: [18.55, 105.2], kind: 'region' },
      { text: 'Lâm Ấp – Hoàn Vương', at: [15.55, 107.95], kind: 'polity' },
      { text: 'nhà Tùy · nhà Đường', at: [23.9, 110.4], kind: 'polity' },
    ],
  },

  'cac-quoc-gia-co-o-phuong-nam': {
    view: [102.4, 8.3, 110.2, 17.4],
    labels: [
      { text: 'Chăm Pa', at: [14.25, 107.95], kind: 'realm', sub: 'thế kỷ II – XVII' },
      { text: 'Amaravati', at: [15.42, 107.6], kind: 'region' },
      { text: 'Vijaya', at: [13.85, 108.6], kind: 'region' },
      { text: 'Kauthara', at: [12.35, 108.55], kind: 'region' },
      { text: 'Panduranga', at: [11.45, 108.45], kind: 'region' },
      { text: 'Phù Nam', at: [11.3, 104.3], kind: 'realm', sub: 'thế kỷ I – VII' },
      { text: 'Chân Lạp', at: [13.3, 104.4], kind: 'polity', sub: 'từ thế kỷ VII' },
      { text: 'Đại Việt', at: [17.25, 106.55], kind: 'polity', sub: 'từ thế kỷ X' },
      RIVER_MEKONG,
    ],
    milestones: milestones(1069, 1306, 1402, 1471, 1611, 1653, 1697, 1698, 1708, 1757),
    caption:
      'Các mốc son ven biển: năm vùng đất phía Nam nhập vào lãnh thổ Đại Việt (mốc mở cõi). Tên các tiểu quốc Chăm Pa theo bia ký; vị trí chữ là ước lượng.',
    sources: [...SRC_MILESTONES, SRC.lsvn],
  },

  'thoi-ngo-dinh-tien-le': {
    view: [104.2, 19.2, 108.0, 22.9],
    labels: [
      { text: 'Đại Cồ Việt', at: [20.75, 104.85], kind: 'realm', sub: 'quốc hiệu từ năm 968' },
      { text: 'Nam Hán · Tống', at: [22.75, 107.35], kind: 'polity' },
      RIVER_HONG,
    ],
    sources: [SRC.tt],
  },

  'thoi-ly-tran-ho': {
    view: [102.9, 15.0, 109.3, 23.4],
    labels: [
      { text: 'Đại Việt', at: [20.55, 104.95], kind: 'realm', sub: 'quốc hiệu từ năm 1054' },
      { text: 'Chăm Pa', at: [15.3, 107.85], kind: 'polity' },
      { text: 'Tống · Nguyên Mông · Minh', at: [23.25, 106.9], kind: 'polity' },
      { text: 'Ai Lao', at: [19.65, 103.35], kind: 'polity' },
      RIVER_HONG,
    ],
    milestones: milestones(1069, 1306, 1402),
    context: [{ id: 'hoa-lu' }],
    caption: 'Mốc son ven biển: năm vùng đất phía Nam nhập vào Đại Việt.',
    sources: [SRC.tt, SRC.lsvn],
  },

  'thoi-chong-minh-va-khoi-nghia-lam-son': {
    view: [104.0, 17.6, 107.9, 22.8],
    labels: [
      { text: 'Đại Việt', at: [21.35, 104.45], kind: 'realm', sub: 'bị nhà Minh chiếm đóng 1407 – 1427' },
      { text: 'Minh', at: [23.05, 106.9], kind: 'polity' },
    ],
    context: [{ id: 'thang-long', label: 'Đông Quan (Thăng Long)' }, { id: 'tay-do' }],
    sources: [SRC.tt],
  },

  'dai-viet-thoi-le-so': {
    view: [102.8, 12.4, 110.0, 23.2],
    labels: [
      { text: 'Đại Việt', at: [20.6, 104.95], kind: 'realm' },
      { text: 'Chiêm Thành', at: [12.8, 108.45], kind: 'polity' },
      { text: 'Lan Xang (Ai Lao)', at: [19.45, 102.95], kind: 'polity' },
      { text: 'Minh', at: [23.1, 106.9], kind: 'polity' },
      RIVER_HONG,
    ],
    milestones: milestones(1471),
    context: [{ id: 'thang-long', label: 'Đông Kinh (Thăng Long)' }],
    caption: 'Năm 1471, vua Lê Thánh Tông lập thừa tuyên Quảng Nam; ranh giới phía nam đến núi Thạch Bi (Phú Yên).',
    sources: [SRC.tt, SRC.lsvn],
  },

  'dai-viet-the-ky-xvi-xviii': {
    view: VIEW.all,
    labels: [
      { text: 'Đàng Ngoài', at: [21.45, 104.3], kind: 'realm', sub: 'vua Lê – chúa Trịnh' },
      { text: 'Đàng Trong', at: [13.75, 107.6], kind: 'realm', sub: 'chúa Nguyễn' },
      { text: 'Nhà Mạc ở Cao Bằng', at: [22.95, 105.7], kind: 'region', sub: '1592 – 1677' },
      { text: 'Chân Lạp', at: [12.0, 104.45], kind: 'polity' },
      { text: 'Lan Xang', at: [19.2, 102.75], kind: 'polity' },
      { text: 'Xiêm', at: [15.3, 102.3], kind: 'polity' },
      { text: 'Minh → Thanh', at: [23.65, 106.9], kind: 'polity' },
    ],
    lines: [
      {
        text: 'Sông Gianh',
        sub: 'ranh giới Đàng Ngoài – Đàng Trong (1672 – 1775)',
        kind: 'line',
        points: [
          [17.7, 106.47],
          [17.74, 106.33],
          [17.8, 106.2],
          [17.86, 106.05],
        ],
      },
    ],
    milestones: milestones(1611, 1653, 1697, 1698, 1708, 1757),
    context: [{ id: 'thang-long' }],
    caption:
      'Sau trận đánh năm 1672, hai bên Trịnh – Nguyễn lấy sông Gianh làm ranh giới; các mốc son là năm vùng đất phía Nam nhập vào lãnh thổ Đàng Trong.',
    sources: [...SRC_MILESTONES, SRC.lsvn],
  },

  'thoi-tay-son': {
    view: VIEW.all,
    labels: [
      { text: 'Thanh', at: [23.65, 106.9], kind: 'polity' },
      { text: 'Xiêm', at: [15.3, 102.3], kind: 'polity' },
      { text: 'Chân Lạp', at: [12.0, 104.45], kind: 'polity' },
      { text: 'Lan Xang', at: [19.2, 102.75], kind: 'polity' },
    ],
    lines: [
      {
        text: 'Cuộc hành quân thần tốc của vua Quang Trung',
        sub: 'Phú Xuân → Nghệ An → Tam Điệp → Thăng Long, cuối 1788 – đầu 1789',
        kind: 'route',
        points: [
          [16.47, 107.58],
          [17.48, 106.62],
          [18.68, 105.68],
          [19.8, 105.78],
          [20.16, 105.92],
          [20.92, 105.85],
          [21.03, 105.85],
        ],
      },
    ],
    context: [{ id: 'thang-long' }, { id: 'phu-xuan' }, { id: 'sai-gon-gia-dinh', label: 'Gia Định' }],
    caption: 'Nét son có mũi tên: sơ đồ đường tiến quân ra Bắc đánh quân Thanh (ước lượng theo các địa danh trong sử).',
    sources: [SRC.hlntc, SRC.dntl, SRC.lsvn],
  },

  'viet-nam-thoi-nguyen': {
    view: VIEW.all,
    labels: [
      { text: 'Việt Nam · Đại Nam', at: [20.95, 104.15], kind: 'realm', sub: 'quốc hiệu năm 1804 · năm 1838' },
      { text: 'Thanh', at: [23.65, 106.9], kind: 'polity' },
      { text: 'Xiêm', at: [15.3, 102.3], kind: 'polity' },
      { text: 'Chân Lạp', at: [12.0, 104.45], kind: 'polity' },
      { text: 'Ai Lao', at: [19.2, 102.75], kind: 'polity' },
    ],
    context: [{ id: 'phu-xuan', label: 'Huế (Phú Xuân)' }, { id: 'thang-long' }, { id: 'sai-gon-gia-dinh', label: 'Gia Định' }],
    sources: [SRC.dntl, SRC.lsvn],
  },

  'thoi-phap-thuoc-va-phong-trao-giai-phong-dan-toc': {
    view: VIEW.all,
    labels: [
      { text: 'Bắc Kỳ', at: [21.8, 104.45], kind: 'region' },
      { text: 'Trung Kỳ', at: [14.9, 107.75], kind: 'region' },
      { text: 'Nam Kỳ', at: [9.7, 105.45], kind: 'region' },
      { text: 'Trung Quốc', at: [23.75, 106.9], kind: 'polity' },
      { text: 'Lào', at: [19.25, 102.75], kind: 'polity' },
      { text: 'Cao Miên', at: [12.75, 104.55], kind: 'polity' },
      { text: 'Xiêm', at: [15.6, 101.95], kind: 'polity' },
    ],
    context: [{ id: 'thang-long', label: 'Hà Nội' }, { id: 'phu-xuan', label: 'Huế' }, { id: 'sai-gon-gia-dinh', label: 'Sài Gòn' }],
    caption: 'Bắc Kỳ, Trung Kỳ, Nam Kỳ: cách chia ba “kỳ” của thực dân Pháp để chia rẽ và cai trị.',
    sources: [SRC.lsvn],
  },

  'khang-chien-chong-thuc-dan-phap': {
    view: VIEW.all,
    labels: [
      { text: 'Việt Nam Dân chủ Cộng hòa', at: [21.15, 104.15], kind: 'realm', sub: 'từ 2/9/1945' },
      { text: 'Căn cứ địa Việt Bắc', at: [22.4, 105.25], kind: 'region' },
      ...MODERN,
    ],
    lines: [BEN_HAI],
    context: [{ id: 'thang-long', label: 'Hà Nội' }, { id: 'pac-bo' }, { id: 'tan-trao' }, { id: 'sai-gon-gia-dinh', label: 'Sài Gòn' }],
    sources: [SRC.geneva, SRC.lsvn],
  },

  'khang-chien-chong-my-va-thong-nhat-dat-nuoc': {
    view: VIEW.all,
    labels: [
      { text: 'Miền Bắc', at: [21.3, 104.3], kind: 'realm', sub: 'hậu phương lớn' },
      { text: 'Miền Nam', at: [14.2, 107.85], kind: 'realm', sub: 'tiền tuyến lớn' },
      ...MODERN,
    ],
    lines: [
      BEN_HAI,
      {
        text: 'Đường Trường Sơn',
        sub: 'sơ đồ ước lượng, qua Lào và Campuchia',
        kind: 'trail',
        points: [
          [18.35, 105.75],
          [17.71, 105.79],
          [16.67, 106.21],
          [15.72, 106.42],
          [14.81, 106.83],
          [14.62, 107.52],
          [13.4, 107.3],
          [12.45, 107.25],
          [11.75, 106.65],
          [11.35, 106.1],
        ],
      },
    ],
    context: [{ id: 'thang-long', label: 'Hà Nội' }, { id: 'sai-gon-gia-dinh', label: 'Sài Gòn' }, { id: 'phu-xuan', label: 'Huế' }],
    sources: [SRC.geneva, SRC.lsvn],
  },
  'giai-phong-mien-nam-thong-nhat-dat-nuoc-1973-1975': {
    view: [103.8, 8.4, 110.0, 17.8],
  },
};

// —————————————————————————— tra cứu

/** Thời kỳ gần nhất chứa `id` (chính nó nếu là thời kỳ); node tổng quan → chính nó. */
export function periodOf(store, id) {
  let n = store.get(id);
  while (n && n.type !== 'period' && n.type !== 'overview') n = store.get(n.parent);
  return n || store.root;
}

/** Cấu hình đã gộp theo chuỗi tổ tiên: trường của thời kỳ con thay trường của thời kỳ cha. */
export function mapConfig(store, periodId) {
  const chain = [...store.ancestors(periodId), store.get(periodId)].filter(Boolean);
  const cfg = { view: VIEW.all, labels: [], lines: [], milestones: [], context: [], caption: '', sources: [] };
  for (const n of chain) Object.assign(cfg, ERA_MAPS[n.id] || {});
  return cfg;
}

/** Các node thuộc thời kỳ (cả cây con, kể cả chính nó): có toạ độ / chưa có toạ độ. */
export function mapItems(store, periodId) {
  const located = [];
  const unlocated = [];
  const walk = (n) => {
    if (n.type !== 'overview') (n.loc ? located : unlocated).push(n);
    for (const c of store.children.get(n.id) || []) walk(c);
  };
  const root = store.get(periodId);
  if (root) walk(root);
  return { located, unlocated };
}

/** Danh sách thời kỳ cho ô chọn: tổng quan, rồi từng thời kỳ lớn kèm các thời kỳ con. */
export function periodOptions(store) {
  const out = [];
  const root = store.root;
  if (root) out.push({ id: root.id, title: 'Toàn bộ lịch sử', depth: 0 });
  const walk = (n, depth) => {
    for (const c of store.children.get(n.id) || []) {
      if (c.type !== 'period') continue;
      out.push({ id: c.id, title: c.title, depth, start: c.start, end: c.end });
      walk(c, depth + 1);
    }
  };
  if (root) walk(root, 1);
  return out;
}
