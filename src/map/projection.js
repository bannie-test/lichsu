// Chiếu toạ độ [vĩ độ, kinh độ] lên bản đồ nền — cùng phép Mercator mà scripts/lib/basemap.mjs dùng
// lúc dựng nền (d3-geo geoMercator với scale/translate đã lưu), nên trình duyệt không cần d3-geo.
const RAD = Math.PI / 180;

export function createProjection({ scale, translate: [tx, ty] }) {
  /** [vĩ độ, kinh độ] → [x, y] trên bản đồ nền */
  const project = ([lat, lon]) => [tx + scale * lon * RAD, ty - scale * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))];
  /** [x, y] → [vĩ độ, kinh độ] */
  const invert = ([x, y]) => [(2 * Math.atan(Math.exp((ty - y) / scale)) - Math.PI / 2) / RAD, (x - tx) / scale / RAD];
  /** Số đơn vị bản đồ ứng với 1 km theo hướng đông – tây ở vĩ độ `lat` (Mercator: giãn 1/cos φ). */
  const unitsPerKm = (lat) => scale / (6371.0088 * Math.cos(lat * RAD));
  return { project, invert, unitsPerKm };
}

/** Khung [kinh tây, vĩ nam, kinh đông, vĩ bắc] → hình chữ nhật trên bản đồ nền {x0, y0, x1, y1}. */
export function projectBox(projection, [lon0, lat0, lon1, lat1]) {
  const [x0, y1] = projection.project([lat0, lon0]);
  const [x1, y0] = projection.project([lat1, lon1]);
  return { x0, y0, x1, y1 };
}
