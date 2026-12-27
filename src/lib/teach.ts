// Teach a tiny model on the device (for the sensor lab on tinykit's lab page): examples are moments of named features
// (lib/sense) the reader labelled by holding a button while something happened ("talking", "door slam"), and a model
// says whether one name is happening now, against everything else taught. Fitting takes milliseconds, so it runs in
// the page; the model can say its rule in words, and leaves the device only as the JSON card the reader exports
// (`toCard`), ready to become a flash card. Nothing is sent anywhere.
//
//   const fit = fitModel("tree", examples, "talking", [0, 3])    a model of "talking" over features 0 and 3
//   predict(fit, x) >= 0.5                                      is it happening now
//   ruleWords(fit, features)                                    "fires when loudness over 12 dB and rhythm 3 to 6 a second"
//   toCard(fit, features, {name})  /  fromCard(json)            kept, exported, read back
//
// The kinds: "stump" (one rule on one feature), "tree" (two levels of rules), "logistic" (a weighted sum of the
// features, each against its spread), "nearest" (the k nearest examples vote). Each weighs the two sides equally,
// so a long hold of quiet does not drown a short door slam.
import { t } from "./copy";

/** One moment the reader taught: a name, and each feature's reading then (null where its sensor was off). */
export interface Example { label: string; x: (number | null)[]; at?: number }
/** A feature as a model and its rule speak of it: its id, its plain name, its unit and how many decimals it shows. */
export interface Feature { id: string; name: string; unit?: string; digits?: number }
export type Kind = "stump" | "tree" | "logistic" | "nearest";
export const KINDS: Kind[] = ["stump", "tree", "logistic", "nearest"];

/** A tree's node: a leaf says how likely the name is there; a split sends a reading under `at` low, the rest high. */
export interface Node { p?: number; n?: number; f?: number; at?: number; lo?: Node; hi?: Node }
export type Model =
  | { kind: "stump"; tree: Node }
  | { kind: "tree"; tree: Node }
  | { kind: "logistic"; mean: number[]; sd: number[]; w: number[]; b: number }
  | { kind: "nearest"; k: number; mean: number[]; sd: number[]; points: { x: number[]; y: 0 | 1 }[] };

export interface Fitted {
  kind: Kind;
  /** the name the model fires for; everything else taught is the other side */
  target: string;
  /** the features it reads, as indexes into the full reading */
  use: number[];
  model: Model;
  /** how many examples it was fitted on, each side, and how many it gets right of them */
  yes: number; no: number; right: number;
  ms: number;
}

/** The examples a model over `use` can learn from: those with every one of its readings, as rows of numbers. */
export function rows(examples: Example[], target: string, use: number[]): { x: number[][]; y: (0 | 1)[] } {
  const x: number[][] = [], y: (0 | 1)[] = [];
  for (const e of examples) {
    const r = use.map((i) => e.x[i]);
    if (r.some((v) => v == null || !Number.isFinite(v))) continue;
    x.push(r as number[]); y.push(e.label === target ? 1 : 0);
  }
  return { x, y };
}

function spread(x: number[][], d: number): { mean: number[]; sd: number[] } {
  const mean = Array.from({ length: d }, (_, j) => x.reduce((s, r) => s + r[j]!, 0) / Math.max(1, x.length));
  const sd = Array.from({ length: d }, (_, j) => Math.sqrt(x.reduce((s, r) => s + (r[j]! - mean[j]!) ** 2, 0) / Math.max(1, x.length)) || 1);
  return { mean, sd };
}

/** Each side weighs half: a row's weight is half over the count of its side. */
function weights(y: (0 | 1)[]): number[] {
  const yes = y.filter((v) => v === 1).length, no = y.length - yes;
  return y.map((v) => (v ? 0.5 / Math.max(1, yes) : 0.5 / Math.max(1, no)));
}

function leaf(idx: number[], y: (0 | 1)[], w: number[]): Node {
  let a = 0, b = 0;
  for (const i of idx) { if (y[i]) a += w[i]!; else b += w[i]!; }
  return { p: a + b > 0 ? a / (a + b) : 0, n: idx.length };
}

function grow(x: number[][], y: (0 | 1)[], w: number[], idx: number[], depth: number, least: number): Node {
  const here = leaf(idx, y, w);
  if (depth === 0 || idx.length < 2 * least || here.p === 0 || here.p === 1) return here;
  const gini = (a: number, b: number) => { const s = a + b; return s > 0 ? s * (1 - (a / s) ** 2 - (b / s) ** 2) : 0; };
  let best = { score: Infinity, f: -1, at: 0 };
  const d = x[0]!.length;
  for (let f = 0; f < d; f++) {
    const sorted = [...idx].sort((p, q) => x[p]![f]! - x[q]![f]!);
    let tyes = 0, tno = 0;
    for (const i of sorted) { if (y[i]) tyes += w[i]!; else tno += w[i]!; }
    let lyes = 0, lno = 0;
    // every gap between two different readings is a cut, at most 64 of them, spread through the readings
    const every = Math.max(1, Math.floor(sorted.length / 64));
    for (let k = 0; k < sorted.length - 1; k++) {
      const i = sorted[k]!;
      if (y[i]) lyes += w[i]!; else lno += w[i]!;
      const v = x[i]![f]!, next = x[sorted[k + 1]!]![f]!;
      if (next === v || k + 1 < least || sorted.length - k - 1 < least || (k % every && k !== sorted.length - 2)) continue;
      const score = gini(lyes, lno) + gini(tyes - lyes, tno - lno);
      if (score < best.score - 1e-12) best = { score, f, at: (v + next) / 2 };
    }
  }
  if (best.f < 0) return here;
  const lo = idx.filter((i) => x[i]![best.f]! < best.at), hi = idx.filter((i) => x[i]![best.f]! >= best.at);
  const node: Node = { f: best.f, at: best.at, lo: grow(x, y, w, lo, depth - 1, least), hi: grow(x, y, w, hi, depth - 1, least) };
  // a split whose two sides say the same thing says nothing: keep the leaf
  if (node.lo!.p != null && node.hi!.p != null && (node.lo!.p >= 0.5) === (node.hi!.p >= 0.5) && !node.lo!.lo && !node.hi!.lo) return here;
  return node;
}

/** Fit a model of `target` against every other name in `examples`, over the features at `use`. Throws, in the
 *  reader's words, when there is nothing to fit: no examples of the name, or none of anything else. */
export function fitModel(kind: Kind, examples: Example[], target: string, use: number[], { k = 5 } = {}): Fitted {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (!use.length) throw new Error(t("kit.teach.noFeatures"));
  const { x, y } = rows(examples, target, use);
  const yes = y.filter((v) => v === 1).length, no = y.length - yes;
  if (!yes) throw new Error(t("kit.teach.noYes", { name: target }));
  if (!no) throw new Error(t("kit.teach.noNo", { name: target }));
  const w = weights(y), idx = x.map((_, i) => i), least = Math.max(1, Math.min(3, Math.floor(Math.min(yes, no) / 2)));
  let model: Model;
  if (kind === "stump" || kind === "tree") {
    const tree = grow(x, y, w, idx, kind === "stump" ? 1 : 2, least);
    model = kind === "stump" ? { kind, tree } : { kind, tree };
  } else {
    const { mean, sd } = spread(x, use.length);
    const z = x.map((r) => r.map((v, j) => (v - mean[j]!) / sd[j]!));
    if (kind === "logistic") {
      const wt = new Array<number>(use.length).fill(0);
      let b = 0;
      const rate = 0.5, l2 = 1e-3;
      for (let it = 0; it < 400; it++) {
        const g = new Array<number>(use.length).fill(0);
        let gb = 0;
        for (let i = 0; i < z.length; i++) {
          const s = 1 / (1 + Math.exp(-(b + z[i]!.reduce((a, v, j) => a + v * wt[j]!, 0))));
          const e = (s - y[i]!) * w[i]!;
          for (let j = 0; j < wt.length; j++) g[j]! += e * z[i]![j]!;
          gb += e;
        }
        for (let j = 0; j < wt.length; j++) wt[j] = wt[j]! - rate * (g[j]! + l2 * wt[j]!) * 2;
        b -= rate * gb * 2;
      }
      model = { kind, mean, sd, w: wt, b };
    } else {
      // at most 400 examples kept, the same share of each side, so the card stays small
      const keep = (side: 0 | 1, most: number) => { const all = idx.filter((i) => y[i] === side), step = Math.max(1, all.length / most); const out: number[] = []; for (let s = 0; s < all.length && out.length < most; s += step) out.push(all[Math.floor(s)]!); return out; };
      const pick = [...keep(1, 200), ...keep(0, 200)];
      model = { kind, k: Math.max(1, Math.min(k, pick.length)), mean, sd, points: pick.map((i) => ({ x: x[i]!.map((v) => Number(v.toPrecision(6))), y: y[i]! })) };
    }
  }
  const fit: Fitted = { kind, target, use, model, yes, no, right: 0, ms: 0 };
  fit.right = x.reduce((s, r, i) => s + ((score(fit, r) >= 0.5 ? 1 : 0) === y[i] ? 1 : 0), 0);
  fit.ms = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
  return fit;
}

/** How likely the model's name is, from the readings of its own features in order. */
function score(fit: Pick<Fitted, "model">, r: number[]): number {
  const m = fit.model;
  if (m.kind === "stump" || m.kind === "tree") {
    let n = m.tree;
    while (n.f != null && n.lo && n.hi) n = r[n.f]! < n.at! ? n.lo : n.hi;
    return n.p ?? 0;
  }
  const z = r.map((v, j) => (v - m.mean[j]!) / m.sd[j]!);
  if (m.kind === "logistic") return 1 / (1 + Math.exp(-(m.b + z.reduce((a, v, j) => a + v * m.w[j]!, 0))));
  if (m.kind !== "nearest") return 0;
  const near = m.points.map((p) => ({ d: p.x.reduce((a, v, j) => a + ((v - m.mean[j]!) / m.sd[j]! - z[j]!) ** 2, 0), y: p.y })).sort((a, b) => a.d - b.d).slice(0, m.k);
  return near.reduce((a, p) => a + p.y, 0) / Math.max(1, near.length);
}

/** How likely the model's name is now, from a full reading (every feature, as examples hold them); null when one of
 *  the features it reads has no reading (its sensor is off). */
export function predict(fit: Pick<Fitted, "model" | "use">, x: (number | null)[]): number | null {
  const r = fit.use.map((i) => x[i]);
  if (r.some((v) => v == null || !Number.isFinite(v))) return null;
  return score(fit, r as number[]);
}

/** A reading in its feature's own words: the number to its digits and its unit. */
export function sayValue(f: Feature, v: number): string {
  const d = f.digits ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
  return `${v.toFixed(d)}${f.unit ? (/^[°/%]/.test(f.unit) ? f.unit : ` ${f.unit}`) : ""}`;
}

/** The model's rule in words: "fires when loudness over 12 dB and rhythm 3.0 to 6.0 /s". `features` is every feature,
 *  in the order the readings hold them. */
export function ruleWords(fit: Pick<Fitted, "model" | "use" | "target">, features: Feature[]): string {
  const m = fit.model, F = (j: number) => features[fit.use[j]!] ?? { id: String(j), name: String(j) };
  if (m.kind === "stump" || m.kind === "tree") {
    const paths: string[] = [];
    const walk = (n: Node, lims: Map<number, [number, number]>) => {
      if (n.f == null || !n.lo || !n.hi) {
        if ((n.p ?? 0) < 0.5) return;
        const parts = [...lims.entries()].map(([j, [lo, hi]]) => {
          const f = F(j);
          return lo > -Infinity && hi < Infinity ? t("kit.teach.between", { name: f.name, lo: sayValue(f, lo), hi: sayValue(f, hi) })
            : lo > -Infinity ? t("kit.teach.over", { name: f.name, v: sayValue(f, lo) }) : t("kit.teach.under", { name: f.name, v: sayValue(f, hi) });
        });
        paths.push(parts.join(t("kit.teach.and")));
        return;
      }
      const [lo, hi] = lims.get(n.f) ?? [-Infinity, Infinity];
      walk(n.lo, new Map(lims).set(n.f, [lo, Math.min(hi, n.at!)]));
      walk(n.hi, new Map(lims).set(n.f, [Math.max(lo, n.at!), hi]));
    };
    walk(m.tree, new Map());
    if (!paths.length) return t("kit.teach.never", { name: fit.target });
    if (paths.length === 1 && !paths[0]) return t("kit.teach.always", { name: fit.target });
    return t("kit.teach.when", { name: fit.target, rule: paths.join(t("kit.teach.or")) });
  }
  if (m.kind === "logistic") {
    const top = m.w.map((w, j) => ({ w, j })).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).filter((x) => Math.abs(x.w) >= 0.05).slice(0, 4);
    if (!top.length) return t("kit.teach.never", { name: fit.target });
    const said = top.map(({ w, j }) => t(w > 0 ? "kit.teach.up" : "kit.teach.down", { name: F(j).name, w: Math.abs(w).toFixed(1) }));
    return t("kit.teach.weighs", { name: fit.target, list: said.join(t("kit.teach.list")) });
  }
  if (m.kind !== "nearest") return "";
  return t("kit.teach.nearest", { name: fit.target, k: m.k, n: m.points.length, list: fit.use.map((_, j) => F(j).name).join(t("kit.teach.list")) });
}

/** The card a model leaves the device as: what it is, what it reads (each feature's id, name and unit), its rule
 * in words, how it was fitted, and the model itself. Plain JSON, the shape a flash card can be made from. */
export interface Card {
  kind: "tinymachines.sensor-model";
  v: 1;
  name: string;
  fires: string;
  model: Kind;
  features: Feature[];
  rule: string;
  fitted: { examples: { yes: number; no: number }; right: number; ms: number; at: string };
  baseline?: { mean: (number | null)[]; spread: (number | null)[]; n: number };
  params: Model;
  by?: string;
}

export function toCard(fit: Fitted, features: Feature[], { name, at = new Date(), baseline, by }: { name?: string; at?: Date; baseline?: Card["baseline"]; by?: string } = {}): Card {
  const used = fit.use.map((i) => features[i]!);
  // the card's own features are the ones it reads, so its model's indexes are 0, 1, 2 ... into them
  const params = JSON.parse(JSON.stringify(fit.model)) as Model;
  return {
    kind: "tinymachines.sensor-model", v: 1, name: name || fit.target, fires: fit.target, model: fit.kind, features: used,
    rule: ruleWords(fit, features),
    fitted: { examples: { yes: fit.yes, no: fit.no }, right: fit.right, ms: Math.round(fit.ms * 10) / 10, at: at.toISOString() },
    ...(baseline ? { baseline: { mean: fit.use.map((i) => baseline.mean[i] ?? null), spread: fit.use.map((i) => baseline.spread[i] ?? null), n: baseline.n } } : {}),
    params, ...(by ? { by } : {}),
  };
}

/** A card read back: a model over `features` (the page's full list, matched by id). Throws, in the reader's words,
 *  when the card is not one, or reads a feature this page does not have. */
export function fromCard(card: unknown, features: Feature[]): Fitted {
  const c = card as Partial<Card>;
  if (!c || c.kind !== "tinymachines.sensor-model" || c.v !== 1 || !c.params || !Array.isArray(c.features) || !KINDS.includes(c.model as Kind)) throw new Error(t("kit.teach.notCard"));
  const use = c.features.map((f) => features.findIndex((g) => g.id === f.id));
  const missing = c.features.filter((_, i) => use[i]! < 0).map((f) => f.name);
  if (missing.length) throw new Error(t("kit.teach.missing", { list: missing.join(", ") }));
  return { kind: c.model as Kind, target: c.fires ?? c.name ?? "", use, model: c.params, yes: c.fitted?.examples.yes ?? 0, no: c.fitted?.examples.no ?? 0, right: c.fitted?.right ?? 0, ms: c.fitted?.ms ?? 0 };
}

/** Turns the model's verdicts into a light and a count: on at `on` or over, off under `off` (so it does not flicker
 *  at the edge), held on at least `hold` seconds; `count` goes up each time it comes on. */
export class FireLight {
  on = false; count = 0;
  private since = 0;
  readonly at: number; readonly off: number; readonly hold: number;
  constructor({ on = 0.5, off = 0.4, hold = 0.3 } = {}) { this.at = on; this.off = off; this.hold = hold; }
  step(p: number | null, t: number): boolean {
    if (p != null && !this.on && p >= this.at) { this.on = true; this.count++; this.since = t; }
    else if (this.on && (p == null || p < this.off) && t - this.since >= this.hold) this.on = false;
    return this.on;
  }
  reset(): void { this.on = false; this.count = 0; }
}
