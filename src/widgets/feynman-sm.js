// The Standard Model, as a Feynman diagram needs it (docs/feynman.md): the seventeen particles, and the short
// list of vertices at which they may meet. This is the one copy: the checker in feynman.js reads it as a "theory",
// and an app's chart of who couples to whom can be made from it (coupled(), below). Plain JavaScript, nothing
// imported.
//
// A vertex is written with every line arriving at it: a line that leaves is the antiparticle arriving, so the vertex
// where a down quark turns into an up quark and a W-minus is "d, anti-u, W-plus all arrive" (d ~u W). A vertex and
// its mirror (every particle swapped for its antiparticle) are both allowed.
//
// Charges are in thirds of the electron's size (an up quark is +2, an electron -3), so they add without rounding.
// A coupling is the number stamped on a vertex, as a size only: no factor of i, no spin or colour structure.

const quark = (id, name, type, gen, mass) => ({ id, name, kind: "quark", type, gen, charge: type === "up" ? 2 : -1, colour: true, self: false, mass,
  sym: id, tex: id, m: { tex: `m_{${id}}`, text: `m_${id}` } });
const lepton = (id, name, sym, tex, gen, mass) => ({ id, name, kind: "lepton", type: "charged", gen, charge: -3, colour: false, self: false, mass,
  sym, tex, sup: ["−", "+"], m: { tex: `m_{${tex}}`, text: `m_${sym}` } });
const neutrino = (id, name, sub, texSub, gen) => ({ id, name, kind: "lepton", type: "neutrino", gen, charge: 0, colour: false, self: false, mass: 0,
  sym: "ν", tex: `\\nu_{${texSub}}`, sub, m: null });

/** The particles, in the order the coupling matrix lists them. `self`: it is its own antiparticle. `mass` in GeV. */
export const PARTICLES = [
  quark("u", "up quark", "up", 1, 0.0022), quark("d", "down quark", "down", 1, 0.0047),
  quark("c", "charm quark", "up", 2, 1.27), quark("s", "strange quark", "down", 2, 0.093),
  quark("t", "top quark", "up", 3, 172.7), quark("b", "bottom quark", "down", 3, 4.18),
  lepton("e", "electron", "e", "e", 1, 0.000511), lepton("mu", "muon", "μ", "\\mu", 2, 0.1057), lepton("tau", "tau", "τ", "\\tau", 3, 1.777),
  neutrino("nu_e", "electron neutrino", "e", "e", 1), neutrino("nu_mu", "muon neutrino", "μ", "\\mu", 2), neutrino("nu_tau", "tau neutrino", "τ", "\\tau", 3),
  { id: "photon", name: "photon", kind: "boson", charge: 0, colour: false, self: true, mass: 0, sym: "γ", tex: "\\gamma", m: null, line: "wavy" },
  { id: "gluon", name: "gluon", kind: "boson", charge: 0, colour: true, self: true, mass: 0, sym: "g", tex: "g", m: null, line: "curly" },
  { id: "W", name: "W boson", kind: "boson", charge: 3, colour: false, self: false, mass: 80.38, sym: "W", tex: "W", sup: ["+", "−"], m: { tex: "m_W", text: "m_W" }, line: "wavy" },
  { id: "Z", name: "Z boson", kind: "boson", charge: 0, colour: false, self: true, mass: 91.19, sym: "Z", tex: "Z", m: { tex: "m_Z", text: "m_Z" }, line: "wavy" },
  { id: "H", name: "Higgs boson", kind: "boson", charge: 0, colour: false, self: true, mass: 125.25, sym: "H", tex: "H", m: { tex: "m_H", text: "m_H" }, line: "dashed" },
];

/** Other ways to write a particle in a diagram's text: the name, then whether it is the antiparticle. */
export const ALIASES = {
  "W+": ["W", false], "W-": ["W", true], "e-": ["e", false], "e+": ["e", true],
  "mu-": ["mu", false], "mu+": ["mu", true], "tau-": ["tau", false], "tau+": ["tau", true],
};

const c = (tex, text) => ({ tex, text });
const THIRDS = { 3: c("e", "e"), 2: c("\\tfrac{2}{3}e", "⅔e"), 1: c("\\tfrac{1}{3}e", "⅓e") };
const G2 = c("\\tfrac{g}{\\sqrt{2}}", "g/√2");

/** Every allowed vertex: `legs` are the particles arriving ("~" marks an antiparticle), `coupling` its size, `kind`
 *  which line of the spec's table it comes from. Made from the rules, so the table is the rules and nothing else. */
function vertices() {
  const out = [], P = PARTICLES, anti = (t) => (t.startsWith("~") ? t.slice(1) : P.find((p) => p.id === t).self ? t : `~${t}`);
  const add = (kind, legs, coupling) => { out.push({ kind, legs, coupling }); const m = legs.map(anti); if (key(m) !== key(legs)) out.push({ kind, legs: m, coupling }); };
  const matter = P.filter((p) => p.kind !== "boson");
  // matter with a boson
  for (const f of matter) if (f.charge) add("photon", [f.id, `~${f.id}`, "photon"], THIRDS[Math.abs(f.charge)]);
  for (const q of matter) if (q.colour) add("gluon", [q.id, `~${q.id}`, "gluon"], c("g_s", "g_s"));
  for (const f of matter) add("Z", [f.id, `~${f.id}`, "Z"], c("g_Z", "g_Z"));
  for (const u of matter) if (u.type === "up") for (const d of matter) if (d.type === "down")
    add("W", [d.id, `~${u.id}`, "W"], c(`${G2.tex}V_{${u.id}${d.id}}`, `${G2.text}·V_${u.id}${d.id}`));
  for (const l of matter) if (l.type === "charged") add("W", [l.id, `~${matter.find((n) => n.type === "neutrino" && n.gen === l.gen).id}`, "W"], G2);
  for (const f of matter) if (f.mass) add("H", [f.id, `~${f.id}`, "H"], c(`\\tfrac{${f.m.tex}}{v}`, `${f.m.text}/v`));
  // bosons with each other
  add("gluons", ["gluon", "gluon", "gluon"], c("g_s", "g_s"));
  add("gluons", ["gluon", "gluon", "gluon", "gluon"], c("g_s^{2}", "g_s²"));
  add("electroweak", ["W", "~W", "photon"], c("e", "e"));
  add("electroweak", ["W", "~W", "Z"], c("g\\cos\\theta_W", "g·cosθ_W"));
  add("electroweak", ["W", "~W", "W", "~W"], c("g^{2}", "g²"));
  add("electroweak", ["W", "~W", "Z", "Z"], c("g^{2}\\cos^{2}\\theta_W", "g²·cos²θ_W"));
  add("electroweak", ["W", "~W", "photon", "photon"], c("e^{2}", "e²"));
  add("electroweak", ["W", "~W", "Z", "photon"], c("e\\,g\\cos\\theta_W", "e·g·cosθ_W"));
  add("higgs", ["H", "W", "~W"], c("g\\,m_W", "g·m_W"));
  add("higgs", ["H", "Z", "Z"], c("g_Z\\,m_Z", "g_Z·m_Z"));
  add("higgs", ["H", "H", "W", "~W"], c("\\tfrac{g^{2}}{2}", "g²/2"));
  add("higgs", ["H", "H", "Z", "Z"], c("\\tfrac{g_Z^{2}}{2}", "g_Z²/2"));
  add("higgs", ["H", "H", "H"], c("\\tfrac{3m_H^{2}}{v}", "3m_H²/v"));
  add("higgs", ["H", "H", "H", "H"], c("\\tfrac{3m_H^{2}}{v^{2}}", "3m_H²/v²"));
  return out;
}

/** The name a set of arriving particles is filed under: sorted, so the order they were written in does not matter. */
export const key = (legs) => [...legs].sort().join(" ");

const VERTICES = vertices();
const BY_KEY = new Map(VERTICES.map((v) => [key(v.legs), v]));
const BY_ID = Object.fromEntries(PARTICLES.map((p) => [p.id, p]));

/** The theory the checker takes: who the particles are, how they may be written, and which vertices exist. */
export const SM = {
  name: "Standard Model",
  particles: BY_ID,
  order: PARTICLES.map((p) => p.id),
  aliases: ALIASES,
  vertices: VERTICES,
  /** the table's entry for these arriving particles, or undefined when there is no such vertex */
  vertex: (legs) => BY_KEY.get(key(legs)),
};

/** How two particles couple, read off the vertex table (the spec: "a cell is marked when some vertex contains both
 *  particles, or when both couple to the same boson"). `vertex`: some vertex has both. `through`: the bosons both
 *  meet at a vertex, which is how two matter particles reach each other. */
export function coupled(a, b, theory = SM) {
  const has = (v, id) => v.legs.some((t) => t.replace("~", "") === id);
  const twice = (v, id) => v.legs.filter((t) => t.replace("~", "") === id).length >= 2;
  const vertex = theory.vertices.some((v) => (a === b ? twice(v, a) : has(v, a) && has(v, b)));
  const meets = (id) => new Set(theory.vertices.filter((v) => has(v, id)).flatMap((v) => v.legs.map((t) => t.replace("~", ""))).filter((x) => theory.particles[x].kind === "boson" && x !== id));
  const A = meets(a), B = meets(b);
  return { vertex, through: theory.order.filter((x) => A.has(x) && B.has(x)) };
}

/** The seven starter diagrams of the spec, as the text a note would carry. Six and seven are the chart's ring cells:
 *  pairs with no vertex of their own that still reach each other round a loop. */
export const STARTERS = [
  { id: "electron-scattering", text: `Electron scattering
e       in -> a
e       a -> out
e       in -> b
e       b -> out
photon  a -> b` },
  { id: "muon-pair", text: `Electron and positron to a muon pair
e       in -> a
~e      in -> a
photon  a -> b
mu      b -> out
~mu     b -> out` },
  { id: "beta-decay", text: `Beta decay
d       in -> a
u       a -> out
W-      a -> b
e       b -> out
~nu_e   b -> out` },
  { id: "magnetic-moment", text: `The electron's magnetic moment, one loop
e       in -> a
e       a -> b
e       b -> c
e       c -> out
photon  in -> b
photon  a -> c` },
  { id: "vacuum-polarization", text: `Vacuum polarization
photon  in -> a
e       a -> b
~e      a -> b
photon  b -> out` },
  { id: "gluon-fusion", text: `Two gluons to a Higgs, through a top loop
gluon   in -> a
gluon   in -> b
t       a -> b
t       b -> c
t       c -> a
H       c -> out` },
  { id: "higgs-to-photons", text: `A Higgs to two photons, through a W loop
H       in -> a
W+      a -> b
W+      b -> c
W+      c -> a
photon  b -> out
photon  c -> out` },
];
