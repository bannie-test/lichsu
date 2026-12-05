// Cài đặt đồ thị (như bảng "Graph settings" của Obsidian), lưu trong localStorage.
// Mọi giá trị nạp lại đều được kiểm tra và kẹp vào khoảng hợp lệ — dữ liệu cũ/hỏng không làm
// vỡ giao diện.
import { TYPE_ORDER } from '../lib/types.js';

const KEY = 'lichsu:settings:v1';

/** Thanh trượt: [nhỏ nhất, lớn nhất, bước]. */
export const RANGES = {
  nodeSize: [0.6, 1.8, 0.1],
  linkWidth: [0.4, 2.4, 0.1],
  labels: [-4, 4, 1],
  charge: [0.3, 2.5, 0.1],
  distance: [0.5, 2, 0.1],
  pull: [0, 2, 0.1],
};

export const LAYOUTS = ['web', 'time'];

export const DEFAULTS = Object.freeze({
  layout: 'web', // bố cục: 'web' (mạng lưới trên mặt trống đồng) hoặc 'time' (dòng thời gian)
  hidden: [], // các loại node đang ẩn khỏi đồ thị
  drum: true, // hoa văn mặt trống đồng ở nền
  refs: true, // liên kết tham chiếu (hàng chấm)
  nodeSize: 1,
  linkWidth: 1,
  labels: 0, // > 0: nhãn hiện sớm hơn khi thu nhỏ; < 0: muộn hơn
  charge: 1, // lực đẩy giữa các node
  distance: 1, // độ dài cạnh
  pull: 1, // lực giữ các node về vòng của mình trên mặt trống
});

/** Làm sạch một bộ cài đặt bất kỳ (vd. đọc từ localStorage). */
export function sanitize(raw) {
  const out = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  if (LAYOUTS.includes(raw.layout)) out.layout = raw.layout;
  if (Array.isArray(raw.hidden)) out.hidden = [...new Set(raw.hidden.filter((t) => TYPE_ORDER.includes(t) && t !== 'overview'))];
  for (const k of ['drum', 'refs']) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  for (const [k, [lo, hi, step]] of Object.entries(RANGES)) {
    const v = Number(raw[k]);
    if (Number.isFinite(v)) out[k] = Math.min(hi, Math.max(lo, Math.round(v / step) * step));
    out[k] = +out[k].toFixed(2);
  }
  return out;
}

export function createSettings(storage = globalThis.localStorage) {
  const read = () => {
    try {
      return JSON.parse(storage?.getItem(KEY) || 'null');
    } catch {
      return null;
    }
  };
  let state = sanitize(read());
  const listeners = new Set();
  const emit = (patch) => listeners.forEach((f) => f(state, patch));
  const save = () => {
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      /* chế độ riêng tư / hết chỗ: bỏ qua, cài đặt vẫn dùng được trong phiên */
    }
  };

  return {
    get: () => state,
    set(patch) {
      state = sanitize({ ...state, ...patch });
      save();
      emit(patch);
    },
    /** Bật/tắt hiển thị một loại node. */
    toggleType(type, visible) {
      const hidden = new Set(state.hidden);
      if (visible ?? hidden.has(type)) hidden.delete(type);
      else hidden.add(type);
      this.set({ hidden: [...hidden] });
    },
    /** Về mặc định các tuỳ chọn của bảng cài đặt; bố cục (nút trên thanh công cụ) giữ nguyên. */
    reset() {
      const { layout, ...patch } = DEFAULTS;
      state = { ...DEFAULTS, hidden: [], layout: state.layout };
      save();
      emit(patch);
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
