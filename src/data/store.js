// Kho dữ liệu phía trình duyệt: nạp public/data/graph.json và dựng sẵn các chỉ mục tra cứu
// (theo id, con theo thời gian, liên kết ngược, láng giềng, bậc của node, số lượng theo loại).
import { TYPES, TYPE_ORDER } from '../lib/types.js';

/** Sắp theo thời gian; cùng năm thì loại "lớn" (thời kỳ, triều đại) đứng trước. */
export function byTime(a, b) {
  const ya = a.start ?? a.year ?? -Infinity;
  const yb = b.start ?? b.year ?? -Infinity;
  return ya - yb || TYPES[a.type].rank - TYPES[b.type].rank || a.title.localeCompare(b.title, 'vi');
}

export function createStore(graph) {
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
  };
}

export async function loadGraph(url = 'data/graph.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không tải được dữ liệu (${res.status} ${res.statusText})`);
  return createStore(await res.json());
}
