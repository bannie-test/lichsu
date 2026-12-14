// Kho dữ liệu phía trình duyệt: nạp public/data/graph.json và dựng sẵn các chỉ mục tra cứu
// (theo id, con theo thời gian, liên kết ngược, láng giềng, bậc của node, số lượng theo loại).
import { TYPES, TYPE_ORDER } from '../lib/types.js';

/** Sắp theo thời gian; cùng năm thì loại "lớn" (thời kỳ, triều đại) đứng trước. */
export function byTime(a, b) {
  const ya = a.start ?? a.year ?? -Infinity;
  const yb = b.start ?? b.year ?? -Infinity;
  return ya - yb || TYPES[a.type].rank - TYPES[b.type].rank || a.title.localeCompare(b.title, 'vi');
}

/**
 * Bộ nạp thân bài: mỗi ghi chú một tệp data/notes/<id>.json ({ html, sources }), tải khi cần và
 * giữ trong bộ nhớ. `peek` trả ngay bản đã có (để mở lại ghi chú không nháy "đang tải").
 */
export function createBodies(base) {
  const done = new Map();
  const pending = new Map();
  const load = (id) => {
    if (done.has(id)) return Promise.resolve(done.get(id));
    if (!pending.has(id)) {
      const p = fetch(new URL(`${encodeURIComponent(id)}.json`, base))
        .then((r) => {
          if (!r.ok) throw new Error(`Không tải được ghi chú ${id} (${r.status})`);
          return r.json();
        })
        .then((b) => {
          done.set(id, b);
          return b;
        })
        .finally(() => pending.delete(id));
      pending.set(id, p);
    }
    return pending.get(id);
  };
  return {
    load,
    peek: (id) => done.get(id) || null,
    /** Tải trước (không báo lỗi) — khi rê chuột lên node / liên kết, hoặc các ghi chú kề bên. */
    prefetch(ids) {
      for (const id of [].concat(ids)) if (id && !done.has(id) && !pending.has(id)) load(id).catch(() => {});
    },
  };
}

export function createStore(graph, bodies = null) {
  const { nodes, links, meta } = graph;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map(nodes.map((n) => [n.id, []]));
  const backlinks = new Map(nodes.map((n) => [n.id, []]));
  const neighbors = new Map(nodes.map((n) => [n.id, new Set()]));

  for (const n of nodes) if (n.parent) children.get(n.parent)?.push(n);
  for (const list of children.values()) list.sort(byTime);
  for (const n of nodes) for (const r of n.refs || []) backlinks.get(r)?.push(n);
  for (const list of backlinks.values()) list.sort(byTime);
  for (const l of links) {
    neighbors.get(l.source)?.add(l.target);
    neighbors.get(l.target)?.add(l.source);
  }

  const counts = Object.fromEntries(TYPE_ORDER.map((t) => [t, 0]));
  for (const n of nodes) counts[n.type]++;

  // số ghi chú nằm dưới mỗi node (toàn bộ cây con) — hiển thị trong mục lục
  const subtree = new Map();
  const countSub = (id) => {
    if (subtree.has(id)) return subtree.get(id);
    let c = 0;
    for (const ch of children.get(id)) c += 1 + countSub(ch.id);
    subtree.set(id, c);
    return c;
  };
  for (const n of nodes) countSub(n.id);

  /** Chuỗi tổ tiên từ gốc xuống (không gồm chính node). */
  const ancestors = (id) => {
    const out = [];
    let n = byId.get(id);
    while (n?.parent) {
      n = byId.get(n.parent);
      if (!n) break;
      out.unshift(n);
    }
    return out;
  };

  return {
    meta,
    nodes,
    links,
    byId,
    children,
    backlinks,
    neighbors,
    counts,
    root: nodes.find((n) => n.type === 'overview') || null,
    get: (id) => byId.get(id),
    degree: (id) => neighbors.get(id)?.size ?? 0,
    subtreeSize: (id) => subtree.get(id) ?? 0,
    ancestors,
    /** Thân bài { html, sources } của ghi chú (Promise). */
    body: (id) => (bodies ? bodies.load(id) : Promise.resolve(byId.get(id) || { html: '', sources: [] })),
    /** Thân bài đã có sẵn trong bộ nhớ, hoặc null. */
    peekBody: (id) => (bodies ? bodies.peek(id) : byId.get(id) || null),
    prefetch: (ids) => bodies?.prefetch(ids),
  };
}

export async function loadGraph(url = 'data/graph.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không tải được dữ liệu (${res.status} ${res.statusText})`);
  const base = new URL('notes/', new URL(url, location.href));
  return createStore(await res.json(), createBodies(base));
}
