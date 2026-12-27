// Model architecture diagrams: one YAML description of a model, drawn at the zoom asked for. The second notation set on
// the Feynman drawing (widgets/feynman.js): the picture is a scene on the same vector layer, its lines and arrowheads
// are that drawing's own, its shapes the diagrams' (widgets/shapes.js). Where things go is this file's: boxes of
// different sizes stacked up from the input, where Feynman's layout() relaxes points between two edges.
//
//   model: qwen3-0.6b
//   blocks: 28
//   block: [norm: rms, attn: {heads: 16, kv_heads: 8, head_size: 128, qk_norm: rms, mats: [q, k, v, o]}, add: residual,
//           norm: rms, ffn: {mats: [gate, up, down], act: silu, inner: 3072}, add: residual]
//   positions: {kind: rope, context: 40960}
//   embed: {vocab: 151936, tied: true}
//   training: {frozen: all, adapters: {on: [q, v], rank: 8, alpha: 16, blocks: [0, 1, 2]}}
//   now: {doing: training, step: 120, of: 400}
//   shape: T × 1024            optional: what the data flow's arrows carry
//
// v0.3.297 added what an app (Qwen3-0.6B) and an app (tf2) could not say: a norm on q and k, the head size, rotary or
// learned positions and the context, the feed-forward's inner width, the vocabulary and an embedding tied to the
// head, an adapter's alpha and the blocks it is in, q, k and v as one fused matrix, the causal mask, inputs summed
// into one embedding, the head's output shape, the final norm's kind, biases, dropout, and what the model is doing
// now.
//
// A key this does not know is ignored, but a layer it does not know, or a value it cannot use, is a problem that
// names its key. The YAML reader is passed in (Bun.YAML.parse, or any YAML 1.2 reader: 1.1 reads the key `on` as
// true), so the kit ships none.
import { CSS as LINES } from "./feynman.js";
import { CSS as SHAPES, GLYPHS, pen as shapesPen, wide } from "./shapes.js";
import { fit, toSVG } from "./vector/scene.js";

// ---------------------------------------------------------------- reading the description
const LAYERS = ["norm", "attn", "ffn", "add"];
/** which of attention's matrices one is, by its first letter: q, q_proj */
const role = (n) => n[0].toLowerCase();
const isMap = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v >= 1;
const isName = (v) => typeof v === "string" && v.trim() !== "";
const isNames = (v) => Array.isArray(v) && v.length > 0 && v.every(isName);
const isBool = (v) => v === true || v === false;
const isShare = (v) => typeof v === "number" && v > 0 && v < 1;
const isPositive = (v) => typeof v === "number" && v > 0;

/** The description as a model, or null with its problems, each { key, message }, the key written as a path
 *  (block[1].attn.heads). */
export function parse(text, yaml) {
  const problems = [], bad = (key, message) => { problems.push({ key, message: key ? `${key}: ${message}` : message }); };
  /** a value that may be left out: undefined when it is, or when it is wrong, which is said */
  const opt = (o, at, k, ok, want) => { if (o[k] === undefined || o[k] === null) return undefined; if (ok(o[k])) return o[k]; bad(`${at}${k}`, `this must be ${want}.`); return undefined; };
  const need = (o, at, k, ok, want) => { if (o[k] === undefined || o[k] === null) { bad(`${at}${k}`, `this is missing. It must be ${want}.`); return undefined; } return opt(o, at, k, ok, want); };
  let doc;
  try { doc = yaml(text); } catch (e) { bad("", `This is not YAML that can be read: ${e.message}`); return { model: null, problems }; }
  if (!isMap(doc)) { bad("", "A model is written as keys and values, starting with model: and its name."); return { model: null, problems }; }
  const COUNT = "a whole number, 1 or more", NAMES = "a list of names", YESNO = "true or false";
  const name = need(doc, "", "model", isName, "the model's name"), blocks = need(doc, "", "blocks", isCount, COUNT);
  const shape = opt(doc, "", "shape", isName, "text, as in T × 1024");
  const bias = opt(doc, "", "bias", isBool, YESNO) ?? false;
  const layers = [];
  (need(doc, "", "block", (v) => Array.isArray(v) && v.length > 0, "a list of layers") ?? []).forEach((item, i) => {
    const at = `block[${i}]`;
    if (!isMap(item)) return bad(at, "a layer is written as a key and its value, as in norm: rms.");
    const kinds = LAYERS.filter((k) => k in item);
    if (!kinds.length) return bad([at, ...Object.keys(item).slice(0, 1)].join("."), "there is no layer called this. A layer is norm, attn, ffn or add.");
    if (kinds.length > 1) return bad(`${at}.${kinds[1]}`, `a layer of its own, and it is written in with ${kinds[0]}.`);
    const kind = kinds[0];
    if (kind === "norm") return layers.push({ kind, type: opt(item, `${at}.`, kind, isName, "the norm's name, as in rms") ?? "", ...(bias ? { bias } : {}) });
    if (kind === "add") {
      if (item.add !== "residual") return bad(`${at}.add`, "this must be residual.");
      if (!layers.length || layers[layers.length - 1].kind === "add") return bad(`${at}.add`, "there is no layer before it for the residual line to go around.");
      return layers.push({ kind });
    }
    const v = opt(item, `${at}.`, kind, isMap, "keys and values") ?? {}, inside = `${at}.${kind}.`;
    const l = { kind, mats: opt(v, inside, "mats", isNames, NAMES) ?? [] };
    const b = opt(v, inside, "bias", isBool, YESNO) ?? bias;
    if (b) l.bias = true;
    if (kind === "ffn") {
      l.act = opt(v, inside, "act", isName, "the activation's name, as in silu");
      const inner = opt(v, inside, "inner", isCount, COUNT);
      if (inner) l.inner = inner;
    } else {
      l.heads = opt(v, inside, "heads", isCount, COUNT);
      l.kvHeads = opt(v, inside, "kv_heads", isCount, COUNT);
      for (const [k, key, ok, want] of [["headSize", "head_size", isCount, COUNT], ["qkNorm", "qk_norm", isName, "the norm's name, as in rms"],
        ["mask", "mask", (x) => x === "causal", "causal"], ["fused", "fused", isBool, YESNO]]) {
        const x = opt(v, inside, key, ok, want);
        if (x !== undefined && x !== false) l[k] = x;
      }
      if (l.fused) {
        // one matrix gives q, k and v together, and is parted in three; it comes first, and o may follow
        if (!l.mats.length) bad(`${inside}fused`, "a fused attention names its matrix in mats, as in mats: [qkv, o].");
        else if (l.mats.length > 2) bad(`${inside}mats`, "with fused: true, mats is the one matrix that gives q, k and v, then the way out if there is one.");
      } else if (l.mats.length && l.mats.map(role).sort().join("").replace("o", "") !== "kqv") bad(`${inside}mats`, "attention is made of q, k and v, and may have an o. With no mats it is drawn closed.");
      if (l.heads && l.kvHeads && l.kvHeads > l.heads) bad(`${inside}kv_heads`, `there are more KV heads than the ${l.heads} heads.`);
      else if (l.heads && l.kvHeads && l.heads % l.kvHeads) bad(`${inside}kv_heads`, `${l.heads} heads cannot share ${l.kvHeads} evenly.`);
    }
    layers.push(l);
  });
  // positions: rotary (on q and k, in attention), learned (a table added to the embedding), or none
  let positions = null;
  if (doc.positions !== undefined && doc.positions !== null) {
    const p = isName(doc.positions) ? { kind: doc.positions } : isMap(doc.positions) ? doc.positions : null;
    if (!p) bad("positions", "this must be rope, learned or none, or keys and values, as in {kind: rope, context: 4096}.");
    else {
      const kind = need(p, "positions.", "kind", (x) => ["rope", "learned", "none"].includes(x), "rope, learned or none");
      const context = opt(p, "positions.", "context", isCount, COUNT), size = opt(p, "positions.", "size", isName, "text, as in 16 × 64");
      if (kind) positions = { kind, ...(context ? { context } : {}), ...(size ? { size } : {}) };
    }
  }
  const e = opt(doc, "", "embed", isMap, "keys and values") ?? {};
  let fields = null;
  if (e.fields !== undefined && e.fields !== null) {
    // a list of names, or of { name: entries }
    const f = Array.isArray(e.fields) && e.fields.length ? e.fields.map((x) => (isName(x) ? { name: x } : isMap(x) && Object.keys(x).length === 1 && isCount(Object.values(x)[0]) ? { name: Object.keys(x)[0], entries: Object.values(x)[0] } : null)) : null;
    if (!f || f.includes(null)) bad("embed.fields", "this must be a list of names, each alone or with its table's entries, as in [wind: 40, motion: 51].");
    else fields = f;
  }
  const vocab = opt(e, "embed.", "vocab", isCount, COUNT), tied = opt(e, "embed.", "tied", isBool, YESNO) ?? false;
  const embed = { ...(fields ? { fields } : {}), ...(vocab ? { vocab } : {}), ...(tied ? { tied } : {}) };
  const h = opt(doc, "", "head", isMap, "keys and values") ?? {}, out = opt(h, "head.", "out", (x) => isName(x) || isCount(x), "text, as in 4 × 38");
  const finalNorm = opt(doc, "", "final_norm", isName, "the norm's name, as in layer");
  const dropout = opt(doc, "", "dropout", isShare, "a share, more than 0 and less than 1, as in 0.1");
  const training = opt(doc, "", "training", isMap, "keys and values") ?? {};
  const frozen = opt(training, "training.", "frozen", (v) => v === "all" || v === "none", "all or none");
  const a = opt(training, "training.", "adapters", isMap, "keys and values");
  let adapters = null;
  if (a) {
    const at = "training.adapters.";
    adapters = { on: need(a, at, "on", isNames, NAMES) ?? [], rank: need(a, at, "rank", isCount, COUNT) };
    const alpha = opt(a, at, "alpha", isPositive, "a number more than 0"), inBlocks = opt(a, at, "blocks", (x) => Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n) && n >= 0), "a list of the blocks' numbers, counted from 0");
    if (alpha !== undefined) adapters.alpha = alpha;
    if (inBlocks) {
      const over = inBlocks.find((n) => blocks && n >= blocks);
      if (over !== undefined) bad(`${at}blocks`, `there is no block ${over}: the ${blocks} blocks are 0 to ${blocks - 1}.`);
      else if (new Set(inBlocks).size !== inBlocks.length) bad(`${at}blocks`, "a block is named twice.");
      else adapters.blocks = [...inBlocks].sort((x, y) => x - y);
    }
    const mats = layers.flatMap((l) => l.mats ?? []);
    for (const n of adapters.on) if (!mats.includes(n)) bad("training.adapters.on", `no layer has a matrix called "${n}".`);
  }
  // what it is doing now: being trained, or only answering (a scoring stage runs the same adapters, frozen)
  let now = null;
  if (doc.now !== undefined && doc.now !== null) {
    const n = isMap(doc.now) ? doc.now : null;
    if (!n) bad("now", "this must be keys and values, as in {doing: training, step: 120, of: 400}.");
    else {
      const doing = need(n, "now.", "doing", (x) => x === "training" || x === "answering", "training or answering");
      const step = opt(n, "now.", "step", (x) => Number.isInteger(x) && x >= 0, "a whole number, 0 or more"), of = opt(n, "now.", "of", isCount, COUNT), stage = opt(n, "now.", "stage", isName, "the stage's name");
      if (step !== undefined && of !== undefined && step > of) bad("now.step", `step ${step} is past the ${of} there are.`);
      if (doing) now = { doing, ...(step !== undefined ? { step } : {}), ...(of ? { of } : {}), ...(stage ? { stage } : {}) };
    }
  }
  const model = { name, blocks, layers, frozen: frozen === undefined ? null : frozen === "all", adapters, shape };
  // the newer keys are on the model only when the description gives them, so a model of the first notation reads as it did
  for (const [k, x] of Object.entries({ positions, embed: Object.keys(embed).length ? embed : null, head: out !== undefined ? { out: String(out) } : null, finalNorm, dropout, now })) if (x !== null && x !== undefined) model[k] = x;
  return { model: problems.length ? null : model, problems };
}

// ---------------------------------------------------------------- drawing it
/** the width asked for when none is, a phone's; the widest the drawing itself grows; what is clear at its sides */
export const WIDTH = 390;
const WIDEST = 560, EDGE = 8;
const GAP = 32, R = 10, SIDE = 30, BESIDE = 8, BIAS = 20;   // an arrow between layers; a circle; an adapter's boxes, and their place beside a matrix; the room a bias takes
const NAMES = { attn: "attention", ffn: "feed-forward" };
const num = (n) => n.toLocaleString("en-US");
/** a matrix as it is written on its box: q is Q, gate is gate */
const matName = (n) => (n.length === 1 ? n.toUpperCase() : n);
const matWidth = (n, l) => Math.max(52, Math.ceil(wide(matName(n))) + 16) + (l?.bias ? BIAS : 0);

/** The diagrams' pen (widgets/shapes.js), its fills from the model: hatched when frozen, the accent when trained. */
function pen(m) {
  // only answering now: nothing is trained, so every weight there is is drawn frozen, the adapters' too
  const answering = m.now?.doing === "answering";
  const p = shapesPen({ weights: m.frozen === null ? "" : m.frozen || answering ? "frozen" : "trained" });
  p.adapter = answering ? "frozen" : "trained";
  return p;
}

const adapted = (m, n) => !!m.adapters?.on.includes(n);
const cellWidth = (m, n, l) => matWidth(n, l) + (adapted(m, n) ? BESIDE + SIDE : 0);
/** a layer's matrices: those side by side at its foot, and the one at its head */
const splitMats = (l) => {
  if (l.kind === "attn") {
    if (l.fused) return { feet: l.mats.slice(0, 1), top: l.mats[1] ?? null };
    return { feet: ["q", "k", "v"].flatMap((x) => l.mats.filter((n) => role(n) === x)), top: l.mats.find((n) => role(n) === "o") ?? null };
  }
  return l.mats.length > 1 ? { feet: l.mats.slice(0, -1), top: l.mats[l.mats.length - 1] } : { feet: l.mats, top: null };
};

/** Matrices side by side over one line that feeds them all, from (cx, y): where each one's line comes out at its top.
 *  An adapter stands beside its matrix, A then B, fed by the same line and added to what the matrix gives. A matrix
 *  with a bias has "+b" in its corner. */
function matrices(p, m, names, cx, y, room, l) {
  const any = names.some((n) => adapted(m, n)), straight = names.length === 1 && !any, h = any ? 58 : 40, bus = y - 12, foot = bus - 18, top = foot - h;
  const total = names.reduce((s, n) => s + cellWidth(m, n, l), 0), gap = names.length > 1 ? Math.min(44, (room - total) / (names.length - 1)) : 0;
  let x = names.length > 1 ? cx - (total + gap * (names.length - 1)) / 2 : cx - matWidth(names[0], l) / 2;
  const xs = [cx], outs = [];
  for (const n of names) {
    const w = matWidth(n, l), mx = x + w / 2, bx = l?.bias ? mx - BIAS / 2 : mx;
    p.arrow([mx, straight ? y : bus], [mx, foot]);
    p.box(mx, foot, w, h, "", { fill: p.weights, data: { mat: n } });
    p.text(matName(n), bx, foot - h / 2 + 5.5, "middle", p.weights);
    if (l?.bias) { p.small("+b", x + w - 6, foot - h + 15, "end", p.weights); p.front[p.front.length - 1].data = { bias: n }; }
    xs.push(mx);
    if (adapted(m, n)) {
      const ax = x + w + BESIDE + SIDE / 2, join = top - 20;
      p.arrow([ax, bus], [ax, foot]);
      p.box(ax, foot, SIDE, 22, "A", { fill: p.adapter, r: 4, data: { adapter: n } });
      p.arrow([ax, foot - 22], [ax, foot - 36]);
      p.box(ax, foot - 36, SIDE, 22, "B", { fill: p.adapter, r: 4, data: { adapter: n } });
      p.arrow([ax, top], [ax, join], [mx + 8, join]);
      p.line([mx, top], [mx, join + 8]);
      p.circle(mx, join, "+", 8);
      p.small(`r=${m.adapters.rank}`, ax + SIDE / 2, join - 5, "end");
      xs.push(ax);
      outs.push({ name: n, x: mx, y: join - 8 });
    } else outs.push({ name: n, x: mx, y: top });
    x += cellWidth(m, n, l) + gap;
  }
  if (!straight) p.line([cx, y], [cx, bus]);
  if (!straight) p.line([Math.min(...xs), bus], [Math.max(...xs), bus]);
  return { outs, top: Math.min(...outs.map((o) => o.y)) };
}

/** q, k and v from one fused matrix: its line parted in three over a bar, each part where attention takes it. */
function parted(p, row, cx) {
  const [one] = row.outs, step = 80, xs = [cx - step, cx, cx + step], y = row.top - 14;
  p.arrow([one.x, one.y], [one.x, y]);
  p.front.push({ class: "bar2", rect: [xs[0] - 4, y - 5, xs[2] - xs[0] + 8, 5], r: 1, data: { op: "split" } });
  p.small("split", xs[2] + 12, y + 1);
  return { outs: ["q", "k", "v"].map((name, i) => ({ name, x: xs[i], y: y - 5 })), top: y - 5 };
}

/** What attention does with Q, K and V, once a head: Q and K (each through its norm and its rotary positions, when the
 *  model has them) are multiplied, scaled, masked when it is causal, and put through the softmax, and what comes out
 *  multiplies V. Each result goes straight up into the next box. Then the heads are joined. */
function attention(p, m, row, l, cx, w) {
  const [q, k, v] = row.outs, many = l.heads > 1, H = 26, UP = 16, x = (q.x + k.x) / 2, under = p.back.length;
  const foot = row.top - (many ? 28 : 18), scale = ["scale 1/√d", { t: "k", shift: "sub" }];
  const op = (at, from, to, label, name, dashed = false) => p.box((from + to) / 2, at, to - from, H, label, { r: 4, data: { op: name }, dashed });
  const over = (top) => { p.arrow([x, top], [x, top - UP]); return top - UP; };
  // a step on Q and on K, side by side: its top
  let qk = foot;
  const each = (label, name) => {
    const half = Math.min(40, (k.x - q.x) / 2 - 4);
    for (const o of [q, k]) { p.arrow([o.x, o.y === null ? qk + UP : o.y], [o.x, qk]); op(qk, o.x - half, o.x + half, label, name); o.y = null; }
    qk -= H + UP;
  };
  if (l.qkNorm) each(`${l.qkNorm} norm`, "qk-norm");
  if (m.positions?.kind === "rope") each("RoPE", "rope");
  for (const o of [q, k]) p.arrow([o.x, o.y === null ? qk + UP : o.y], [o.x, qk]);
  let at = op(qk, q.x - 22, k.x + 22, "matmul", "qk");
  at = op(over(at), x - 50, x + 50, scale, "scale");
  if (l.mask) at = op(over(at), x - 50, x + 50, `${l.mask} mask`, "mask");
  at = op(over(at), x - 50, x + 50, "softmax", "softmax");
  const last = over(at);
  p.arrow([v.x, v.y], [v.x, last]);
  at = op(last, x - 50, v.x + 22, "matmul", "qkv");
  if (!many) return at;
  const half = Math.min(w / 2 - 10, Math.max(cx - q.x, v.x - cx) + 60), own = p.back.splice(under);
  p.plate(cx - half, at - 10, 2 * half, foot - at + 20, l.heads);
  p.back.push(...own);
  p.small(`×${l.heads}`, cx + half - 8, foot - 4, "end");
  p.arrow([cx, at], [cx, at - 34]);
  return p.bar(cx, at - 34, "concat");
}

/** what is said of a layer under its name: its heads (and their size, and the KV heads when fewer), its inner width */
const notes = (l) => {
  if (l.kind === "ffn") return [l.inner ? `inner ${num(l.inner)}` : ""].filter(Boolean);
  const heads = l.heads ? `${l.heads} heads${l.headSize ? ` of ${l.headSize}` : ""}` : l.headSize ? `head size ${l.headSize}` : "";
  // KV heads only when fewer than the heads: as many reads as plain multi-head attention, not grouped
  const kv = l.kvHeads && !(l.heads && l.kvHeads >= l.heads) ? `${l.kvHeads} KV heads` : "";
  return [heads, kv].filter(Boolean);
};

/** An attention or feed-forward layer with its matrices showing, its foot at y: its top. */
function opened(p, m, l, cx, y, w) {
  const { feet, top } = splitMats(l), room = w - 24;
  let row = matrices(p, m, feet, cx, y, room, l);
  if (l.fused) row = parted(p, row, cx);
  let at;
  const gate = l.kind === "ffn" && feet.length === 2 && feet.includes("gate");
  if (gate) {
    // the gate goes through the activation, then multiplies the other matrix's result
    const g = row.outs.find((o) => o.name === "gate"), o = row.outs.find((q) => q !== g), side = Math.sign(g.x - cx);
    let gy = g.y;
    if (l.act) { p.arrow([g.x, gy], [g.x, row.top - 16]); gy = p.box(g.x, row.top - 16, Math.ceil(wide(l.act, 13, "sans")) + 20, 24, l.act, { r: 4 }); }
    const my = gy - 16;
    p.arrow([g.x, gy], [g.x, my], [cx + side * R, my]);
    p.arrow([o.x, o.y], [o.x, my], [cx - side * R, my]);
    p.circle(cx, my, "×");
    at = my - R;
  } else if (l.kind === "attn") at = attention(p, m, row, l, cx, w);
  else if (l.act) {
    const half = Math.max(50, ...row.outs.map((o) => Math.abs(o.x - cx) + 22)), foot = row.top - 18;
    for (const o of row.outs) p.arrow([o.x, o.y], [o.x, foot]);
    at = p.box(cx, foot, 2 * half, 34, l.act);
  } else {
    const join = row.top - 14;
    for (const o of row.outs) p.line([o.x, o.y], [o.x, join], [cx, join]);
    at = join;
  }
  let head = at - 60 - Math.max(0, notes(l).length - 2) * 17;
  if (top) { const last = matrices(p, m, [top], cx, at, room, l); at = last.top; head = Math.min(at - 12, last.top + 40 - 60 - Math.max(0, notes(l).length - 2) * 17); }
  p.line([cx, at], [cx, head]);
  p.back.unshift({ class: "open", rect: [cx - w / 2, head, w, y - head], r: 10, data: { layer: l.kind } });
  p.front.push({ class: "glyph", path: GLYPHS[l.kind], at: [cx + w / 2 - 22, head + 10] });
  p.text(NAMES[l.kind], cx - w / 2 + 12, head + 23, "start");
  notes(l).forEach((t, i) => p.small(t, cx - w / 2 + 12, head + 41 + 17 * i));
  return head;
}

/** a norm's words: its kind, and +b when it has a bias */
const normLabel = (type, bias) => `${type} norm${bias ? " +b" : ""}`.trim();

/** One block: its layers from the bottom up, each residual line around the layers it skips, with dropout on each
 *  branch before its add when the model has it. */
function blockView(p, m, x0, colW) {
  const left = x0 + 32, w = colW - 6 - 32 - 12, cx = left + w / 2, rail = x0 + 16;
  let y = p.pill(cx, 0, "block in");
  const foot = y - 24;
  let from = null;
  m.layers.forEach((l, i) => {
    let next = y - (i ? GAP : 24 + GAP);
    if (l.kind === "add") {
      if (m.dropout) { p.arrow([cx, y], [cx, y - 14]); y = p.box(cx, y - 14, 110, 22, `dropout ${m.dropout}`, { r: 4, dashed: true, data: { op: "dropout" } }); next = y - GAP; }
      const c = next - R;
      p.arrow([cx, y], [cx, next]);
      p.arrow([cx, from], [rail, from], [rail, c], [cx - R, c]);
      p.circle(cx, c, "+");
      y = c - R; from = null;
      return;
    }
    from ??= next + GAP - 10;
    if (l.kind === "norm") { p.arrow([cx, y], [cx, next]); y = p.box(cx, next, Math.min(w, 200), 28, normLabel(l.type, l.bias), { fill: p.weights, r: 6, data: { layer: "norm" } }); }
    else if (l.mats.length && splitMats(l).feet.length) { p.line([cx, y], [cx, next]); y = opened(p, m, l, cx, next, w); }
    else {
      const sub = [notes(l)[0] ?? "", l.act ?? ""].filter(Boolean).join(", ");
      p.arrow([cx, y], [cx, next]); y = p.box(cx, next, Math.min(w, 260), 56, NAMES[l.kind], { fill: p.weights, glyph: l.kind, sub, data: { layer: l.kind } });
    }
  });
  const head = y - (m.layers[m.layers.length - 1].kind === "add" ? 20 : 36);   // room for the ×N over a layer's box
  // the plate goes behind everything, under the layers' own boxes
  const own = p.back.splice(0);
  p.plate(x0, head, colW - 6, foot - head, m.blocks, 12);
  p.back.push(...own);
  if (m.blocks > 1) p.text(`×${m.blocks}`, x0 + colW - 18, head + 24, "end");
  p.arrow([cx, y], [cx, head - 30]);
  if (m.shape) p.small(m.shape, cx + 10, foot + 16);
  return { top: p.pill(cx, head - 30, "block out"), cx };
}

/** blocks' numbers as they are said: 0 to 13 when they run on, else the count and the first few */
const blocksSaid = (bs, of) => {
  const run = bs.every((n, i) => !i || n === bs[i - 1] + 1);
  return run ? (bs.length === 1 ? `in block ${bs[0]} of ${of}` : `in blocks ${bs[0]} to ${bs[bs.length - 1]} of ${of}`) : `in ${bs.length} of ${of} blocks: ${bs.join(", ")}`;
};
/** the adapters in words, for the line under the picture: the rank, the alpha, the blocks they are in */
const adaptersSaid = (m) => {
  const a = m.adapters;
  if (!a || (a.alpha === undefined && !a.blocks)) return "";
  return [`LoRA r=${a.rank}`, a.alpha !== undefined ? `α=${a.alpha}` : "", a.blocks ? blocksSaid(a.blocks, m.blocks) : `in all ${m.blocks} blocks`].filter(Boolean).join(", ");
};

/** The whole model: what goes in, the embedding (its fields summed, its positions added), the stack, the norm and the
 *  head (tied to the embedding when they share a matrix), what comes out. */
function modelView(p, m, x0, colW) {
  const cx = x0 + colW / 2, w = Math.min(colW - 24, 320), e = m.embed ?? {}, learned = m.positions?.kind === "learned";
  const step = (y, draw) => { p.arrow([cx, y], [cx, y - GAP]); return draw(y - GAP); };
  let y = p.pill(cx, 0, "tokens in");
  let embedBox = null;
  if (e.fields) {
    // each field its own table, side by side over the tokens' line, all into one sum: that sum is the embedding. The
    // row is as wide as its names need, up to the column; a name still too long for its table is cut, with …
    const n = e.fields.length, gap = 6, need = n * (Math.ceil(Math.max(...e.fields.map((f) => wide(f.name, 13, "sans")))) + 12) + gap * (n - 1);
    const rw = Math.max(w, Math.min(colW - 24, need)), fw = (rw - gap * (n - 1)) / n, bus = y - 12, foot = bus - 18, h = 40, top = foot - h, sum = top - 34;
    p.line([cx, y], [cx, bus]);
    e.fields.forEach((f, i) => {
      const fx = cx - rw / 2 + fw / 2 + i * (fw + gap);
      p.arrow([fx, bus], [fx, foot]);
      p.front.push({ class: `box${p.weights === "trained" ? " trained" : ""}`, rect: [fx - fw / 2, top, fw, h], r: 4, data: { field: f.name } });
      if (p.weights === "frozen") p.hatch(fx - fw / 2, top, fw, h);
      p.small(f.name, fx, top + 17, "middle", p.weights, fw - 6);
      if (f.entries) p.small(num(f.entries), fx, top + 33, "middle", p.weights, fw - 6);
      p.line([fx, top], [fx, sum + (Math.abs(fx - cx) < R ? R : 0)], ...(Math.abs(fx - cx) < R ? [] : [[cx + Math.sign(fx - cx) * R, sum]]));
    });
    p.line([cx - rw / 2 + fw / 2, bus], [cx + rw / 2 - fw / 2, bus]);
    p.circle(cx, sum, "+");
    p.text("embedding", cx - R - 6, sum - 6, "end", "", w / 2 - R - 6);
    p.small(`${n} fields, summed`, cx + R + 6, sum - 6, "start", "", w / 2 - R - 6);
    y = sum - R;
    embedBox = { x: cx - rw / 2, y: top, w: rw, h };
  } else {
    y = step(y, (f) => p.box(cx, f, w, 52, "embedding", { fill: p.weights, glyph: "embed", sub: e.vocab ? `vocabulary ${num(e.vocab)}` : "", data: { layer: "embed" } }));
    embedBox = { x: cx - w / 2, y, w, h: 52 };
  }
  if (learned) {
    // a table of positions added to it
    const c = y - GAP - 10, px = cx + w / 2 - 50;
    p.arrow([cx, y], [cx, c + R]);
    p.box(px, c + 15, 90, 30, "positions", { r: 4, fill: p.weights, data: { layer: "positions" } });
    p.arrow([px - 45, c], [cx + R, c]);
    p.circle(cx, c, "+");
    if (m.positions.size) p.small(m.positions.size, px, c + 32, "middle");
    y = c - R;
  }
  if (m.dropout) { p.arrow([cx, y], [cx, y - 14]); y = p.box(cx, y - 14, 110, 22, `dropout ${m.dropout}`, { r: 4, dashed: true, data: { op: "dropout" } }); }
  if (m.shape) p.small(m.shape, cx + 10, y - GAP / 2 + 4);
  const rope = m.positions?.kind === "rope" ? `RoPE${m.positions.context ? `, context ${num(m.positions.context)}` : ""}` : m.positions?.context ? `context ${num(m.positions.context)}` : "";
  y = step(y, (f) => {
    const parts = [...new Set(m.layers.map((l) => NAMES[l.kind]).filter(Boolean))].join(", "), a = m.adapters, h = (a ? 112 : 76) + (rope ? 18 : 0);
    const room = w - 48, lines = [`LoRA r=${a?.rank} on ${a?.on.map(matName).join(", ")}`, `LoRA r=${a?.rank} on ${a?.on.length} matrices`];
    const lora = a && (lines.find((t) => wide(t, 13, "sans") <= room) ?? lines[1]);
    p.plate(cx - w / 2, f - h, w, h, m.blocks);
    p.box(cx, f, w, h, "", { fill: p.weights, glyph: "block", data: { layer: "stack" } });
    p.text(m.blocks > 1 ? `block ×${m.blocks}` : "block", cx, f - h + 32, "middle", p.weights);
    p.small(parts, cx, f - h + 54, "middle", p.weights, room);
    if (rope) p.small(rope, cx, f - h + 72, "middle", p.weights, room);
    if (lora) p.box(cx, f - 12, Math.ceil(wide(lora, 13, "sans")) + 24, 26, lora, { fill: p.adapter, r: 4 });
    return f - h - (m.blocks > 1 ? 6 : 0);
  });
  // the final norm by its kind: the description's, else the block's own
  const kind = m.finalNorm ?? m.layers.find((l) => l.kind === "norm")?.type ?? "";
  y = step(y, (f) => p.box(cx, f, Math.min(w, 200), 28, normLabel(kind, m.layers.some((l) => l.kind === "norm" && l.bias)), { fill: p.weights, r: 6, data: { layer: "final-norm" } }));
  y = step(y, (f) => p.box(cx, f, w, 52, "head", { fill: p.weights, glyph: "head", sub: e.tied ? "the embedding's matrix" : "", data: { layer: "head" } }));
  const headBox = { x: cx - w / 2, y, w, h: 52 };
  if (e.tied) p.connector(embedBox, headBox, { label: "one matrix, tied", rail: cx - w / 2 - 14, end: false, data: { tied: "embedding" } });
  const out = m.head?.out ?? (e.vocab && !e.fields ? num(e.vocab) : "");
  if (out) p.small(out, cx + 10, y - GAP / 2 + 4);
  return { top: step(y, (f) => p.pill(cx, f, "logits out")), cx };
}

/** The picture as a scene on the vector layer. zoom: "model" or "block", of the one description. width: the room there
 *  is, in pixels (390 without one); a row of matrices too wide for it makes the scene wider, and the page scales it. */
export function sceneOf(m, { zoom = "model", width = WIDTH, words = null } = {}) {
  if (zoom !== "model" && zoom !== "block") throw new TypeError(`model diagram: zoom is "model" or "block", not "${zoom}"`);
  const W = { ...WORDS, ...(words ?? {}) };
  const title = zoom === "block" ? `${m.name}, one block` : m.name;
  // the room a layer's matrices need: side by side at its foot, and beside its name at its head
  const rooms = zoom === "block" ? m.layers.filter((l) => l.mats?.length).flatMap((l) => {
    const { feet, top } = splitMats(l);
    return [feet.reduce((s, n) => s + cellWidth(m, n, l) + 12, 12), l.fused ? 240 : 0, top ? 2 * (wide(NAMES[l.kind]) + 20) + matWidth(top, l) : 0];
  }) : [];
  const colW = Math.max(Math.min(WIDEST, width - 2 * EDGE), Math.ceil(Math.max(0, ...rooms)) + 50), w = Math.max(width, colW + 2 * EDGE, Math.ceil(wide(title)) + 4 * EDGE), x0 = (w - colW) / 2;
  const p = pen(m), { top, cx } = (zoom === "block" ? blockView : modelView)(p, m, x0, colW);
  // what the fills mean, under the picture, then what the adapters are and what the model is doing now
  let foot = 12;
  const answering = m.now?.doing === "answering";
  const key = [...(m.frozen || (answering && (m.frozen !== null || m.adapters)) ? ["frozen"] : []), ...(!answering && (m.frozen === false || m.adapters) ? ["trained"] : [])];
  key.forEach((k, i) => { const x = cx + (i - key.length / 2) * 100 + 8; p.box(x + 11, 42, 22, 18, "", { fill: k, r: 4 }); p.small(W[k], x + 28, 37.5); foot = 54; });
  const room = Math.min(colW, w - 2 * EDGE) - 16, said = adaptersSaid(m);
  if (said) { p.small(said, cx, foot + 18, "middle", "", room); p.front[p.front.length - 1].data = { said: "adapters" }; foot += 24; }
  if (m.now) {
    const n = m.now, steps = n.step !== undefined ? (n.of ? W.stepOf : W.step).replace("{step}", num(n.step)).replace("{of}", n.of ? num(n.of) : "") : "";
    const line = n.doing === "training" ? [W.training, steps, n.stage ?? ""] : [W.answering, n.stage ?? ""];
    const t = fit(line.filter(Boolean).join(", "), room - 20, { face: "sans", size: 13 }), x = cx - (wide(t, 13, "sans") + 16) / 2;
    p.status(x, foot + 18, n.doing === "training" ? "busy" : "idle", t);
    foot += 24;
  }
  const up = 40 - top;
  p.text(title, cx, top - 16);
  return { w, h: up + foot, class: "fd md", label: `${title}: ${zoom === "block" ? m.layers.map((l) => (l.kind === "add" ? "residual add" : NAMES[l.kind] ?? l.kind)).join(", ") : `tokens in, embedding, ${m.blocks} blocks, norm, head, logits out`}${m.now ? `; ${m.now.doing === "training" ? W.training : W.answeringBrief}` : ""}`,
    items: [{ g: [...p.back, ...p.front], at: [0, up] }] };
}

/** The words the drawing writes about what the model is doing now and what its fills mean, in English: a
 *  page in another language passes its own as sceneOf's words (any of them; the rest stay these). step and stepOf are
 *  patterns with {step} and {of}; answeringBrief is what the picture's name for a reader ends with. */
export const WORDS = { training: "training now", answering: "only answering, nothing trained", answeringBrief: "only answering", step: "step {step}", stepOf: "step {step} of {of}", frozen: "frozen", trained: "trained" };

/** The styles: the Feynman drawing's own for the lines, and the diagrams' shapes for the rest. The page's tokens
 *  colour it. */
export const CSS = `${LINES}${SHAPES}`;

/** Text to everything: { ok, model, problems, svg }. With a problem there is no picture. */
export function read(text, yaml, opts = {}) {
  const { model, problems } = parse(text, yaml);
  return { ok: !problems.length, model, problems, svg: model ? toSVG(sceneOf(model, opts)) : "" };
}
