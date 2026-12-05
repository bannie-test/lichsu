// Định tuyến bằng hash, giống liên kết nội bộ của Obsidian:
//   #/            trang đầu (không mở ghi chú nào)
//   #/n/<slug>    mở ghi chú <slug>
// Mỗi lần chọn node là một mục lịch sử trình duyệt → nút Back/Forward đi lại giữa các ghi chú,
// và địa chỉ có thể chép gửi cho người khác.

const NOTE = /^#\/n\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;

/** Đọc route từ một chuỗi hash. */
export function parseHash(hash) {
  const m = NOTE.exec(hash || '');
  if (m) return { id: m[1] };
  return { id: null, bad: Boolean(hash) && hash !== '#' && hash !== '#/' };
}

export const hrefOf = (id) => (id ? `#/n/${id}` : '#/');

/**
 * @param onRoute (route, source) — source: nơi gây ra điều hướng ('tree' | 'graph' | 'note' |
 *                'search' …), hoặc 'route' khi đến từ địa chỉ / nút Back / Forward.
 */
export function createRouter({ onRoute }) {
  let pending = null;

  function handle() {
    const source = pending ?? 'route';
    pending = null;
    onRoute(parseHash(location.hash), source);
  }
  window.addEventListener('hashchange', handle);

  return {
    /** Đi tới ghi chú `id` (null = trang đầu). Cùng địa chỉ thì vẫn báo lại để căn giữa node. */
    go(id, source = 'route') {
      const hash = hrefOf(id);
      if (location.hash === hash || (!id && !location.hash)) {
        pending = null;
        onRoute(parseHash(hash), source);
        return;
      }
      pending = source;
      location.hash = hash;
    },
    /** Xử lý địa chỉ hiện tại (khi trang vừa mở). */
    start: handle,
    current: () => parseHash(location.hash),
  };
}
