// A network graph's layout: it settles, the same graph lays out the same way every time, joined nodes end nearer each
// other than the rest, no two nodes overlap, and a fixed node stays put.
import { describe, expect, test } from "bun:test";
import { bounds, hashUnit, settle, start, step } from "../src/lib/force";
import { zooGraph } from "../src/lib/zoodata";

const g = zooGraph();
const lay = () => start(g.nodes.map((n) => ({ id: n.id, r: 6 })), g.edges);

describe("the force layout", () => {
  test("the zoo's 200 nodes settle, the same way twice", () => {
    const a = lay(), b = lay();
    const n = settle(a); settle(b);
    expect(n).toBeLessThan(600);
    expect(a.nodes.map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual(b.nodes.map((p) => [Math.round(p.x), Math.round(p.y)]));
    expect(step(a)).toBe(false);
  });
  test("joined nodes end nearer each other than nodes in general", () => {
    const a = lay(); settle(a);
    const d = (i: number, j: number) => Math.hypot(a.nodes[i]!.x - a.nodes[j]!.x, a.nodes[i]!.y - a.nodes[j]!.y);
    const joined = a.edges.reduce((s, e) => s + d(e.a, e.b), 0) / a.edges.length;
    let any = 0, k = 0;
    for (let i = 0; i < a.nodes.length; i += 7) for (let j = i + 3; j < a.nodes.length; j += 11) { any += d(i, j); k++; }
    expect(joined).toBeLessThan((any / k) * 0.6);
  });
  test("no two nodes overlap, and the whole sits round the middle", () => {
    const a = lay(); settle(a);
    let worst = Infinity;
    for (let i = 0; i < a.nodes.length; i++) for (let j = i + 1; j < a.nodes.length; j++) worst = Math.min(worst, Math.hypot(a.nodes[i]!.x - a.nodes[j]!.x, a.nodes[i]!.y - a.nodes[j]!.y));
    expect(worst).toBeGreaterThan(10);
    const [x0, y0, x1, y1] = bounds(a);
    expect(Math.abs((x0 + x1) / 2)).toBeLessThan(150); expect(Math.abs((y0 + y1) / 2)).toBeLessThan(150);
  });
  test("a fixed node stays where it is put; an edge to a node not there is left out", () => {
    const a = lay(); a.nodes[0]!.fixed = true; a.nodes[0]!.x = 500; a.nodes[0]!.y = -400; settle(a);
    expect([a.nodes[0]!.x, a.nodes[0]!.y]).toEqual([500, -400]);
    expect(start([{ id: "a", r: 5 }], [{ from: "a", to: "nope" }]).edges).toEqual([]);
    expect(hashUnit("x")).toBe(hashUnit("x")); expect(hashUnit("x")).not.toBe(hashUnit("y"));
  });
});
