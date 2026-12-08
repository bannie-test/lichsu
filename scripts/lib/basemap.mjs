// Bản đồ nền cho hộp bản đồ — dựng một lần lúc build từ Natural Earth (phạm vi công cộng):
//   · đất liền 1:10 triệu (world-atlas land-10m). Đây là lớp đất KHÔNG gán quốc gia, nên các đảo
//     của quần đảo Hoàng Sa và Trường Sa chỉ là đất; nhãn chủ quyền Việt Nam do giao diện vẽ
//     (src/map/eras.js). Không dùng lớp "countries" để tô màu: lớp đó gán Hoàng Sa cho nước khác.
//   · đường biên giới trên đất liền hiện nay 1:50 triệu (world-atlas countries-50m, chỉ lấy cạnh
//     chung giữa hai nước — không có đường nào trên biển), chỉ để người xem định hướng.
//   · sông, hồ 1:50 triệu (sane-topojson asia_50m).
// Phép chiếu Mercator khớp khung BBOX vào chiều rộng WIDTH. Lưu scale/translate để trình duyệt tự
// chiếu toạ độ [vĩ độ, kinh độ] của ghi chú (src/map/projection.js) mà không phải tải d3-geo.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { feature, mesh } from 'topojson-client';
import { geoArea, geoMercator, geoPath } from 'd3-geo';

/** [kinh độ tây, vĩ độ nam, kinh độ đông, vĩ độ bắc]: từ Mi-an-ma đến Quảng Đông, xuống Trường Sa. */
export const BBOX = [97, 6.5, 118, 26];
export const WIDTH = 1000;

const require = createRequire(import.meta.url);
const load = async (spec) => JSON.parse(await readFile(require.resolve(spec), 'utf8'));

/** Mercator đặt góc tây-bắc của khung ở (0, 0), khung rộng đúng `width` đơn vị. */
export function fitProjection(bbox = BBOX, width = WIDTH) {
  const [lon0, lat0, lon1, lat1] = bbox;
  const proj = geoMercator().scale(1).translate([0, 0]);
  const [x0, y1] = proj([lon0, lat0]);
  const [x1, y0] = proj([lon1, lat1]);
  const k = width / (x1 - x0);
  proj.scale(k).translate([-x0 * k, -y0 * k]);
  const height = Math.round((y1 - y0) * k);
  proj.clipExtent([
    [0, 0],
    [width, height],
  ]);
  return { proj, width, height, scale: k, translate: proj.translate() };
}

/**
 * Bỏ các đa giác suy biến: trong land-10m có vài mẩu đảo tí hon bị ngược chiều vòng sau khi lượng
 * tử hoá, d3-geo (hình học cầu) hiểu thành "cả địa cầu trừ mẩu đảo" → tô kín cả biển. Không mảnh
 * đất thật nào rộng quá nửa mặt cầu (2π sr), nên lọc theo diện tích là đủ.
 */
export function dropInverted(fc) {
  const keep = (coords) => geoArea({ type: 'Polygon', coordinates: coords }) < 2 * Math.PI;
  return {
    ...fc,
    features: fc.features.map((f) => {
      const g = f.geometry;
      if (g?.type === 'MultiPolygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.filter(keep) } };
      if (g?.type === 'Polygon' && !keep(g.coordinates)) return { ...f, geometry: null };
      return f;
    }),
  };
}

export async function buildBasemap({ bbox = BBOX, width = WIDTH } = {}) {
  const [land, countries, asia] = await Promise.all([
    load('world-atlas/land-10m.json'),
    load('world-atlas/countries-50m.json'),
    load('sane-topojson/dist/asia_50m.json'),
  ]);
  const { proj, height, scale, translate } = fitProjection(bbox, width);
  const path = geoPath(proj).digits(1);
  return {
    width,
    height,
    bbox,
    scale,
    translate,
    land: path(dropInverted(feature(land, land.objects.land))),
    borders: path(mesh(countries, countries.objects.countries, (a, b) => a !== b)),
    rivers: path(feature(asia, asia.objects.rivers)),
    lakes: path(dropInverted(feature(asia, asia.objects.lakes))),
    credit: 'Natural Earth (phạm vi công cộng) qua world-atlas và sane-topojson',
  };
}
