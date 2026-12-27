// A force layout for a network graph: nodes push each other apart, edges pull their ends together as springs, a weak
// pull holds the whole near the middle, and nodes never overlap. Each starts at a place from its id (the same graph
// lays out the same way every time), and the layout cools as it goes, so it settles. Plain functions with no DOM:
// components/Graph runs a step a frame until it rests, a test runs it to the end.

export interface ForceNode { id: string; x: number; y: number; vx: number; vy: number; r: number; fixed?: boolean }
export interface ForceEdge { a: number; b: number }
export interface Layout { nodes: ForceNode[]; edges: ForceEdge[]; heat: number }

/** a number from 0 to 1 from a string (FNV-1a), for each node's first place */
export function hashUnit(s: string, salt = 0): number {
  let h = 0x811c9dc5 ^ salt;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 100000) / 100000;
}

/** a layout to run: the nodes on a disc by their ids, the edges by index (an edge to a node not there is left out) */
export function start(ids: { id: string; r: number }[], edges: { from: string; to: string }[], spread = 300): Layout {
  const at = new Map(ids.map((n, i) => [n.id, i]));
  const nodes = ids.map((n) => {
    const a = hashUnit(n.id) * Math.PI * 2, d = Math.sqrt(hashUnit(n.id, 7)) * spread;
    return { id: n.id, x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, r: n.r };
  });
  const es: ForceEdge[] = [];
  for (const e of edges) { const a = at.get(e.from), b = at.get(e.to); if (a != null && b != null && a !== b) es.push({ a, b }); }
  return { nodes, edges: es, heat: 1 };
}

/** one step: forces, then each node moved by its velocity (damped), the heat lowered; true while it still moves */
export function step(l: Layout, o: { length?: number; repel?: number; gravity?: number } = {}): boolean {
  const { nodes, edges } = l, n = nodes.length, len = o.length ?? 70, repel = o.repel ?? 2400, grav = o.gravity ?? 0.012, h = l.heat;
  if (h < 0.005) return false;
  // apart: every pair (a few hundred nodes; no tree needed), closer than their radii pushed hard
  for (let i = 0; i < n; i++) {
    const p = nodes[i]!;
    for (let j = i + 1; j < n; j++) {
      const q = nodes[j]!;
      let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < 1e-6) { dx = hashUnit(p.id + q.id) - 0.5; dy = hashUnit(q.id + p.id) - 0.5; d2 = dx * dx + dy * dy; }
      const d = Math.sqrt(d2), touch = p.r + q.r + 4;
      let f = (repel * h) / Math.max(d2, 25);
      if (d < touch) f += ((touch - d) / d) * 0.5;
      const fx = (dx / d) * f, fy = (dy / d) * f;
      p.vx -= fx; p.vy -= fy; q.vx += fx; q.vy += fy;
    }
  }
  // together: each edge a spring to its rest length
  for (const e of edges) {
    const p = nodes[e.a]!, q = nodes[e.b]!;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, k = ((d - len) / d) * 0.06 * h;
    p.vx += dx * k; p.vy += dy * k; q.vx -= dx * k; q.vy -= dy * k;
  }
  let moved = 0;
  for (const p of nodes) {
    p.vx -= p.x * grav * h; p.vy -= p.y * grav * h;
    if (p.fixed) { p.vx = 0; p.vy = 0; continue; }
    p.vx *= 0.6; p.vy *= 0.6;
    const sp = Math.hypot(p.vx, p.vy), cap = 30;
    if (sp > cap) { p.vx *= cap / sp; p.vy *= cap / sp; }
    p.x += p.vx; p.y += p.vy; moved += Math.abs(p.vx) + Math.abs(p.vy);
  }
  l.heat *= 0.985;
  return moved / Math.max(1, n) > 0.02 || l.heat > 0.05;
}

/** run to rest, at most `max` steps (for a test, or a graph laid out before it is shown) */
export function settle(l: Layout, max = 600): number {
  let i = 0;
  while (i < max && step(l)) i++;
  return i;
}

/** the box round every node: [minX, minY, maxX, maxY] */
export function bounds(l: Layout): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of l.nodes) { a = Math.min(a, p.x - p.r); b = Math.min(b, p.y - p.r); c = Math.max(c, p.x + p.r); d = Math.max(d, p.y + p.r); }
  return Number.isFinite(a) ? [a, b, c, d] : [-1, -1, 1, 1];
}
