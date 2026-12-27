// Feynman diagrams from text (docs/feynman.md). A diagram is written one line of text per line of the diagram, in the direction of time:
//
//   Beta decay                 the first line that is not a diagram line is its name
//   d       in -> a            a down quark comes in and ends at the vertex called a
//   u       a -> out           vertices are named by use
//   W-      a -> b             an internal line; W- is the antiparticle of W+
//   e       b -> out
//   ~nu_e   b -> out           ~ marks an antiparticle
//   at a 30 40                 optional: put vertex a at 30% across and 40% down
//
// A line in or out may end with a label of its own, as in "e a -> out 2". Labelled lines are set in the order of
// their labels, top to bottom, on their side of the picture; the vertices stay where the unlabelled picture puts
// them, so swapping two outgoing labels draws the crossed diagram. A label changes nothing the checker sees.
//
// read(text, theory) does all of it: parse to the spec's graph, check it against the theory's vertex table (which
// rule failed and at which vertex, in words), work out the order, the loops, the cells of the coupling matrix the
// diagram uses and the amplitude skeleton, lay it out and draw it as SVG. Each step is also exported on its own.
// The theory (the particles and the allowed vertices) is passed in: widgets/feynman-sm.js is the Standard Model.
//
// Plain JavaScript with no DOM: it runs in a page, a worker, a test or a build script. The picture is a scene on the
// kit's vector layer (widgets/vector/scene.js): sceneOf() lays it out and toSVG() writes it, so the same drawing can
// also go onto a page as nodes or out as coordinates. Its one import is that layer. The element that puts it on a
// page is widgets/tc-feynman.js.
import { measure, toSVG } from "./vector/scene.js";

// ---------------------------------------------------------------- reading the text
const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const LEG = /^[\p{L}\p{N}_'′]{1,4}$/u;

/** The text as the spec's graph: { name, lines, vertices, at }, with what could not be read as problems (rule 0). */
export function parse(text, theory) {
  const d = { name: "", lines: [], vertices: [], at: {} }, problems = [], order = [];
  const bad = (code, n, message, data = {}) => problems.push({ rule: 0, code, line: n, message, data: { n, ...data } });
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const n = i + 1, s = raw.replace(/#.*$/, "").trim();
    if (!s) return;
    let m = s.match(/^at\s+(\S+)\s+(-?[\d.]+)\s+(-?[\d.]+)$/);
    if (m) {
      const x = +m[2], y = +m[3];
      if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) bad("at-range", n, `Line ${n}: a place is two numbers from 0 to 100, across and down.`);
      else d.at[m[1]] = { x, y, n };
      return;
    }
    m = s.match(/^(\S+)\s+(\S+)\s*->\s*(\S+)(?:\s+(\S+))?$/);
    if (!m) {
      if (!d.name && !d.lines.length) { d.name = s; return; }
      return bad("syntax", n, `Line ${n}: "${s}" is not a line of a diagram. Write a particle, then where it starts and ends, as in "e in -> a".`, { text: s });
    }
    const [, word, a, b, tag] = m, known = (theory.aliases ?? {})[word];
    const anti = known ? known[1] : word.startsWith("~"), id = known ? known[0] : word.replace(/^~/, "");
    const p = theory.particles[id];
    if (!p) return bad("particle", n, `Line ${n}: there is no particle called "${word}".`, { name: word });
    const from = a === "in" ? null : a, to = b === "out" ? null : b;
    for (const v of [from, to]) if (v !== null && (!NAME.test(v) || v === "in" || v === "out")) return bad("vertex-name", n, `Line ${n}: "${v}" cannot name a vertex. A line starts at "in" or a vertex and ends at a vertex or "out".`, { name: v });
    if (from === null && to === null) return bad("no-vertex", n, `Line ${n}: a line must touch a vertex. This one runs from in to out.`);
    const kind = from === null ? "in" : to === null ? "out" : "internal";
    if (tag !== undefined) {
      if (!LEG.test(tag)) return bad("label", n, `Line ${n}: "${tag}" cannot be a label. A label is one to four letters or digits, as in "1" or "p1".`, { label: tag });
      if (kind === "internal") return bad("label-internal", n, `Line ${n}: only a line coming in or going out can carry a label, and this one runs between two vertices.`, { label: tag });
      if (d.lines.some((l) => l.kind === kind && l.label === tag)) return bad("label-twice", n, `Line ${n}: another line on the same side already carries the label "${tag}".`, { label: tag });
    }
    const line = { id: `l${d.lines.length + 1}`, particle: id, anti: anti && !p.self, kind, from, to, n, ...(tag !== undefined ? { label: tag } : {}) };
    d.lines.push(line);
    for (const v of [from, to]) if (v !== null && !order.includes(v)) order.push(v);
  });
  d.vertices = order.map((id) => ({ id, lines: d.lines.filter((l) => l.from === id || l.to === id).map((l) => l.id) }));
  for (const [v, at] of Object.entries(d.at)) if (!order.includes(v)) { bad("at-vertex", at.n, `Line ${at.n}: no line touches a vertex called "${v}".`, { vertex: v }); delete d.at[v]; }
  if (!d.lines.length && !problems.length) problems.push({ rule: 0, code: "empty", line: 0, message: "There are no lines yet.", data: {} });
  return { diagram: d, problems };
}

// ---------------------------------------------------------------- checking it
/** A charge in thirds, as it is said: +2/3, −1, 0. */
export const charge = (t) => (t === 0 ? "0" : `${t > 0 ? "+" : "−"}${Math.abs(t) % 3 === 0 ? Math.abs(t) / 3 : `${Math.abs(t)}/3`}`);

/** A particle as plain text: e⁻, ū, ν̄ₑ, νμ, W⁺. Unicode has a subscript e but no subscript μ or τ, so the muon and
 * tau neutrinos are written νμ and ντ here (before they were νᵤ and νₜ, a u and a t). Where the text goes
 *  into HTML, labelHTML() and withSubscripts() set the generation as a real <sub>; the drawing sets it as a lowered
 *  <tspan>. */
export function label(theory, id, anti = false) {
  const p = theory.particles[id];
  if (!p) return id;
  const bar = anti && !p.self && !p.sup ? "̄" : "";
  return p.sym + bar + (p.sub ? SUBS[p.sub] ?? p.sub : "") + (p.sup ? SUPS[p.sup[anti ? 1 : 0]] : "");
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SUBS = { e: "ₑ" }, SUPS = { "+": "⁺", "−": "⁻" };

/** A particle as HTML, its generation a real subscript: ν<sub>μ</sub>, ν̄<sub>e</sub>, e⁻. */
export function labelHTML(theory, id, anti = false) {
  const p = theory.particles[id];
  if (!p) return esc(id);
  const bar = anti && !p.self && !p.sup ? "̄" : "";
  return esc(p.sym + bar) + (p.sub ? `<sub>${esc(p.sub)}</sub>` : "") + (p.sup ? SUPS[p.sup[anti ? 1 : 0]] : "");
}

/** Plain text (a sentence built with label(), a problem's words) as HTML, with every neutrino's generation set as a
 *  real subscript: "ν̄ₑ and νμ" becomes "ν̄<sub>e</sub> and ν<sub>μ</sub>". Everything else is escaped. */
export const withSubscripts = (text) => esc(text).replace(/ν(\u0304?)([ₑμτ])/g, (_, bar, g) => `ν${bar}<sub>${g === "ₑ" ? "e" : g}</sub>`);

/** What arrives at vertex `v` along line `l`, as the vertex table writes it: a line that leaves is its antiparticle
 *  arriving. A line that starts and ends here (a loop on one vertex) arrives both ways. */
function arriving(theory, l, v) {
  const p = theory.particles[l.particle], tok = (anti) => (anti && !p.self ? `~${l.particle}` : l.particle), out = [];
  if (l.to === v) out.push(tok(l.anti));
  if (l.from === v) out.push(tok(!l.anti));
  return out;
}

/** The spec's five rules, each failure said with its rule and its vertex. An empty list: the diagram is legal.
 *  1 every vertex is in the theory's table (three or four lines). 2 every internal line ends on two vertices and
 *  every external one on one. 3 charge in equals charge out. 4 matter lines are continuous. 5 colour does not end
 * (first version, as agreed on: the table and the continuity of quark lines carry the rest). */
export function check(d, theory) {
  const problems = [], by = Object.fromEntries(d.lines.map((l) => [l.id, l]));
  const say = (rule, code, vertex, message, data = {}) => problems.push({ rule, code, vertex, message, data: { vertex, ...data } });
  for (const l of d.lines) {
    const want = l.from === null && l.to === null ? null : l.from === null ? "in" : l.to === null ? "out" : "internal";
    const ends = [l.from, l.to].filter((x) => x !== null);
    if (want !== l.kind || ends.some((x) => !d.vertices.some((v) => v.id === x && v.lines.includes(l.id))))
      say(2, "ends", null, `Line ${l.id}: an internal line ends on two vertices and an incoming or outgoing line on one.`, { id: l.id });
  }
  for (const v of d.vertices) {
    const lines = v.lines.map((id) => by[id]).filter(Boolean);
    const legs = lines.flatMap((l) => arriving(theory, l, v.id));
    const shown = lines.map((l) => label(theory, l.particle, l.anti)).join(", ");
    if (legs.length < 3 || legs.length > 4) say(1, "legs", v.id, `Vertex ${v.id}: ${legs.length === 1 ? "one line meets" : `${legs.length} lines meet`} here. A vertex joins three or four.`, { n: legs.length });
    else if (!theory.vertex(legs)) say(1, "not-allowed", v.id, `Vertex ${v.id}: ${shown} do not meet at a vertex of the ${theory.name}.`, { legs: shown, theory: theory.name });
    // charge: what the lines that end here carry in, against what the lines that start here carry out
    const q = (l) => theory.particles[l.particle].charge * (l.anti ? -1 : 1);
    const qin = lines.filter((l) => l.to === v.id).reduce((s, l) => s + q(l), 0), qout = lines.filter((l) => l.from === v.id).reduce((s, l) => s + q(l), 0);
    if (qin !== qout) say(3, "charge", v.id, `Vertex ${v.id}: charge is not conserved. ${charge(qin)} comes in and ${charge(qout)} goes out.`, { in: charge(qin), out: charge(qout) });
    // matter: an arrow in for every arrow out, for quarks and for leptons (a W may change which quark or lepton it is)
    for (const kind of ["quark", "lepton"]) {
      const ls = lines.filter((l) => theory.particles[l.particle].kind === kind);
      const into = ls.filter((l) => l.to === v.id && !l.anti).length + ls.filter((l) => l.from === v.id && l.anti).length;
      const outof = ls.filter((l) => l.from === v.id && !l.anti).length + ls.filter((l) => l.to === v.id && l.anti).length;
      if (into !== outof) say(4, kind, v.id, `Vertex ${v.id}: a ${kind} line is not continuous. ${into} ${into === 1 ? "arrow comes" : "arrows come"} in and ${outof} ${outof === 1 ? "goes" : "go"} out.`, { in: into, out: outof });
    }
    const coloured = lines.filter((l) => theory.particles[l.particle].colour);
    if (coloured.length === 1 && legs.length > 1) say(5, "colour", v.id, `Vertex ${v.id}: colour ends here. ${label(theory, coloured[0].particle, coloured[0].anti)} carries colour and nothing else at this vertex does.`, { particle: label(theory, coloured[0].particle, coloured[0].anti) });
  }
  return problems;
}

// ---------------------------------------------------------------- what follows from it
const SUB_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
const sub = (n) => String(n).replace(/\d/g, (c) => SUB_DIGITS[+c]);

/** The spec's derived values. order: the vertices. loops: internal lines less vertices plus the pieces the diagram
 *  is in. cells: every pair of particles that meet at a vertex, and the pairs of matter particles an internal boson
 *  line joins: the cells of the coupling matrix to light, each with the vertices and lines that put it there.
 *  amplitude: the vertex couplings times 1/(q² − m²) for each internal line, as TeX and as text; nothing is
 *  integrated. null when a vertex is not in the table. */
export function derive(d, theory) {
  const by = Object.fromEntries(d.lines.map((l) => [l.id, l])), at = (v) => v.lines.map((id) => by[id]).filter(Boolean);
  const internal = d.lines.filter((l) => l.from !== null && l.to !== null);
  // pieces: vertices joined by internal lines
  const group = Object.fromEntries(d.vertices.map((v) => [v.id, v.id])), find = (x) => (group[x] === x ? x : (group[x] = find(group[x])));
  for (const l of internal) group[find(l.from)] = find(l.to);
  const pieces = new Set(d.vertices.map((v) => find(v.id))).size;
  const rank = (id) => theory.order.indexOf(id), cells = new Map();
  const cell = (x, y, kind, id) => {
    const [a, b] = rank(x) <= rank(y) ? [x, y] : [y, x], k = `${a} ${b}`;
    const c = cells.get(k) ?? { a, b, vertices: [], lines: [] };
    if (!c[kind].includes(id)) c[kind].push(id);
    cells.set(k, c);
  };
  for (const v of d.vertices) { const ls = at(v); for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) cell(ls[i].particle, ls[j].particle, "vertices", v.id); }
  const matterAt = (vid, not) => at(d.vertices.find((v) => v.id === vid) ?? { lines: [] }).filter((l) => l.id !== not && theory.particles[l.particle].kind !== "boson");
  for (const l of internal) if (theory.particles[l.particle].kind === "boson" && l.from !== l.to)
    for (const x of matterAt(l.from, l.id)) for (const y of matterAt(l.to, l.id)) cell(x.particle, y.particle, "lines", l.id);
  // the amplitude's skeleton
  let amplitude = null;
  const found = d.vertices.map((v) => { const legs = at(v).flatMap((l) => arriving(theory, l, v.id)); return legs.length >= 3 && legs.length <= 4 ? theory.vertex(legs) : undefined; });
  if (d.vertices.length && found.every(Boolean)) {
    const tex = found.map((f) => `\\left(${f.coupling.tex}\\right)`), text = found.map((f) => `(${f.coupling.text})`);
    internal.forEach((l, i) => {
      const m = theory.particles[l.particle].m, q = internal.length > 1 ? i + 1 : "";
      tex.push(m ? `\\frac{1}{q${q ? `_{${q}}` : ""}^{2}-${m.tex}^{2}}` : `\\frac{1}{q${q ? `_{${q}}` : ""}^{2}}`);
      text.push(m ? `1/(q${sub(q)}² − ${m.text}²)` : `1/q${sub(q)}²`);
    });
    amplitude = { tex: `\\mathcal{M}\\;\\sim\\;${tex.join("\\,")}`, text: `M ~ ${text.join(" · ")}` };
  }
  return { order: d.vertices.length, loops: internal.length - d.vertices.length + pieces, pieces,
    cells: [...cells.values()].sort((x, y) => rank(x.a) - rank(y.a) || rank(x.b) - rank(y.b)), amplitude };
}

// ---------------------------------------------------------------- where everything goes
export const W = 320, H = 200;
const PAD_X = 20, PAD_Y = 22;

/** Places for the vertices and for the free ends of the incoming and outgoing lines, in a W by H drawing, time
 *  running left to right. The free ends are pinned down the left and right edges; every vertex then sits at the
 *  average of what it is joined to (each line pulls once, so two lines between a pair pull twice). That draws an
 *  exchange upright, a decay left to right, and a loop as a ring, with no rule for any of them. A vertex placed by
 *  hand (`at`) is pinned too. Places come back in pixels. */
export function layout(d) {
  const ins = d.lines.filter((l) => l.from === null), outs = d.lines.filter((l) => l.to === null);
  const pos = Object.fromEntries(d.vertices.map((v, i) => [v.id, d.at?.[v.id] ? { x: d.at[v.id].x / 100, y: d.at[v.id].y / 100, pinned: true } : { x: 0.5 + 0.013 * (i - (d.vertices.length - 1) / 2), y: 0.5 + 0.007 * ((i * 7) % 5 - 2) }]));
  const ends = {};
  const slot = (list, x) => list.forEach((l, i) => { ends[l.id] = { x, y: (i + 0.5) / list.length }; });
  const relax = () => {
    for (let pass = 0; pass < 300; pass++) for (const v of d.vertices) {
      const p = pos[v.id];
      if (p.pinned) continue;
      let sx = 0, sy = 0, n = 0;
      for (const l of d.lines) {
        if (l.from === l.to) continue;
        const other = l.from === v.id ? (l.to === null ? ends[l.id] : pos[l.to]) : l.to === v.id ? (l.from === null ? ends[l.id] : pos[l.from]) : null;
        if (other) { sx += other.x; sy += other.y; n++; }
      }
      if (n) { p.x = sx / n; p.y = sy / n; }
    }
  };
  // labelled lines take the places the labelled lines on their side hold, in the order of their labels
  const byLabel = (list) => {
    const tagged = list.filter((l) => l.label !== undefined);
    if (!tagged.length) return list;
    const sorted = [...tagged].sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
    let i = 0;
    return list.map((l) => (l.label !== undefined ? sorted[i++] : l));
  };
  slot(byLabel(ins), 0); slot(outs, 1);
  relax();
  // the free ends in the order of the vertices they belong to, top to bottom, so no two cross for nothing; incoming
  // lines with labels keep their labels' order, and the vertices follow them
  const tidy = (list, end) => [...list].sort((a, b) => pos[a[end]].y - pos[b[end]].y || list.indexOf(a) - list.indexOf(b));
  const tidyOuts = tidy(outs, "from");
  slot(ins.some((l) => l.label !== undefined) ? byLabel(ins) : tidy(ins, "to"), 0); slot(tidyOuts, 1);
  relax();
  // then the outgoing lines with labels are set in their labels' order with the vertices left where they are: the
  // same labels on both sides draw the plain picture, two swapped draw it crossed
  slot(byLabel(tidyOuts), 1);
  // a piece with nothing pinning it (no line in or out) has fallen to a point: stand it on a ring
  const loose = d.vertices.filter((v) => !pos[v.id].pinned);
  const held = new Set(d.vertices.filter((v) => pos[v.id].pinned).map((v) => v.id));
  for (const l of d.lines) if (l.from === null || l.to === null) held.add(l.from ?? l.to);
  for (let grew = true; grew;) {
    grew = false;
    for (const l of d.lines) if (l.from !== null && l.to !== null && held.has(l.from) !== held.has(l.to)) { held.add(l.from); held.add(l.to); grew = true; }
  }
  const adrift = loose.filter((v) => !held.has(v.id));
  adrift.forEach((v, i) => { const a = (2 * Math.PI * i) / adrift.length - Math.PI / 2; pos[v.id] = { x: 0.5 + (adrift.length > 1 ? 0.2 : 0) * Math.cos(a), y: 0.5 + (adrift.length > 1 ? 0.24 : 0) * Math.sin(a) }; });
  // spread what was placed for us over the middle of the drawing (left alone when the author placed any vertex)
  if (!d.vertices.some((v) => pos[v.id].pinned) && !adrift.length) {
    for (const [k, lo, hi] of [["x", 0.3, 0.7], ["y", 0.27, 0.73]]) {
      const vals = loose.map((v) => pos[v.id][k]), min = Math.min(...vals), max = Math.max(...vals);
      if (max - min > 0.03) for (const v of loose) pos[v.id][k] = lo + ((pos[v.id][k] - min) / (max - min)) * (hi - lo);
      else for (const v of loose) pos[v.id][k] = k === "x" && (ins.length === 0) !== (outs.length === 0) ? (ins.length ? 0.62 : 0.38) : 0.5;
    }
  }
  const px = (p) => ({ x: PAD_X + p.x * (W - 2 * PAD_X), y: PAD_Y + p.y * (H - 2 * PAD_Y) });
  return { w: W, h: H, vertices: Object.fromEntries(d.vertices.map((v) => [v.id, px(pos[v.id])])), ends: Object.fromEntries(Object.entries(ends).map(([id, p]) => [id, px(p)])) };
}

// ---------------------------------------------------------------- drawing it
const r1 = (n) => Math.round(n * 10) / 10;

/** A line's middle as points: straight, bowed to one side (two or three lines between the same two vertices), or a
 *  ring on one vertex. Returns the points with how far along each is, so a wave or a coil can be laid along it. */
function spine(a, b, bow, ring) {
  const pts = [];
  if (ring) { const R = 15; for (let i = 0; i <= 40; i++) { const t = (2 * Math.PI * i) / 40; pts.push({ x: a.x + R * Math.sin(t), y: a.y - R + R * Math.cos(t) }); } }
  else if (!bow) pts.push({ x: a.x, y: a.y }, { x: b.x, y: b.y });
  else {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const cx = mx + (-dy / len) * bow * 2, cy = my + (dx / len) * bow * 2;
    for (let i = 0; i <= 32; i++) { const t = i / 32, u = 1 - t; pts.push({ x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y }); }
  }
  let s = 0;
  pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.s = s; });
  return { pts, length: s };
}
/** The point `s` along a spine, with the direction it runs and the direction to its left. Past either end it carries
 *  straight on. */
function along(sp, s) {
  const { pts } = sp;
  let i = 1;
  while (i < pts.length - 1 && pts[i].s < s) i++;
  const p = pts[i - 1], q = pts[i], seg = q.s - p.s || 1, t = (s - p.s) / seg, tx = (q.x - p.x) / seg, ty = (q.y - p.y) / seg;
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, tx, ty, nx: -ty, ny: tx };
}
/** Points as a line's path, and an arrowhead centred on p and pointing along (tx, ty): the model diagrams draw with them too. */
export const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${r1(p.x)} ${r1(p.y)}`).join("");
export function arrowhead(p, tx, ty) {
  const tip = { x: p.x + tx * 5, y: p.y + ty * 5 }, base = { x: p.x - tx * 4, y: p.y - ty * 4 };
  return `M${r1(tip.x)} ${r1(tip.y)}L${r1(base.x - ty * 4)} ${r1(base.y + tx * 4)}L${r1(base.x + ty * 4)} ${r1(base.y - tx * 4)}Z`;
}

/** The stroke for one line: straight for matter and the Higgs (dashed by its class), a wave for the photon, the W
 *  and the Z, a coil for the gluon. `side` is which side a coil's loops fall (1 left of travel, -1 right). */
function stroke(sp, style, side) {
  const L = sp.length;
  if (style === "wavy") {
    const waves = Math.max(2, Math.round(L / 11)), n = waves * 12, pts = [];
    for (let i = 0; i <= n; i++) { const s = (L * i) / n, c = along(sp, s), o = 3.3 * Math.sin((2 * Math.PI * waves * i) / n); pts.push({ x: c.x + c.nx * o, y: c.y + c.ny * o }); }
    return path(pts);
  }
  if (style === "curly") {
    const turns = Math.max(3, Math.round(L / 8.5)), n = turns * 16, a = 4.4, pts = [];
    for (let i = 0; i <= n; i++) {
      // a coil: forward along the line while turning, far enough back on each turn that the loops close
      // (the first and last half turn grow from nothing, so the coil leaves its vertex cleanly and never behind it)
      const f = (2 * Math.PI * turns * i) / n, grow = Math.min(1, f / Math.PI, (2 * Math.PI * turns - f) / Math.PI);
      const c = along(sp, Math.min(L, Math.max(0, (L * i) / n - 0.72 * a * grow * Math.sin(f)))), o = side * a * grow * (1 - Math.cos(f));
      pts.push({ x: c.x + c.nx * o, y: c.y + c.ny * o });
    }
    return path(pts);
  }
  return path(sp.pts);
}

/** The picture as a scene on the vector layer (widgets/vector/scene.js): { w, h, class: "fd", label, items }, each mark
 *  an item with its class and data (data-line, data-vertex ...). opts as draw()'s. A page can put it in as nodes
 *  (toNodes), a file or a server write it (toSVG), a check read its coordinates (toPoints). */
export function sceneOf(d, theory, opts = {}) {
  const lay = opts.layout ?? layout(d), V = lay.vertices, items = [];
  const centre = d.vertices.length ? { x: d.vertices.reduce((s, v) => s + V[v.id].x, 0) / d.vertices.length, y: d.vertices.reduce((s, v) => s + V[v.id].y, 0) / d.vertices.length } : { x: W / 2, y: H / 2 };
  // lines between the same two vertices share the room: one bows each way, a third runs between
  const pairs = new Map();
  for (const l of d.lines) if (l.from !== null && l.to !== null && l.from !== l.to) { const k = [l.from, l.to].sort().join(" "); pairs.set(k, [...(pairs.get(k) ?? []), l.id]); }
  const labels = [], drawn = [];
  for (const l of d.lines) {
    const p = theory.particles[l.particle];
    if (!p) continue;
    const a = l.from === null ? lay.ends[l.id] : V[l.from], b = l.to === null ? lay.ends[l.id] : V[l.to];
    if (!a || !b) continue;
    let bow = 0;
    const ring = l.from !== null && l.from === l.to;
    if (!ring && l.from !== null && l.to !== null) {
      const k = [l.from, l.to].sort().join(" "), group = pairs.get(k), i = group.indexOf(l.id), n = group.length;
      if (n > 1) { const flip = l.from === k.split(" ")[0] ? 1 : -1, dist = Math.hypot(b.x - a.x, b.y - a.y); bow = flip * (i - (n - 1) / 2) * Math.min(26, dist * 0.42) * (n === 2 ? 2 : 1); }
    }
    drawn.push({ l, p, bow, sp: spine(a, b, bow, ring) });
  }
  // every line's own points, so a label can be put on whichever side of its line is clearer of the others
  const others = (id) => drawn.filter((x) => x.l.id !== id).flatMap((x) => { const n = Math.max(2, Math.ceil(x.sp.length / 6)); return Array.from({ length: n + 1 }, (_, i) => along(x.sp, (x.sp.length * i) / n)); });
  for (const { l, p, bow, sp } of drawn) {
    // the arrow and the name sit at the middle, unless the middle is where another line crosses this one (a crossed
    // picture's two outgoing lines): then they move toward the free end
    const near = (q) => Math.min(99, ...others(l.id).map((o) => Math.hypot(o.x - q.x, o.y - q.y)));
    let mid = along(sp, sp.length / 2);
    if ((l.from === null || l.to === null) && near(mid) < 6) mid = along(sp, sp.length * (l.to === null ? 0.74 : 0.26));
    const style = p.kind === "boson" ? p.line ?? "wavy" : "plain", off = style === "plain" ? 13 : 15;
    // the label goes outside a bow; else on the side with more room (away from the middle of the diagram on a tie); a
    // coil's loops go the other way
    const room = (side) => { const x = mid.x + mid.nx * side * off, y = mid.y + mid.ny * side * off; return Math.min(60, ...others(l.id).map((q) => Math.hypot(q.x - x, q.y - y))); };
    const away = (mid.x - centre.x) * mid.nx + (mid.y - centre.y) * mid.ny, left = room(1), right = room(-1);
    const side = bow ? Math.sign(bow) : Math.abs(left - right) > 4 ? (left > right ? 1 : -1) : away >= 0 ? 1 : -1;
    items.push({ class: `ln ${style === "dashed" ? "dashed" : style}`, data: { line: l.id, particle: l.particle }, path: stroke(sp, style, -side) });
    if (p.kind !== "boson") {
      const dir = l.anti ? -1 : 1;
      items.push({ class: "arrow", path: arrowhead(mid, mid.tx * dir, mid.ty * dir) });
    }
    labels.push({ x: mid.x + mid.nx * side * off, y: mid.y + mid.ny * side * off, p, anti: l.anti });
  }
  // a line's own label, beside its free end, outside the picture's edge
  for (const l of d.lines) {
    const end = l.label !== undefined ? lay.ends[l.id] : null;
    if (!end) continue;
    const left = l.from === null;
    items.push({ class: "leg", data: { leg: l.id }, text: l.label, x: r1(left ? end.x - 5 : end.x + 5), y: r1(end.y + 4), anchor: left ? "end" : "start", face: "sans-600", size: 11 });
  }
  for (const v of d.vertices) {
    const at = V[v.id];
    if ((opts.problems ?? []).some((q) => q.vertex === v.id)) items.push({ class: "bad", data: { bad: v.id }, circle: [r1(at.x), r1(at.y), 9] });
    items.push({ class: "dot", data: { vertex: v.id }, circle: [r1(at.x), r1(at.y), 2.8] });
  }
  for (const { x, y, p, anti } of labels) {
    // set from its left edge, so the bar over an antiparticle sits on the letter and not on what follows it; measured on
    // the layer from IBM Plex Serif's own widths (before, a table of them by hand), the name italic at 15 px and its sub-
    // or superscript upright at 10.5 px, so the name is centred and the bar spans it wherever the picture is drawn
    const small = (t, dy) => ({ t, class: "small", dy, size: 0.7, face: "serif" });
    const runs = [p.sym, ...(p.sub ? [small(p.sub, 3.5)] : []), ...(p.sup ? [small(p.sup[anti ? 1 : 0], -6)] : [])];
    const wide = measure(p.sym, { face: "serif-italic", size: 15 }).width, all = measure(runs, { face: "serif-italic", size: 15 }).width;
    const x0 = Math.min(W - all - 2, Math.max(2, x - all / 2)), y0 = Math.min(H - 5, Math.max(13, y + 4.5));
    items.push({ class: "lbl", text: runs, x: r1(x0), y: r1(y0), face: "serif-italic", size: 15 });
    if (anti && !p.self && !p.sup) items.push({ class: "bar", path: `M${r1(x0 + 0.5)} ${r1(y0 - 10.5)}h${r1(wide - 1)}` });
  }
  return { w: W, h: H, class: "fd", label: opts.label ?? d.name ?? "Feynman diagram", items };
}

/** The diagram as an SVG string: its scene (sceneOf) written by the vector layer. opts.problems: vertices named there
 *  are ringed. opts.label: the picture's accessible name (the diagram's own name without one). The marks are styled
 *  by class (see CSS). */
export function draw(d, theory, opts = {}) {
  return toSVG(sceneOf(d, theory, opts));
}

/** The styles draw()'s marks take: the page's ink for everything, so it reads on a light theme and a dark one; the
 *  kit's alert colour round a vertex that broke a rule. For a page that sets the SVG itself; <tc-feynman> carries it.
 * The names are IBM Plex Serif and the labels on lines in and out IBM Plex Sans, named
 *  first so the picture is the same on every page; the kit's base.css serves the faces. An SVG that stands alone
 *  carries them too: put lib/plex's plexFaces() and this CSS in a <style> inside it (docs/feynman.md). */
export const CSS = `
.fd { display: block; width: 100%; height: auto; color: var(--ink, #111); overflow: visible; }
.fd .ln { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.fd .ln.dashed { stroke-dasharray: 6 5; }
.fd .ln.curly { stroke-width: 1.3; }
.fd .arrow, .fd .dot { fill: currentColor; }
.fd .lbl { fill: currentColor; font: italic 15px "IBM Plex Serif", var(--serif, Georgia, "Times New Roman", serif); }
.fd .lbl .small { font-size: 10.5px; font-style: normal; }
.fd .leg { fill: currentColor; font: 600 11px "IBM Plex Sans", var(--sans, system-ui, sans-serif); }
.fd .bar { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linecap: round; }
.fd .bad { fill: none; stroke: var(--alert, #b3261e); stroke-width: 2.2; }
`;

// ---------------------------------------------------------------- all of it
/** Text to everything: { ok, name, diagram, problems, order, loops, cells, amplitude, svg }. ok: it could be read
 *  and broke no rule. The picture is drawn either way, with what broke a rule ringed. */
export function read(text, theory, opts = {}) {
  const { diagram, problems: unread } = parse(text, theory);
  const problems = [...unread, ...(diagram.lines.length ? check(diagram, theory) : [])];
  const got = derive(diagram, theory);
  return { ok: problems.length === 0, name: diagram.name, diagram, problems, order: got.order, loops: got.loops, cells: got.cells, amplitude: problems.length ? null : got.amplitude,
    svg: diagram.lines.length ? draw(diagram, theory, { ...opts, problems }) : "" };
}
