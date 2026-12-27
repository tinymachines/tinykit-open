// The vector layer's own tests (in the kit), under bun with no browser: what each item writes, the transforms, the
// coordinates, the measures from Plex's widths, the placing, the raster's pixels and its PNG, the canonical form the
// picture fixture is held in. The kit's check runs them; TinyKit's, which keeps a copy of the layer held equal to
// this one, holds toNodes to toSVG in Chrome.
import { describe, expect, test } from "bun:test";
import { inflateSync, deflateSync } from "node:zlib";
import { advance, attrsOf, fit, matrixOf, measure, patch, pathPoints, pixels, place, png, textBox, themed, toNodes, toPoints, toSVG, transformOf, wrap, onPress, type Item, type Scene } from "../src/widgets/vector/scene.js";
import { fakeDoc, FakeEl } from "./fakedom.ts";
import { differ, normal, parse } from "../src/widgets/vector/same.js";
import METRICS from "../src/widgets/vector/metrics.js";

const near = (a: number, b: number, e = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(e);

describe("a scene as SVG", () => {
  test("each kind writes its geometry, its class, its data and its transform", () => {
    expect(attrsOf({ line: [1, 2, 3, 4.5], class: "a b", data: { line: 3 } })).toEqual([["class", "a b"], ["data-line", "3"], ["x1", "1"], ["y1", "2"], ["x2", "3"], ["y2", "4.5"]]);
    expect(attrsOf({ rect: [null, null, 10, 20], r: 2 })).toEqual([["width", "10"], ["height", "20"], ["rx", "2"]]);
    expect(transformOf({ at: [5, 6], turn: -90, nudge: [0, -7] })).toBe("translate(5,6) rotate(-90) translate(0,-7)");
    expect(transformOf({ turn: 30, pivot: [1, 2], scale: [2, 3] })).toBe("rotate(30,1,2) scale(2,3)");
    expect(attrsOf({ path: "M0,0L1,1", end: "tip", clipTo: "c", style: { strokeWidth: 3.5, opacity: 1 } })).toEqual([["d", "M0,0L1,1"], ["clip-path", "url(#c)"], ["marker-end", "url(#tip)"], ["style", "stroke-width: 3.5; opacity: 1;"]]);
  });
  test("a whole scene: the root says what it is, text is escaped, runs become tspans, a raster an image", () => {
    const svg = toSVG({ w: 100, h: 50, class: "pic", label: "A & B", size: true, items: [
      { defs: [{ marker: [{ path: "M0,0L10,5L0,10z" }], id: "tip", box: "0 0 10 10", ref: [9, 5], mark: [12, 12], orient: "auto" }] },
      { g: [{ text: ["n", { t: "<2>", class: "given" }, { t: "e", shift: "sub" }], x: 4, y: 20, anchor: "middle" }], class: "lv", at: [1, 1] },
    ] });
    expect(svg).toBe('<svg class="pic" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100" height="50" role="img" aria-label="A &amp; B">'
      + '<defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="12" markerHeight="12" orient="auto"><path d="M0,0L10,5L0,10z"/></marker></defs>'
      + '<g class="lv" transform="translate(1,1)"><text x="4" y="20" text-anchor="middle">n<tspan class="given">&lt;2&gt;</tspan><tspan baseline-shift="sub" font-size="70%">e</tspan></text></g></svg>');
  });
  test("a run moved by dy is a tspan with its dy, and is measured at its own size and face (the Feynman names, v0.3.207)", () => {
    const item = { text: ["ν", { t: "e", class: "small", dy: 3.5, size: 0.7, face: "serif" as const }], x: 10, y: 20, face: "serif-italic" as const, size: 15 };
    expect(toSVG({ w: 1, h: 1, items: [item] })).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><text x="10" y="20">ν<tspan class="small" dy="3.5">e</tspan></text></svg>');
    const m = measure(item.text, { face: "serif-italic", size: 15 });
    near(m.width, 15 * advance("ν", "serif-italic")!.em + 10.5 * advance("e", "serif")!.em);
    expect(m.descent).toBeGreaterThan(measure("ν", { face: "serif-italic", size: 15 }).descent);
  });
  test("a file's sheet: its tokens put as a theme's colours, or their fallbacks; its faces first", () => {
    const css = ".a { fill: var(--ink, #111); stroke: var(--line, #ccc); font-family: \"IBM Plex Mono\", var(--mono, ui-monospace, monospace); }";
    expect(themed(css, { ink: "#000" })).toBe('.a { fill: #000; stroke: #ccc; font-family: "IBM Plex Mono", ui-monospace, monospace; }');
    const svg = toSVG({ w: 1, h: 1, items: [] }, { css, theme: { ink: "#000" }, fonts: "@font-face{font-family:x}" });
    expect(svg).toContain("<style>@font-face{font-family:x}.a { fill: #000;");
  });
});

describe("coordinates", () => {
  test("a group's transforms apply to what is in it, in SVG's order", () => {
    const m = matrixOf({ at: [10, 0], turn: 90 });
    const pts = toPoints({ w: 1, h: 1, items: [{ g: [{ line: [0, 0, 1, 0] }, { g: [{ circle: [1, 0, 2] }], at: [0, 5] }], at: [10, 0], turn: 90 }] });
    expect(m.map((x) => Math.round(x * 1e9) / 1e9)).toEqual([0, 1, -1, 0, 10, 0]);
    near(pts[0].points[1][0], 10); near(pts[0].points[1][1], 1);
    near(pts[1].centre![0], 5); near(pts[1].centre![1], 1);
  });
  test("a path's points: absolute and relative, H and V, closed back to its start", () => {
    expect(pathPoints("M10,20 l5,0 V30 h-5 z")).toEqual([[10, 20], [15, 20], [15, 30], [10, 30], [10, 20]]);
    expect(pathPoints("M0 0C1 2 3 4 5 6")).toEqual([[0, 0], [1, 2], [3, 4], [5, 6]]);
  });
});

describe("measures, from Plex's own widths", () => {
  test("the table is the seven faces at 1000 units to the em, the monospaced as one width", () => {
    expect(Object.keys(METRICS.faces).sort()).toEqual(["math", "mono", "mono-600", "sans", "sans-600", "serif", "serif-italic"]);
    expect(METRICS.upm).toBe(1000);
    expect(advance("M", "mono")!.em).toBe(0.6);
  });
  test("a label's width is its characters' advances; a sign the face lacks comes from Plex Math; none is missing", () => {
    const m = measure("486.3 nm", { face: "mono", size: 12 });
    near(m.width, 8 * 0.6 * 12, 1e-9);
    expect(m.missing).toEqual([]);
    const k = measure("|0⟩", { face: "mono", size: 14 });
    expect(k.faces.sort()).toEqual(["math", "mono"]);
    expect(measure("θ", { face: "mono" }).faces).toEqual(["math"]);
    expect(measure("θ", { face: "sans" }).faces).toEqual(["sans"]);
    expect(measure("中", { face: "sans" }).missing).toEqual(["中"]);
    near(measure([{ t: "e" }, { t: "2", shift: "sup" }], { face: "serif", size: 10 }).width, (advance("e", "serif")!.em + 0.7 * advance("2", "serif")!.em) * 10);
  });
  test("a text's box follows its anchor", () => {
    const w = measure("ab", { face: "sans", size: 10 }).width;
    expect(textBox({ text: "ab", x: 50, y: 20, anchor: "end", size: 10 }).x).toBeCloseTo(50 - w, 9);
    expect(textBox({ text: "ab", x: 50, y: 20, anchor: "middle", size: 10 }).x).toBeCloseTo(50 - w / 2, 9);
    expect(textBox({ text: "ab", x: 50, y: 20, size: 10 }).y).toBeCloseTo(20 - 7.8, 9);
  });
});

describe("placing labels", () => {
  test("a label takes its first place that touches nothing, else the one that touches least", () => {
    const line = [0, 10, 100, 10];
    const r = place([{ at: [[0, 5], [0, 20], [0, 40]], w: 30, h: 10 }, { at: [[0, 20], [40, 20]], w: 30, h: 10 }], { segments: [line] });
    expect(r.map((x) => x.index)).toEqual([1, 1]);
    expect(r.every((x) => x.clear)).toBe(true);
    const crowded = place([{ at: [[0, 5], [0, 6]], w: 30, h: 10 }], { segments: [line] });
    expect(crowded[0].clear).toBe(false);
  });
  test("a label turned along its line is tested as drawn, not by its upright box", () => {
    // a label turned 45 degrees, 7 px off the line it runs along: clear of it, though its upright box holds the line
    const frame = { at: [50, 50], turn: 45 }, local = { x: -20, y: -16, w: 40, h: 12 };
    const r = place([{ boxes: [{ x: 26, y: 26, w: 48, h: 48, frame, local }] }], { segments: [[0, 0, 100, 100]] });
    expect(r[0].clear).toBe(true);
  });
});

describe("a raster", () => {
  const raster = { box: [0, 0, 1, 1], cols: 2, rows: 2, values: [1, -1, 0.5, 0], ramp: { plus: ["--brand", "#0000ff"], minus: ["--c2", "#ff0000"], ground: ["--ground", "#ffffff"] } };
  test("signed: from the ground toward plus or minus by the square root of the density", () => {
    expect([...pixels(raster)]).toEqual([0, 0, 255, 255, 255, 0, 0, 255, 128, 128, 255, 255, 255, 255, 255, 255]);
    expect([...pixels(raster, { "--brand": [0, 255, 0] }).slice(0, 4)]).toEqual([0, 255, 0, 255]);
  });
  test("as a PNG, stored or deflated, its rows are the pixels", () => {
    for (const z of [undefined, (b: Uint8Array) => deflateSync(b)]) {
      const p = png(raster, {}, z);
      expect([...p.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      const v = new DataView(p.buffer, p.byteOffset);
      expect([v.getUint32(16), v.getUint32(20), p[24], p[25]]).toEqual([2, 2, 8, 2]);
      const idat = p.subarray(41, 41 + v.getUint32(33));
      expect([...inflateSync(idat)]).toEqual([0, 0, 0, 255, 255, 0, 0, 0, 128, 128, 255, 255, 255, 255]);
    }
  });
  test("toSVG puts it in as an image, or leaves it out to compare with a page", () => {
    const sc = { w: 1, h: 1, items: [{ raster }, { line: [0, 0, 1, 1] }] };
    expect(toSVG(sc)).toMatch(/<image x="0" y="0" width="1" height="1" preserveAspectRatio="none" href="data:image\/png;base64,/);
    expect(toSVG(sc, { rasters: false })).not.toContain("<image");
  });
});

describe("the same picture", () => {
  test("attribute order, a tenth of a pixel, a style's order, the namespace and a rect's x of 0 are forgiven", () => {
    const a = '<svg viewBox="0 0 10 10"><rect x="0" width="10" height="2.04" style="opacity: 0.873333; stroke-width: 3.2"></rect><text x="1">a &amp; b</text></svg>';
    const b = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect height="2" width="10.0" style="stroke-width: 3.2; opacity: 0.8733333333;"></rect><text x="1">a &amp; b</text></svg>';
    expect(differ(a, b)).toBeNull();
  });
  test("anything else is a different picture: a word, a number past a twentieth, an element", () => {
    const a = '<svg><text x="1">121.6 nm</text></svg>';
    expect(differ(a, '<svg><text x="1">121.7 nm</text></svg>')).not.toBeNull();
    expect(differ(a, '<svg><text x="1.06">121.6 nm</text></svg>')).not.toBeNull();
    expect(differ(a, '<svg><text x="1">121.6 nm</text><line></line></svg>')).not.toBeNull();
    expect(normal('<svg><style>.a{}</style><g class="x"></g></svg>')).toBe('<svg>\n  <g class="x">');
    expect(() => parse("<svg><g></svg>")).toThrow();
  });
});

// What the hardware shapes need of the layer
describe("a part of a drawing that is a link", () => {
  const scene: Scene = { w: 100, h: 40, items: [{ a: [{ rect: [10, 10, 30, 20], class: "box" }, { text: "GPU", x: 25, y: 24 }], href: "/gpu/0", class: "link", aria: { label: "GPU 0" } }] };
  test("is an <a> with its address around what it holds, in a file and on a page", () => {
    expect(toSVG(scene)).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><a class="link" href="/gpu/0" aria-label="GPU 0"><rect class="box" x="10" y="10" width="30" height="20"/><text x="25" y="24">GPU</text></a></svg>');
    const svg = toNodes(scene, fakeDoc) as unknown as FakeEl;
    expect(svg.childNodes[0].outerHTML).toStartWith('<a class="link" href="/gpu/0" aria-label="GPU 0"><rect');
  });
  test("its marks are counted as a group's are", () => expect(toPoints(scene).map((m) => m.kind)).toEqual(["rect", "text"]));
});

describe("a label cut to fit a width", () => {
  const w = (t: string) => measure(t, { face: "sans", size: 13 }).width;
  test("is itself when it fits", () => expect(fit("RTX 3060", 200, { face: "sans", size: 13 })).toBe("RTX 3060"));
  test("is cut, ends in …, and fits", () => {
    for (const width of [40, 60, 90, 130]) {
      const t = fit("NVIDIA GeForce RTX 3060 Laptop GPU", width, { face: "sans", size: 13 });
      expect(t.endsWith("…")).toBe(true);
      expect(w(t)).toBeLessThanOrEqual(width);
      expect(w(fit("NVIDIA GeForce RTX 3060 Laptop GPU", width + 30, { face: "sans", size: 13 }))).toBeGreaterThan(w(t));
    }
  });
  test("is cut at a space near its end, with no space before the …", () => {
    const t = fit("cb2 depth s61 resumed", w("cb2 depth s61 res") + 1, { face: "sans", size: 13 });
    expect(t).toBe("cb2 depth s61…");
  });
  test("is nothing when not even … fits", () => expect(fit("abc", 2, { face: "sans", size: 13 })).toBe(""));
});

describe("a button in a drawing (v0.3.299)", () => {
  const scene = (expanded: boolean): Scene => ({ w: 100, h: 40, items: [{ g: [
    { g: [{ rect: [0, 0, 40, 40], id: "face" }], id: "fold", class: "button", tab: 0, aria: { role: "button", label: "Hide 2", expanded: String(expanded) } },
    { g: [{ rect: [50, 0, 40, 40], id: "off-face" }], id: "off", tab: 0, aria: { role: "button", disabled: "true" } },
    { rect: [0, 0, 5, 5], id: "plain" }], id: "all" }] });
  test("an item's tab is its tab stop, written before its role and name", () => {
    expect(attrsOf({ g: [], tab: 0, aria: { role: "button", label: "Hide 2" } })).toEqual([["tabindex", "0"], ["role", "button"], ["aria-label", "Hide 2"]]);
    expect(attrsOf({ g: [], tab: -1 })).toEqual([["tabindex", "-1"]]);
    expect(attrsOf({ g: [] })).toEqual([]);
    expect(toSVG(scene(true))).toContain('<g id="fold" class="button" tabindex="0" role="button" aria-label="Hide 2" aria-expanded="true">');
  });
  test("a press reaches the page: a click on it or inside it, Enter and space in it, each once", () => {
    const ids = new Map<string, Element>(), svg = toNodes(scene(true), fakeDoc, ids) as unknown as FakeEl, el = (id: string) => ids.get(id) as unknown as FakeEl;
    const heard: string[] = [], stop = onPress(svg as unknown as Element, (b, e) => { heard.push(`${e.type}:${b.getAttribute("id")}`); });
    el("face").send("click");
    el("fold").send("click");
    expect(heard).toEqual(["click:fold", "click:fold"]);
    const enter = el("fold").send("keydown", { key: "Enter" }), space = el("fold").send("keydown", { key: " " });
    expect(heard.slice(2)).toEqual(["keydown:fold", "keydown:fold"]);
    expect([enter.defaultPrevented, space.defaultPrevented]).toEqual([true, true]);   // space does not scroll the page
    // not a press: another key, a key held down, a key or a click outside a button, a button that is off
    const tab = el("fold").send("keydown", { key: "Tab" });
    el("fold").send("keydown", { key: "Enter", repeat: true });
    el("plain").send("click"); el("plain").send("keydown", { key: "Enter" });
    el("off").send("click"); el("off-face").send("click"); el("off").send("keydown", { key: " " });
    expect([heard.length, tab.defaultPrevented]).toEqual([4, false]);
    // a button put in by a patch is heard with no more wiring; one whose state changed is the same node
    const fold = el("fold");
    patch(scene(false), ids, { doc: fakeDoc });
    expect([el("fold"), el("fold").getAttribute("aria-expanded"), el("fold").getAttribute("tabindex")]).toEqual([fold, "false", "0"]);
    el("fold").send("click");
    expect(heard.length).toBe(5);
    stop();
    el("fold").send("click"); el("fold").send("keydown", { key: "Enter" });
    expect(heard.length).toBe(5);
  });
});

describe("a label on several lines (wrap)", () => {
  const o = { face: "sans" as const, size: 13 }, w = (t: string) => measure(t, o).width;
  test("whole words on each line, and what is left cut onto the last", () => {
    const t = "about 0.4 units so far · 160 of 180 min left · 9.59 units an hour";
    expect(wrap(t, [1000], o)).toEqual([t]);
    const two = wrap(t, [200, 200], o);
    expect(two).toHaveLength(2);
    expect(two[1].endsWith("…")).toBe(false);
    expect(two.join(" ")).toBe(t);
    for (const l of two) expect(w(l)).toBeLessThanOrEqual(200);
    const cut = wrap(t, [120, 120], o);
    expect([cut[1].endsWith("…"), w(cut[1]) <= 120, t.startsWith(cut[0])]).toEqual([true, true, true]);
  });
  test("a first line too narrow for the first word is left empty when the next is wider; nothing gives no lines", () => {
    expect(wrap("cb2-depth-20261205-depth-s61 step 7", [40, 300], o)).toEqual(["", "cb2-depth-20261205-depth-s61 step 7"]);
    expect(wrap("supercalifragilistic and more", [60, 60, 60], o)[0].endsWith("…")).toBe(true);
    expect(wrap("  ", [100, 100], o)).toEqual([]);
  });
});

describe("a drawing updated in place", () => {
  const draw = (used: number, word: string, state: "busy" | "idle"): Scene => ({ w: 200, h: 60, label: `gpu ${word}`, items: [
    { g: [{ rect: [0, 50, 200 * used, 6], class: "fill", id: "fill" }, { text: word, x: 4, y: 20, id: "word" },
      state === "busy" ? { circle: [180, 10, 5], class: "status busy", id: "mark" } : { path: "M175 5L185 15", class: "status failed", id: "mark" }], id: "gpu", data: { state } },
    { text: "still", x: 4, y: 40 },
  ] });
  test("sets each node with an id from its item, and keeps the nodes it can", () => {
    const ids = new Map<string, Element>(), svg = toNodes(draw(0.2, "busy", "busy"), fakeDoc, ids) as unknown as FakeEl;
    const kept = ids.get("gpu"), plain = svg.childNodes[1];
    const changed = patch(draw(0.7, "idle now", "busy"), ids, { doc: fakeDoc, svg: svg as unknown as Element });
    expect(changed).toEqual(["gpu", "fill", "word"]);
    expect(ids.get("gpu")).toBe(kept!);
    expect(svg.childNodes[1]).toBe(plain);
    expect(ids.get("fill")!.getAttribute("width")).toBe("140");
    expect(ids.get("word")!.textContent).toBe("idle now");
    expect(svg.getAttribute("aria-label")).toBe("gpu idle now");
    // what a patch leaves is what toNodes makes of the new scene
    expect(svg.outerHTML).toBe((toNodes(draw(0.7, "idle now", "busy"), fakeDoc) as unknown as FakeEl).outerHTML);
  });
  test("an item whose kind changed is put in place of its node; an attribute it no longer has is taken off", () => {
    const ids = new Map<string, Element>(), svg = toNodes({ w: 10, h: 10, items: [{ circle: [5, 5, 2], id: "m", class: "x", data: { a: 1 } }] }, fakeDoc, ids) as unknown as FakeEl;
    expect(patch({ w: 10, h: 10, items: [{ circle: [5, 5, 3], id: "m" }] }, ids, { doc: fakeDoc })).toEqual(["m"]);
    expect(ids.get("m")!.getAttributeNames()).toEqual(["id", "cx", "cy", "r"]);
    expect(patch({ w: 10, h: 10, items: [{ path: "M0 0L1 1", id: "m" }] }, ids, { doc: fakeDoc })).toEqual(["m"]);
    expect((svg.childNodes[0] as FakeEl).localName).toBe("path");
    expect(ids.get("m")).toBe(svg.childNodes[0] as unknown as Element);
  });
  test("nothing changed is said as nothing, and nothing is written", () => {
    const ids = new Map<string, Element>(), s = draw(0.5, "busy", "busy");
    toNodes(s, fakeDoc, ids);
    FakeEl.writes = 0;
    expect(patch(s, ids, { doc: fakeDoc })).toEqual([]);
    expect(FakeEl.writes).toBe(0);
  });
  // V0.3.297 built everything inside an item with an id again at every call
  test("what is inside a group keeps its nodes: only the attribute and the text node that differ are written", () => {
    const ids = new Map<string, Element>(), svg = toNodes(draw(0.2, "busy", "busy"), fakeDoc, ids) as unknown as FakeEl;
    const nodes = ["gpu", "fill", "word", "mark"].map((id) => ids.get(id)), words = (ids.get("word") as unknown as FakeEl).childNodes[0];
    FakeEl.writes = 0;
    patch(draw(0.7, "idle now", "busy"), ids, { doc: fakeDoc, svg: svg as unknown as Element });
    expect(FakeEl.writes).toBe(3);   // the fill's width, the word's text node, the picture's name for a reader
    expect(["gpu", "fill", "word", "mark"].map((id) => ids.get(id))).toEqual(nodes);
    expect((ids.get("word") as unknown as FakeEl).childNodes[0]).toBe(words);
    expect(svg.outerHTML).toBe((toNodes(draw(0.7, "idle now", "busy"), fakeDoc) as unknown as FakeEl).outerHTML);
  });
  test("inside a group, an item whose kind changed is the only node put in place of another", () => {
    const ids = new Map<string, Element>(), svg = toNodes(draw(0.2, "busy", "busy"), fakeDoc, ids) as unknown as FakeEl;
    const [gpu, fill, word, mark] = ["gpu", "fill", "word", "mark"].map((id) => ids.get(id));
    expect(patch(draw(0.2, "busy", "idle"), ids, { doc: fakeDoc })).toEqual(["gpu", "mark"]);
    expect(["gpu", "fill", "word"].map((id) => ids.get(id))).toEqual([gpu, fill, word]);
    expect(ids.get("mark")).not.toBe(mark!);
    expect((ids.get("mark") as unknown as FakeEl).localName).toBe("path");
    expect(svg.outerHTML).toBe((toNodes(draw(0.2, "busy", "idle"), fakeDoc) as unknown as FakeEl).outerHTML);
  });
  const list = (...items: Item[]): Scene => ({ w: 10, h: 10, items: [{ g: items, id: "all" }] });
  const dot = (id: string, r = 1): Item => ({ circle: [0, 0, r], id });
  test("an item that comes or goes inside a group: the others keep their nodes and their order, and a node that went is forgotten", () => {
    const ids = new Map<string, Element>(), svg = toNodes(list(dot("a"), dot("b"), dot("c")), fakeDoc, ids) as unknown as FakeEl;
    const [a, b, c] = ["a", "b", "c"].map((id) => ids.get(id));
    FakeEl.writes = 0;
    expect(patch(list(dot("a"), dot("c")), ids, { doc: fakeDoc })).toEqual(["all"]);
    expect([FakeEl.writes, ids.has("b"), ids.get("a"), ids.get("c")]).toEqual([1, false, a, c]);
    expect(patch(list(dot("n"), dot("a"), dot("c", 2)), ids, { doc: fakeDoc })).toEqual(["all", "n", "c"]);
    expect([ids.get("a"), ids.get("c")]).toEqual([a, c]);
    expect(svg.outerHTML).toBe((toNodes(list(dot("n"), dot("a"), dot("c", 2)), fakeDoc) as unknown as FakeEl).outerHTML);
    // another order: the same nodes, moved
    FakeEl.writes = 0;
    expect(patch(list(dot("c", 2), dot("n"), dot("a")), ids, { doc: fakeDoc })).toEqual(["all"]);
    expect([FakeEl.writes, ids.get("a"), ids.get("c")]).toEqual([1, a, c]);
    expect((ids.get("all") as unknown as FakeEl).childNodes.map((n) => (n as FakeEl).getAttribute("id"))).toEqual(["c", "n", "a"]);
    expect(b).toBeDefined();
  });
  test("items with no id inside one with an id keep their nodes by their place, when they are the same element", () => {
    const at = (r: number, t: string, last: Item): Scene => list({ circle: [0, 0, r] }, { text: t, x: 0, y: 0 }, last);
    const ids = new Map<string, Element>(), svg = toNodes(at(1, "one", { rect: [0, 0, 1, 1] }), fakeDoc, ids) as unknown as FakeEl;
    const before = [...(ids.get("all") as unknown as FakeEl).childNodes];
    patch(at(2, "two", { path: "M0 0" }), ids, { doc: fakeDoc });
    const after = (ids.get("all") as unknown as FakeEl).childNodes;
    expect([after[0], after[1]]).toEqual([before[0], before[1]]);
    expect(after[2]).not.toBe(before[2]);
    expect(svg.outerHTML).toBe((toNodes(at(2, "two", { path: "M0 0" }), fakeDoc) as unknown as FakeEl).outerHTML);
  });
  test("a link that loses its address, and gets one again, is the same element", () => {
    const card = (href?: string): Scene => ({ w: 10, h: 10, items: [{ a: [{ rect: [0, 0, 5, 5], id: "box" }], id: "card", ...(href ? { href, class: "link" } : {}) }] });
    const ids = new Map<string, Element>(), svg = toNodes(card("/runs/1"), fakeDoc, ids) as unknown as FakeEl;
    const [el, box] = [ids.get("card"), ids.get("box")];
    FakeEl.writes = 0;
    expect(patch(card(), ids, { doc: fakeDoc })).toEqual(["card"]);
    expect([FakeEl.writes, ids.get("card"), ids.get("box"), (el as unknown as FakeEl).localName, el!.getAttribute("href")]).toEqual([2, el, box, "a", null]);
    expect(toSVG(card())).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><a id="card"><rect id="box" x="0" y="0" width="5" height="5"/></a></svg>');
    patch(card("/runs/2"), ids, { doc: fakeDoc });
    expect([ids.get("card"), el!.getAttribute("href")]).toEqual([el, "/runs/2"]);
    expect(svg.outerHTML).toBe((toNodes(card("/runs/2"), fakeDoc) as unknown as FakeEl).outerHTML);
  });
  test("a label of several runs: the same runs keep their nodes and are given their words; other runs are written again", () => {
    const label = (...text: (string | { t: string; shift: "sub" })[]): Scene => ({ w: 10, h: 10, items: [{ text, x: 0, y: 0, id: "l" }] });
    const ids = new Map<string, Element>(), svg = toNodes(label("m", { t: "W", shift: "sub" }), fakeDoc, ids) as unknown as FakeEl;
    const runs = [...(ids.get("l") as unknown as FakeEl).childNodes];
    FakeEl.writes = 0;
    patch(label("m", { t: "Z", shift: "sub" }), ids, { doc: fakeDoc });
    expect([FakeEl.writes, ...(ids.get("l") as unknown as FakeEl).childNodes]).toEqual([1, ...runs]);
    expect(ids.get("l")!.textContent).toBe("mZ");
    patch(label("mass"), ids, { doc: fakeDoc });
    expect(svg.outerHTML).toBe((toNodes(label("mass"), fakeDoc) as unknown as FakeEl).outerHTML);
  });
});
