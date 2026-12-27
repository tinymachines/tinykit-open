// The diagrams' shapes (widgets/shapes.js): the helpers the model diagram drew with, shared, and what an app's
// resources panel needed of them: a meter, a status as a mark and a word, a connector with a label, a link, a name
// cut to fit its box.
import { describe, expect, test } from "bun:test";
import { CSS as MODEL_CSS } from "../src/widgets/model-diagram.js";
import { CSS, GLYPHS, MARKS, STATUS, legendOf, pen, stateCSS, type States } from "../src/widgets/shapes.js";
import { measure, pathPoints, themed, toPoints, toSVG, type Item } from "../src/widgets/vector/scene.js";

type It = Item & { class?: string; rect?: number[]; circle?: number[]; path?: string; text?: string; data?: Record<string, unknown>; a?: It[]; href?: string; at?: number[]; turn?: number };
const all = (p: ReturnType<typeof pen>) => [...p.back, ...p.front] as It[];

describe("shared", () => {
  test("the model diagram draws with these shapes and their styles", () => {
    expect(MODEL_CSS).toContain(CSS);
    for (const k of ["embed", "block", "attn", "ffn", "head", "machine", "gpu", "session"]) expect(typeof GLYPHS[k as keyof typeof GLYPHS]).toBe("string");
  });
  test("a box's name too wide for it is cut to fit, with …", () => {
    const p = pen();
    p.box(100, 100, 80, 40, "NVIDIA GeForce RTX 3060");
    const t = (p.front as It[]).find((i) => typeof i.text === "string")!;
    expect(String(t.text).endsWith("…")).toBe(true);
    expect(measure(String(t.text), { face: "sans-600", size: 16 }).width).toBeLessThanOrEqual(80 - 12);
  });
});

describe("a meter", () => {
  const fill = (value: number, total: number) => { const p = pen(); p.meter(0, 20, 200, value, total, { label: `${value} of ${total} GB`, id: "m" }); return all(p); };
  test("a track the width asked, filled by the share used, its words over it", () => {
    const items = fill(3, 12), track = items.find((i) => i.class === "track")!, f = items.find((i) => i.class === "fill")!;
    expect(track.rect).toEqual([0, 14, 200, 6]);
    expect(f.rect).toEqual([0, 14, 50, 6]);
    expect(f.data).toEqual({ value: 3, total: 12 });
    expect((f as { id?: string }).id).toBe("m");
    expect(items.find((i) => i.class === "note")!.text).toBe("3 of 12 GB");
  });
  test("drawn over its card: the track is in front, before the fill", () => {
    const p = pen();
    p.meter(0, 20, 200, 3, 12);
    expect((p.front as It[]).map((i) => i.class)).toEqual(["track", "fill"]);
  });
  test("past the total it is full, below nothing it is empty", () => {
    expect(fill(20, 12).find((i) => i.class === "fill")!.rect![2]).toBe(200);
    expect(fill(-1, 12).find((i) => i.class === "fill")!.rect![2]).toBe(0);
  });
});

describe("a status", () => {
  test("each a mark of its own shape and a word, so colour is not what tells them apart", () => {
    const shapes = STATUS.map((s) => {
      const p = pen();
      p.status(0, 20, s);
      const marks = (p.front as It[]).filter((i) => i.class?.startsWith("status"));
      expect((p.front as It[]).find((i) => i.class === "note")!.text).toBe(s);
      return marks.map((i) => `${i.class}:${i.circle ? "circle" : "path"}`).join("+");
    });
    expect(new Set(shapes).size).toBe(STATUS.length);
    expect(shapes).toEqual(["status busy:circle", "status idle:circle", "status waiting:circle+status hand:path", "status failed:path"]);
  });
  test("its own word when asked", () => { const p = pen(); p.status(0, 20, "busy", "training now"); expect((p.front as It[]).at(-1)!.text).toBe("training now"); });
  test("a state there is not is refused", () => expect(() => pen().status(0, 0, "asleep" as "busy")).toThrow("asleep"));
  test("on a box: the mark at its foot, the name moved up out of its way", () => {
    const p = pen();
    p.box(100, 100, 160, 60, "RTX 3060", { status: "waiting" });
    const name = (p.front as It[]).find((i) => i.class === "name")!, mark = (p.front as It[]).find((i) => i.class === "status waiting")!;
    expect(mark.circle![1]).toBeGreaterThan(80);
    expect((name as { y: number }).y).toBeLessThan(mark.circle![1] - 10);
  });
});

describe("a connector between two boxes", () => {
  const a = { x: 10, y: 10, w: 200, h: 50 }, b = { x: 10, y: 110, w: 200, h: 50 };
  test("straight across where they face each other, its words beside it", () => {
    const p = pen(), pts = p.connector(a, b, { label: "a tunnel" });
    expect(pts).toEqual([[110, 60], [110, 110]]);
    const items = all(p);
    expect(items.filter((i) => i.class === "arrow")).toHaveLength(1);
    expect(items.find((i) => i.class === "note label")!.text).toBe("a tunnel");
    expect(items.find((i) => i.class === "ln connector")).toBeTruthy();
  });
  test("side by side: across at the height they share", () => {
    const p = pen();
    expect(p.connector({ x: 0, y: 0, w: 50, h: 40 }, { x: 100, y: 10, w: 50, h: 40 }, { end: false })).toEqual([[50, 25], [100, 25]]);
    expect(all(p).some((i) => i.class === "arrow")).toBe(false);
  });
  test("along a rail: out of each box's side, up the rail, its words turned along it", () => {
    const p = pen(), pts = p.connector(a, b, { label: "copies", rail: 0 });
    expect(pts).toEqual([[10, 35], [0, 35], [0, 135], [10, 135]]);
    const t = all(p).find((i) => i.class === "note label")!;
    expect([t.turn, t.at]).toEqual([-90, [-5, 85]]);
    const line = all(p).find((i) => i.class === "ln connector")!;
    expect(pathPoints(line.path!)[1]).toEqual([0, 35]);
  });
});

describe("a link", () => {
  test("what is drawn inside it becomes one <a> with its address and its name for a reader", () => {
    const p = pen();
    p.box(10, 10, 10, 10, "before");
    p.link("/runs/s61", () => p.box(100, 100, 160, 60, "RTX 3060", { status: "busy" }), { label: "GPU 0, busy", id: "gpu-0" });
    const a = (p.front as It[]).at(-1)!;
    expect([a.href, (a as { id?: string }).id, a.class]).toEqual(["/runs/s61", "gpu-0", "link"]);
    expect(a.a!.map((i) => i.class)).toContain("status busy");
    expect((p.front as It[]).filter((i) => i.class === "box")).toHaveLength(1);   // the one before stays outside
    expect(toSVG({ w: 300, h: 200, items: p.front as Item[] })).toContain('<a id="gpu-0" class="link" href="/runs/s61" aria-label="GPU 0, busy">');
    expect(toPoints({ w: 300, h: 200, items: p.front as Item[] }).some((m) => m.text === "busy")).toBe(true);
  });
});

// States of a page's own, a button, a legend
const TREE: States = {
  planned: { shape: "square", colour: "#7d5bd0" }, ready: { shape: "diamond", colour: "#2f6fde", fill: true }, waiting: { shape: "clock", colour: "#d9730d" },
  running: { shape: "triangle", colour: "#8a6400", fill: "#f4c542" }, done: { shape: "circle", colour: "#1f8a70", fill: true }, "not taken": { shape: "cross", colour: "#8a8f98" },
};

describe("states of a page's own (v0.3.299)", () => {
  test("each is one path of its own shape, classed for its colour, filled when it is, with its word", () => {
    const p = pen({ states: TREE });
    const ends = Object.keys(TREE).map((s, i) => p.status(10, 20 + 20 * i, s, s.toUpperCase()));
    const marks = (p.front as It[]).filter((i) => String(i.class).startsWith("status"));
    expect(marks.map((m) => m.class)).toEqual(["status mark mark-square st-planned", "status mark mark-diamond st-ready filled", "status mark mark-clock st-waiting", "status mark mark-triangle st-running filled",
      "status mark mark-circle st-done filled", "status mark mark-cross st-not-taken"]);
    expect(marks.map((m) => m.data)).toEqual(Object.keys(TREE).map((status) => ({ status })));
    expect(new Set(marks.map((m) => m.path!.replace(/-?[\d.]+/g, "n"))).size).toBe(6);   // six shapes, wherever they are
    expect(marks[0]!.path).toBe(MARKS.square(16, 15.5));
    expect((p.front as It[]).filter((i) => i.class === "note").map((i) => i.text)).toEqual(["PLANNED", "READY", "WAITING", "RUNNING", "DONE", "NOT TAKEN"]);
    expect(ends[0]).toBeCloseTo(26 + measure("PLANNED", { face: "sans", size: 13 }).width, 0);
    // every mark is about 11 across, round the place given
    for (const [shape, d] of Object.entries(MARKS)) for (const [x, y] of pathPoints(d(50, 50))) expect([shape, Math.abs(x - 50) <= 6.5 && Math.abs(y - 50) <= 6.5]).toEqual([shape, true]);
  });
  test("the four of doing are drawn as they always were, beside a page's own; one of the page's with the same name is the page's", () => {
    const plain = pen(), mixed = pen({ states: { planned: TREE.planned! } }), tree = pen({ states: TREE });
    for (const s of STATUS) { plain.status(0, 20, s); mixed.status(0, 20, s); }
    expect(mixed.front).toEqual(plain.front);
    tree.mark(6, 15.5, "waiting");
    expect((tree.front as It[]).map((i) => i.class)).toEqual(["status mark mark-clock st-waiting"]);
    expect((plain.front as It[]).filter((i) => String(i.class).startsWith("status")).map((i) => i.class)).toEqual(["status busy", "status idle", "status waiting", "status hand", "status failed"]);
    expect(() => plain.status(0, 0, "planned")).toThrow(/busy, idle, waiting, failed, not "planned"/);
    expect(() => tree.status(0, 0, "asleep")).toThrow(/busy, idle, waiting, failed, planned, ready, running, done, not taken, not "asleep"/);
  });
  test("a box takes one as its status; a mark alone has no word", () => {
    const p = pen({ states: TREE });
    p.box(100, 60, 160, 54, "E5 split", { status: "running" });
    expect((p.front as It[]).map((i) => i.class)).toEqual(["box", "name", "status mark mark-triangle st-running filled", "note"]);
    const q = pen({ states: TREE });
    q.mark(30, 30, "not taken");
    expect(q.front).toEqual([{ class: "status mark mark-cross st-not-taken", path: MARKS.cross(30, 30), data: { status: "not taken" } }]);
  });
  test("two that look alike are refused, so colour is never the only sign; so is a shape there is not", () => {
    expect(() => pen({ states: { a: { shape: "square", colour: "#f00" }, b: { shape: "square", colour: "#00f" } } })).toThrow(/"a" and "b" look alike \(square\)/);
    expect(() => stateCSS({ a: { shape: "circle", fill: true }, b: { shape: "circle", fill: "#00f" } })).toThrow(/look alike \(circle filled\)/);
    expect(() => pen({ states: { a: { shape: "circle" }, b: { shape: "circle", fill: true } } })).not.toThrow();
    expect(() => pen({ states: { a: { shape: "star" } } as unknown as States })).toThrow(/"a" has the shape "star"; a shape is one of circle, clock, cross, square, diamond, triangle, tick, bar/);
  });
  test("each state's colour is a token with the colour as its fallback; a file gets the colour", () => {
    const css = stateCSS(TREE);
    expect(css).toContain(".md .status.st-planned { stroke: var(--st-planned, #7d5bd0); }");
    expect(css).toContain(".md .status.st-ready.filled { fill: var(--st-ready, #2f6fde); }");
    expect(css).toContain(".md .status.st-running { stroke: var(--st-running, #8a6400); }");
    expect(css).toContain(".md .status.st-running.filled { fill: var(--st-running-fill, #f4c542); }");
    expect(css).toContain(".md .status.st-not-taken { stroke: var(--st-not-taken, #8a8f98); }");
    expect(css).not.toContain("st-planned.filled");
    expect(stateCSS(TREE, ".tr")).toContain(".tr .status.st-done.filled { fill: var(--st-done, #1f8a70); }");
    expect(stateCSS({ plain: { shape: "bar" }, full: { shape: "tick", fill: true } })).toBe("");   // no colour of its own: the words' colour, by the shapes' CSS
    expect(CSS).toContain(".md .mark.filled { fill: currentColor; }");
    expect(themed(css, {})).toContain(".md .status.st-running.filled { fill: #f4c542; }");
    expect(themed(css, { "st-done": "#000000" })).toContain(".md .status.st-done { stroke: #000000; }");
    expect(themed(css, {})).not.toContain("var(");
  });
});

describe("a button in a drawing (v0.3.299)", () => {
  test("what is drawn becomes one group with the role, a tab stop, its name and its state", () => {
    const p = pen();
    const top = p.button(() => p.box(40, 60, 44, 54, ""), { label: "Hide the 2 under E4", id: "fold-e4", data: { fold: "e4" }, expanded: true, class: "fold" });
    expect(top).toBe(6);
    expect(p.front).toHaveLength(1);
    const b = p.front[0] as It & { g: It[]; tab: number; aria: Record<string, string>; id: string };
    expect([b.class, b.tab, b.id, b.data, b.aria]).toEqual(["button fold", 0, "fold-e4", { fold: "e4" }, { role: "button", label: "Hide the 2 under E4", expanded: "true" }]);
    expect(b.g.map((i) => i.class)).toEqual(["box"]);
    expect(toSVG({ w: 100, h: 80, items: p.front })).toContain('<g id="fold-e4" class="button fold" data-fold="e4" tabindex="0" role="button" aria-label="Hide the 2 under E4" aria-expanded="true">');
  });
  test("a state it is not given is not written; pressed and folded are said as true or false", () => {
    const of = (o: object) => { const p = pen(); p.button(() => p.box(0, 10, 10, 10, ""), o); return (p.front[0] as unknown as { aria: Record<string, string>; class: string }); };
    expect(of({}).aria).toEqual({ role: "button" });
    expect(of({}).class).toBe("button");
    expect(of({ expanded: false, pressed: true }).aria).toEqual({ role: "button", expanded: "false", pressed: "true" });
  });
  test("the styles give it a pointer and a ring when the keyboard is on it", () => {
    expect(CSS).toContain(".md .button { cursor: pointer; }");
    expect(CSS).toContain(".md .button:focus-visible { outline: 3px solid var(--c3, currentColor); outline-offset: 2px; }");
    expect(CSS).toContain(".md .button:focus-visible .box { stroke-width: 3; }");
  });
});

describe("a legend (v0.3.299)", () => {
  const entries = Object.keys(TREE).map((s) => [s, `${s} word`] as [string, string]);
  type G = It & { g: It[]; id?: string };
  const rows = (width: number) => { const s = legendOf(entries, { width, states: TREE, label: "What the marks mean" }); const g = (s.items[0] as unknown as G).g as G[]; return { s, g, ys: [...new Set(g.map((e) => (e.g[1] as unknown as { y: number }).y))] }; };
  test("each state's own mark with its word, one group each, in the order given", () => {
    const { s, g } = rows(1000);
    expect(g.map((e) => [e.data, e.id])).toEqual(Object.keys(TREE).map((k) => [{ legend: k }, `legend-${k.replace(" ", "-")}`]));
    expect(g.map((e) => e.g.map((i) => i.class))).toEqual(Object.values(TREE).map((st, i) => [`status mark mark-${st.shape} st-${Object.keys(TREE)[i]!.replace(" ", "-")}${st.fill ? " filled" : ""}`, "note"]));
    expect(g.map((e) => e.g[1]!.text)).toEqual(entries.map((e) => e[1]));
    expect([s.w, s.class, s.label]).toEqual([1000, "fd md", "What the marks mean"]);
  });
  test("one row where there is room, more rows on a phone, every one inside the width and none on another", () => {
    const wide = rows(1000), phone = rows(320), narrow = rows(200);
    expect([wide.ys.length, phone.ys.length > 1, narrow.ys.length > phone.ys.length]).toEqual([1, true, true]);
    expect(phone.s.h).toBe(wide.s.h + 26 * (phone.ys.length - 1));
    for (const { s } of [wide, phone, narrow]) {
      const texts = toPoints(s).filter((m) => m.kind === "text");
      for (const m of toPoints(s)) for (const [x, y] of m.points) expect([m.text ?? m.class, x >= 0 && x <= s.w && y >= 0 && y <= s.h]).toEqual([m.text ?? m.class, true]);
      texts.forEach((a, i) => { for (const b of texts.slice(i + 1)) expect([a.text, b.text, Math.min(a.points[2]![0], b.points[2]![0]) - Math.max(a.points[0]![0], b.points[0]![0]) > 0 && Math.min(a.points[2]![1], b.points[2]![1]) - Math.max(a.points[0]![1], b.points[0]![1]) > 2]).toEqual([a.text, b.text, false]); });
    }
  });
  test("on a pen it starts where it is put, with a state's name as its word when none is given; the four of doing make one too", () => {
    const p = pen();
    const foot = p.legend(20, 100, 150, ["busy", "idle", ["waiting", "in the queue"], "failed"], { gap: 10, line: 20 });
    const g = p.front as G[];
    expect(g.map((e) => e.g[e.g.length - 1]!.text)).toEqual(["busy", "idle", "in the queue", "failed"]);
    expect(g.every((e) => e.id === undefined)).toBe(true);
    expect((g[0]!.g[0] as unknown as { circle: number[] }).circle).toEqual([26, 95.5, 5]);
    expect(foot).toBeGreaterThan(100);
    expect((foot - 100) % 20).toBe(0);
  });
});

// What TinyKit's model zoo (/zoo/models) needed to sketch a kind of model in a few marks: a plain node, a grid of
// cells shaded by level, and a curve
describe("a node, cells and a curve (v0.3.323)", () => {
  test("a node is a round point, open or filled, with a note under it", () => {
    const p = pen();
    expect(p.node(50, 40, 6, { label: "x", id: "n1" })).toBe(34);
    p.node(80, 40, 6, { filled: true });
    const [a, b] = (p.front as It[]).filter((i) => i.circle);
    expect(a.class).toBe("node"); expect(a.circle).toEqual([50, 40, 6]); expect(a.id).toBe("n1");
    expect(b.class).toBe("node filled");
    expect((p.front as It[]).find((i) => i.text === "x")?.class).toBe("note");
    expect(CSS).toContain(".md .node.filled");
  });
  test("cells: a grid row by row, five shades by level, a missing or wild level held to 0 to 1, a window ringed", () => {
    const p = pen();
    const foot = p.cells(10, 20, 3, 2, 10, [0, 0.25, 0.5, 0.75, 1, 7], { gap: 2, window: [1, 0, 2, 2], id: "img" });
    expect(foot).toBe(20 + 2 * 12 - 2);
    const g = (p.front as It[]).find((i) => i.class === "cells") as It & { g: It[] };
    expect(g.id).toBe("img");
    const cs = g.g.filter((i) => String(i.class).startsWith("cell"));
    expect(cs.map((c) => c.class)).toEqual(["cell s0", "cell s1", "cell s2", "cell s3", "cell s4", "cell s4"]);
    expect(cs[4].rect).toEqual([22, 32, 10, 10]);
    expect(g.g.find((i) => i.class === "window")?.rect).toEqual([20, 18, 26, 26]);
    const q = pen(); q.cells(0, 0, 2, 1, 8);
    expect(((q.front[0] as It & { g: It[] }).g).map((c) => c.class)).toEqual(["cell s0", "cell s0"]);
    // a level is told by how dark it is, never by a colour: every shade is the words' colour
    expect(CSS).toContain(".md .cell { fill: currentColor;");
    expect(CSS).not.toMatch(/\.cell[^{]*\{[^}]*#[0-9a-f]{3,6}/i);
  });
  test("a curve bows left of the way from a to b by bend, right when negative, and ends in an arrowhead with end", () => {
    const p = pen();
    const mid = p.curve([0, 0], [100, 0], { bend: 0.5 });
    expect(mid).toEqual([50, -25]);   // y is down, so left of going right is up
    expect((p.back[0] as It).path).toBe("M0 0Q50 -50 100 0");
    const q = pen();
    expect(q.curve([0, 0], [100, 0], { bend: -0.5, end: true, dashed: true, id: "c" })).toEqual([50, 25]);
    const [ln, head] = q.back as It[];
    expect(ln.class).toBe("ln curve dashed"); expect(ln.id).toBe("c");
    expect(head.class).toBe("arrow");
    expect(ln.path!.endsWith("Q50 50 96.5 3.5")).toBe(true);   // stops short of b by the head's length
    expect(toSVG({ w: 120, h: 60, class: "fd md", items: [{ g: q.back }] })).toContain("<path");
  });
});
