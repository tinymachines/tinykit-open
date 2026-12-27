// Feynman diagrams from text (widgets/feynman.js, widgets/feynman-sm.js): the spec's seven starter diagrams read,
// pass the five rules and give the order, loops, cells and amplitude the spec says; diagrams the Standard Model does
// not allow say which rule and which vertex; the layout and the drawing hold their shape.
import { describe, expect, test } from "bun:test";
import { check, derive, draw, label, labelHTML, layout, parse, read, sceneOf, withSubscripts, H, W } from "../src/widgets/feynman.js";
import { measure, toPoints, toSVG } from "../src/widgets/vector/scene.js";
import { SM, STARTERS, PARTICLES, coupled } from "../src/widgets/feynman-sm.js";
import { readFileSync } from "node:fs";
import { TEXTS } from "./feynman-texts.ts";

const starter = (id: string) => read(STARTERS.find((s) => s.id === id)!.text, SM);
const cells = (r: { cells: { a: string; b: string }[] }) => r.cells.map((c) => `${c.a}-${c.b}`);

describe("the text", () => {
  test("beta decay is the spec's graph", () => {
    const { diagram: d, problems } = parse("Beta decay\nd       in -> a\nu       a -> out\nW-      a -> b\ne       b -> out\n~nu_e   b -> out\n", SM);
    expect(problems).toEqual([]);
    expect(d.name).toBe("Beta decay");
    expect(d.lines.map((l) => [l.particle, l.anti, l.kind, l.from, l.to])).toEqual([
      ["d", false, "in", null, "a"], ["u", false, "out", "a", null], ["W", true, "internal", "a", "b"], ["e", false, "out", "b", null], ["nu_e", true, "out", "b", null]]);
    expect(d.vertices).toEqual([{ id: "a", lines: ["l1", "l2", "l3"] }, { id: "b", lines: ["l3", "l4", "l5"] }]);
  });
  test("other ways to write a particle, comments, blank lines and a place", () => {
    const { diagram: d, problems } = parse("# a note\n\nx\ne+ in -> a   # the positron\ne- in -> a\nphoton a -> out\nat a 40 60\n", SM);
    expect(problems).toEqual([]);
    expect(d.lines.map((l) => [l.particle, l.anti])).toEqual([["e", true], ["e", false], ["photon", false]]);
    expect(d.at!.a).toMatchObject({ x: 40, y: 60 });
    // a particle that is its own antiparticle has no anti
    expect(parse("x\n~photon in -> a\ne in -> a\ne a -> out", SM).diagram.lines[0].anti).toBe(false);
  });
  test("what cannot be read is said with its line", () => {
    const said = (t: string) => parse(t, SM).problems.map((p) => `${p.code}@${p.line}`);
    expect(said("x\nfoo in -> a")).toEqual(["particle@2"]);
    expect(said("x\ne in -> a\nnot a line")).toEqual(["syntax@3"]);
    expect(said("x\ne in -> out")).toEqual(["no-vertex@2"]);
    expect(said("x\ne in -> a\nat b 10 10")).toEqual(["at-vertex@3"]);
    expect(said("x\ne in -> a\nat a 10 400")).toEqual(["at-range@3"]);
    expect(said("x\ne in -> 9a")).toEqual(["vertex-name@2"]);
    expect(said("")).toEqual(["empty@0"]);
  });
});

describe("the seven starters", () => {
  const want: [string, number, number][] = [["electron-scattering", 2, 0], ["muon-pair", 2, 0], ["beta-decay", 2, 0], ["magnetic-moment", 3, 1],
    ["vacuum-polarization", 2, 1], ["gluon-fusion", 3, 1], ["higgs-to-photons", 3, 1]];
  test("there are seven, in the spec's order", () => expect(STARTERS.map((s) => s.id)).toEqual(want.map((w) => w[0])));
  for (const [id, order, loops] of want) test(`${id}: legal, order ${order}, ${loops} loop${loops === 1 ? "" : "s"}`, () => {
    const r = starter(id);
    expect(r.problems).toEqual([]);
    expect([r.ok, r.order, r.loops]).toEqual([true, order, loops]);
    expect(r.amplitude).not.toBeNull();
    expect(r.svg.startsWith("<svg")).toBe(true);
  });
  test("beta decay lights the cells the spec names and shows the W's mass under the line", () => {
    const r = starter("beta-decay");
    expect(cells(r)).toEqual(["u-d", "u-e", "u-nu_e", "u-W", "d-e", "d-nu_e", "d-W", "e-nu_e", "e-W", "nu_e-W"]);
    expect(r.cells.find((c) => c.a === "u" && c.b === "d")).toEqual({ a: "u", b: "d", vertices: ["a"], lines: [] });
    expect(r.cells.find((c) => c.a === "d" && c.b === "e")).toEqual({ a: "d", b: "e", vertices: [], lines: ["l3"] });
    expect(r.amplitude!.text).toBe("M ~ (g/√2·V_ud) · (g/√2) · 1/(q² − m_W²)");
    expect(r.amplitude!.tex).toContain("\\frac{1}{q^{2}-m_W^{2}}");
  });
  test("electron scattering is two photon vertices and a massless line", () => {
    const r = starter("electron-scattering");
    expect(cells(r)).toEqual(["e-e", "e-photon"]);
    expect(r.amplitude!.text).toBe("M ~ (e) · (e) · 1/q²");
  });
  test("the loop diagrams use no cell for the pair they join: gluon and Higgs, Higgs and photon are the chart's rings", () => {
    expect(cells(starter("gluon-fusion"))).toEqual(["t-t", "t-gluon", "t-H"]);
    expect(cells(starter("higgs-to-photons"))).toEqual(["photon-W", "W-W", "W-H"]);
    expect(coupled("gluon", "H")).toEqual({ vertex: false, through: [] });
  });
  test("a Higgs to two photons through a top loop is legal too", () => {
    const r = read("x\nH in -> a\nt a -> b\nt b -> c\nt c -> a\nphoton b -> out\nphoton c -> out", SM);
    expect([r.ok, r.order, r.loops]).toEqual([true, 3, 1]);
  });
});

describe("the rules", () => {
  const broke = (t: string) => read(`x\n${t}`, SM).problems.map((p) => `${p.rule}:${p.code}@${p.vertex}`);
  test("1: a vertex not in the table, and a vertex of two or five lines", () => {
    expect(broke("e in -> a\ne a -> out\nH a -> out\nH a -> out")).toEqual(["1:not-allowed@a"]);
    expect(broke("e in -> a\ne a -> out")).toEqual(["1:legs@a"]);
    expect(broke("gluon in -> a\ngluon in -> a\ngluon a -> out\ngluon a -> out\ngluon a -> out")).toEqual(["1:legs@a"]);
    expect(broke("nu_e in -> a\nnu_e a -> out\nH a -> out")).toEqual(["1:not-allowed@a"]);   // a massless neutrino has no Higgs vertex
    expect(broke("e in -> a\nnu_mu a -> out\nW- a -> out")).toEqual(["1:not-allowed@a"]);    // a lepton keeps its own neutrino
  });
  test("3: charge", () => {
    const p = read("x\nd in -> a\nd a -> out\nW- a -> out", SM).problems;
    expect(p.map((q) => q.rule)).toEqual([1, 3]);
    expect(p[1].message).toBe("Vertex a: charge is not conserved. −1/3 comes in and −4/3 goes out.");
    expect(p[1].data).toMatchObject({ vertex: "a", in: "−1/3", out: "−4/3" });
  });
  test("4: a matter line that stops, for quarks and for leptons", () => {
    expect(broke("u in -> a\ne a -> out\nphoton a -> out")).toEqual(["1:not-allowed@a", "3:charge@a", "4:quark@a", "4:lepton@a", "5:colour@a"]);
    expect(broke("e in -> a\ne in -> a\nphoton a -> out")).toEqual(["1:not-allowed@a", "3:charge@a", "4:lepton@a"]);
  });
  test("5: colour that ends", () => expect(broke("e in -> a\ne a -> out\ngluon a -> out")).toEqual(["1:not-allowed@a", "5:colour@a"]));
  test("2: a graph whose lines and vertices disagree", () => {
    const d = parse(STARTERS[0].text, SM).diagram;
    d.vertices[0].lines = d.vertices[0].lines.slice(1);
    expect(check(d, SM).some((p) => p.rule === 2 && p.code === "ends")).toBe(true);
  });
  test("a W turns one quark into another and keeps the line whole; a rule is named once a vertex", () => {
    expect(read("x\nt in -> a\nb a -> out\nW+ a -> out", SM).ok).toBe(true);
    expect(read("x\n~b in -> a\n~t a -> out\nW+ a -> out", SM).ok).toBe(true);
    expect(read("x\nW+ in -> a\nW- in -> a\nphoton a -> out\nZ a -> out", SM).ok).toBe(true);
  });
});

describe("the table", () => {
  test("is the spec's list and nothing else", () => {
    const kinds = (k: string) => SM.vertices.filter((v) => v.kind === k).length;
    // 9 charged matter particles with a photon, 6 quarks with a gluon, 12 matter particles with a Z, 9 quark pairs and 3
    // lepton pairs with a W (each with its mirror), 9 massive matter particles with a Higgs; 2, 6 and 6 of bosons alone
    expect([kinds("photon"), kinds("gluon"), kinds("Z"), kinds("W"), kinds("H"), kinds("gluons"), kinds("electroweak"), kinds("higgs")]).toEqual([9, 6, 12, 24, 9, 2, 6, 6]);
    for (const v of SM.vertices) {
      expect(v.legs.length === 3 || v.legs.length === 4).toBe(true);
      // every vertex in the table conserves charge
      expect(v.legs.reduce((s, t) => s + SM.particles[t.replace("~", "")].charge * (t.startsWith("~") ? -1 : 1), 0)).toBe(0);
    }
  });
  test("the coupling matrix can be read off it", () => {
    expect(coupled("e", "photon").vertex).toBe(true);
    expect(coupled("nu_e", "photon").vertex).toBe(false);
    expect(coupled("u", "d")).toEqual({ vertex: true, through: ["photon", "gluon", "W", "Z", "H"] });
    expect(coupled("e", "nu_e")).toEqual({ vertex: true, through: ["W", "Z"] });
    expect(coupled("nu_e", "nu_mu")).toEqual({ vertex: false, through: ["W", "Z"] });
    expect(coupled("gluon", "gluon").vertex).toBe(true);
    expect(coupled("photon", "photon").vertex).toBe(true);   // W W photon photon
    expect(coupled("photon", "gluon")).toEqual({ vertex: false, through: [] });
  });
});

describe("the drawing", () => {
  test("an exchange stands upright, an annihilation lies flat, and everything is inside the frame", () => {
    const at = (id: string) => layout(parse(STARTERS.find((s) => s.id === id)!.text, SM).diagram);
    const ex = at("electron-scattering"), an = at("muon-pair");
    expect(Math.abs(ex.vertices.a.x - ex.vertices.b.x)).toBeLessThan(1);
    expect(ex.vertices.a.y).toBeLessThan(ex.vertices.b.y);
    expect(Math.abs(an.vertices.a.y - an.vertices.b.y)).toBeLessThan(1);
    expect(an.vertices.a.x).toBeLessThan(an.vertices.b.x);
    for (const s of STARTERS) {
      const l = layout(parse(s.text, SM).diagram), pts = [...Object.values(l.vertices), ...Object.values(l.ends)];
      for (const p of pts) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(W); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(H); }
      const vs = Object.values(l.vertices);
      for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) expect(Math.hypot(vs[i].x - vs[j].x, vs[i].y - vs[j].y)).toBeGreaterThan(30);
    }
  });
  test("a vertex placed by hand stays where it was put", () => {
    const l = layout(parse(`${STARTERS[2].text}\nat a 25 30\nat b 75 70`, SM).diagram);
    expect(l.vertices.a.x).toBeLessThan(l.vertices.b.x);
    expect(Math.round(l.vertices.a.y)).toBe(Math.round(22 + 0.3 * (H - 44)));
  });
  test("a diagram with no line in or out is stood on a ring, not a point", () => {
    const l = layout(parse("x\ne a -> b\n~e a -> b\nphoton a -> b", SM).diagram);
    expect(Math.hypot(l.vertices.a.x - l.vertices.b.x, l.vertices.a.y - l.vertices.b.y)).toBeGreaterThan(40);
  });
  test("matter is a line with an arrow, a photon a wave, a gluon a coil, a Higgs dashes; an antiparticle a bar or a sign", () => {
    const svg = starter("gluon-fusion").svg, count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
    expect(count(svg, /class="ln curly"/g)).toBe(2);
    expect(count(svg, /class="ln plain"/g)).toBe(3);
    expect(count(svg, /class="ln dashed"/g)).toBe(1);
    expect(count(svg, /class="arrow"/g)).toBe(3);
    expect(count(svg, /class="dot"/g)).toBe(3);
    const beta = starter("beta-decay").svg;
    expect(count(beta, /class="ln wavy"/g)).toBe(1);
    expect(count(beta, /class="bar"/g)).toBe(1);                 // over the antineutrino
    expect(beta).toContain(">−</tspan>");                    // W-minus and the electron carry their sign
    expect(count(starter("muon-pair").svg, /class="bar"/g)).toBe(0);   // e+ and mu+ are told by the sign
    expect(count(svg, /NaN|undefined/g) + count(beta, /NaN|undefined/g)).toBe(0);
  });
  test("a vertex that broke a rule is ringed, and the name cannot break out of the picture", () => {
    const r = read('<b>"x"\ne in -> a\ne a -> out\ngluon a -> out', SM);
    expect((r.svg.match(/class="bad"/g) ?? []).length).toBe(1);
    expect(r.svg).toContain('aria-label="&lt;b&gt;&quot;x&quot;"');
    expect(r.amplitude).toBeNull();
  });
  test("derive and draw take the graph itself, as the spec writes it", () => {
    const d = { name: "by hand", lines: [{ id: "p", particle: "photon", anti: false, kind: "in" as const, from: null, to: "v" }, { id: "e1", particle: "e", anti: false, kind: "out" as const, from: "v", to: null },
      { id: "e2", particle: "e", anti: true, kind: "out" as const, from: "v", to: null }], vertices: [{ id: "v", lines: ["p", "e1", "e2"] }] };
    expect(check(d, SM)).toEqual([]);
    expect(derive(d, SM)).toMatchObject({ order: 1, loops: 0, pieces: 1 });
    expect(draw(d, SM)).toContain('data-vertex="v"');
  });
});

describe("names and labels (v0.3.203)", () => {
  test("the muon and tau neutrinos are never a u and a t: plain text says νμ, HTML and the drawing lower the generation", () => {
    expect([label(SM, "nu_e"), label(SM, "nu_mu"), label(SM, "nu_tau", true)]).toEqual(["νₑ", "νμ", "ν̄τ"]);
    expect(labelHTML(SM, "nu_mu")).toBe("ν<sub>μ</sub>");
    expect(labelHTML(SM, "nu_e", true)).toBe("ν̄<sub>e</sub>");
    expect(labelHTML(SM, "e", true)).toBe("e⁺");
    expect(withSubscripts(`${label(SM, "nu_e", true)} and ${label(SM, "nu_tau")} <b>`)).toBe("ν̄<sub>e</sub> and ν<sub>τ</sub> &lt;b&gt;");
    const svg = read("x\nmu in -> a\nnu_mu a -> out\nW- a -> out", SM).svg;
    expect(svg).toContain('<tspan class="small" dy="3.5">μ</tspan>');
    expect(svg).not.toMatch(/[ᵤₜ]/);
  });
  const legs = (o1: string, o2: string) => `x\ne in -> a 1\ne a -> out ${o1}\ne in -> b 2\ne b -> out ${o2}\nphoton a -> b`;
  test("a line in or out may carry a label; the text without labels reads as it did", () => {
    const { diagram: d, problems } = parse(legs("1", "2"), SM);
    expect(problems).toEqual([]);
    expect(d.lines.map((l) => l.label ?? "-")).toEqual(["1", "1", "2", "2", "-"]);
    expect("label" in parse(STARTERS[2].text, SM).diagram.lines[0]).toBe(false);
    const said = (t: string) => parse(t, SM).problems.map((p) => `${p.code}@${p.line}`);
    expect(said("x\ne in -> a 1\ne a -> b 2\ne b -> out")).toEqual(["label-internal@3"]);
    expect(said("x\ne in -> a 1\n~e in -> a 1\nphoton a -> out")).toEqual(["label-twice@3"]);
    expect(said("x\ne in -> a a+b\ne a -> out")).toEqual(["label@2"]);
    expect(said("x\ne in -> a 1 2")).toEqual(["syntax@2"]);
  });
  test("labels change nothing the checker sees: the same rules, order, loops, cells and amplitude", () => {
    const strip = (r: ReturnType<typeof read>) => ({ ok: r.ok, problems: r.problems, order: r.order, loops: r.loops, cells: r.cells, amplitude: r.amplitude });
    const bare = read("x\ne in -> a\ne a -> out\ne in -> b\ne b -> out\nphoton a -> b", SM);
    expect(strip(read(legs("1", "2"), SM))).toEqual(strip(bare));
    expect(strip(read(legs("2", "1"), SM))).toEqual(strip(bare));
  });
  test("the same labels on both sides draw the plain picture; two swapped draw it crossed, the vertices where they were", () => {
    const bare = layout(parse("x\ne in -> a\ne a -> out\ne in -> b\ne b -> out\nphoton a -> b", SM).diagram);
    const plain = layout(parse(legs("1", "2"), SM).diagram), crossed = layout(parse(legs("2", "1"), SM).diagram);
    expect(plain).toEqual(bare);
    expect(crossed.vertices).toEqual(bare.vertices);
    expect(crossed.vertices.a.y).toBeLessThan(crossed.vertices.b.y);
    expect(crossed.ends.l2.y).toBeGreaterThan(crossed.ends.l4.y);     // a's outgoing line goes down, b's goes up: they cross
    const svg = read(legs("2", "1"), SM).svg;
    expect((svg.match(/class="leg"/g) ?? []).length).toBe(4);
    expect(svg).not.toMatch(/NaN|undefined/);
    // the two outgoing lines cross at their middles, so their arrows and names move toward the free ends, apart
    const arrows = [...svg.matchAll(/class="arrow" d="M([\d.]+) ([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    for (let i = 0; i < arrows.length; i++) for (let j = i + 1; j < arrows.length; j++) expect(Math.hypot(arrows[i][0] - arrows[j][0], arrows[i][1] - arrows[j][1])).toBeGreaterThan(12);
  });
});

describe("the pictures, held byte for byte", () => {
  // test/fixtures/feynman-pictures.json: every picture below as draw() wrote it before the drawing moved onto the
  // vector layer. A picture changed on purpose is taken again by hand and said in the commit.
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/feynman-pictures.json", import.meta.url), "utf8")) as { entries: { id: string; text: string; svg: string }[] };
  test("the fixture has the seven starters and every text besides", () => {
    expect(fixture.entries.map((e) => e.id)).toEqual([...STARTERS.map((s) => s.id), ...TEXTS(PARTICLES).map((t) => t.id)]);
    expect(fixture.entries.map((e) => e.text)).toEqual([...STARTERS.map((s) => s.text), ...TEXTS(PARTICLES).map((t) => t.text)]);
  });
  for (const e of fixture.entries) test(`${e.id}: the same SVG, byte for byte`, () => expect(read(e.text, SM).svg).toBe(e.svg));
});

describe("the names, measured on the vector layer (v0.3.207)", () => {
  test("every particle's name, generation and sign is in Plex Serif, nothing missing and nothing from Plex Math", () => {
    for (const p of PARTICLES as { sym: string; sub?: string; sup?: string[] }[]) {
      const it = measure(p.sym, { face: "serif-italic", size: 15 }), small = [p.sub ?? "", ...(p.sup ?? [])].join("");
      expect([p.sym, it.missing, it.faces]).toEqual([p.sym, [], ["serif-italic"]]);
      if (small) expect([p.sym, measure(small, { face: "serif", size: 10.5 }).faces]).toEqual([p.sym, ["serif"]]);
    }
  });
  test("the scene is the picture: toSVG(sceneOf()) is draw(), and toPoints() finds each vertex where the SVG puts it", () => {
    const { diagram } = parse(STARTERS[2].text, SM), sc = sceneOf(diagram, SM);
    expect(toSVG(sc)).toBe(draw(diagram, SM));
    const dots = toPoints(sc).filter((m) => m.class === "dot").map((m) => m.centre);
    expect(dots).toEqual(Object.values(layout(diagram).vertices).map((v) => [Math.round(v.x * 10) / 10, Math.round(v.y * 10) / 10]));
  });
});
