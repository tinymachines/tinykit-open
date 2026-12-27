// The diagrams' shapes: the boxes, plates, pills, bars, circles, arrows and words the model diagram drew with, made
// here so a second notation draws with the same ones and does not draw them again. With them, what the panel needed
// and did not have: a meter (used of total), a mark of what a thing is doing (busy, idle, waiting, failed: a mark and
// a word, never colour alone), a connector with a label between two boxes, and a part of a drawing that is a link.
// Plain JavaScript with no DOM: each shape is items of a scene on the vector layer (widgets/vector/scene.js).
// docs/diagram-shapes.md has them all.
import { arrowhead, path } from "./feynman.js";
import { fit, measure } from "./vector/scene.js";

const f1 = (v) => Math.round(v * 10) / 10;

/** a glyph, 12 by 12, for a box's corner: by its name here, or a path of its own */
export const GLYPHS = {
  // the model diagram's: a lookup table, two stacked cards, lines meeting, wide in the middle, a row of scores
  embed: "M0 0H12V12H0ZM0 4H12M0 8H12M4 0V12", block: "M0 3H9V12H0ZM3 3V0H12V9H9", attn: "M0 12L6 0L12 12M6 12V0",
  ffn: "M3 12L0 6L3 0H9L12 6L9 12Z", head: "M1 12V7M6 12V0M11 12V9",
  // the hardware's: a machine in a rack (two units), a chip with its pins, a cloud
  machine: "M0 1H12V5H0ZM0 7H12V11H0ZM2 3H4M2 9H4", gpu: "M2 2H10V10H2ZM4 0V2M8 0V2M4 10V12M8 10V12M0 4H2M0 8H2M10 4H12M10 8H12",
  session: "M3 10H10A2 2 0 0 0 10 6A3 3 0 0 0 4 5A2.5 2.5 0 0 0 3 10Z",
};
/** what a thing may be doing, each with a mark of its own shape: a filled dot, an empty ring, a ring with a clock's
 *  hand, a cross */
export const STATUS = ["busy", "idle", "waiting", "failed"];

/** The shapes a state's mark may be, each one path about 11 across round (cx, cy): a circle, a circle with
 *  a clock's hand, a cross, a square, a diamond, a triangle pointing right, a tick, a bar. A state is one of these,
 *  filled or not, so a square and a filled square are two looks. */
export const MARKS = {
  circle: (cx, cy) => `M${f1(cx - 5.5)} ${cy}A5.5 5.5 0 1 0 ${f1(cx + 5.5)} ${cy}A5.5 5.5 0 1 0 ${f1(cx - 5.5)} ${cy}Z`,
  clock: (cx, cy) => `${MARKS.circle(cx, cy)}M${cx} ${f1(cy - 3.2)}V${cy}H${f1(cx + 2.6)}`,
  cross: (cx, cy) => `M${f1(cx - 4.5)} ${f1(cy - 4.5)}L${f1(cx + 4.5)} ${f1(cy + 4.5)}M${f1(cx + 4.5)} ${f1(cy - 4.5)}L${f1(cx - 4.5)} ${f1(cy + 4.5)}`,
  square: (cx, cy) => `M${f1(cx - 4.5)} ${f1(cy - 4.5)}H${f1(cx + 4.5)}V${f1(cy + 4.5)}H${f1(cx - 4.5)}Z`,
  diamond: (cx, cy) => `M${cx} ${f1(cy - 6.5)}L${f1(cx + 6.5)} ${cy}L${cx} ${f1(cy + 6.5)}L${f1(cx - 6.5)} ${cy}Z`,
  triangle: (cx, cy) => `M${f1(cx - 4.5)} ${f1(cy - 6)}L${f1(cx + 6.5)} ${cy}L${f1(cx - 4.5)} ${f1(cy + 6)}Z`,
  tick: (cx, cy) => `M${f1(cx - 5)} ${f1(cy + 0.5)}L${f1(cx - 1.5)} ${f1(cy + 4)}L${f1(cx + 5.5)} ${f1(cy - 4.5)}`,
  bar: (cx, cy) => `M${f1(cx - 5.5)} ${cy}H${f1(cx + 5.5)}`,
};
/** a state's name as part of a class and of a token: "not taken" is not-taken */
const slug = (s) => String(s).trim().replace(/[^\w-]+/g, "-");
/** A page's own states, checked: { name: { shape, colour, fill } }. shape is one of MARKS; colour is a CSS
 *  colour, the fallback of the state's token (--st-<name>); fill is true (filled with its colour) or a colour of its
 *  own (the fallback of --st-<name>-fill). No two states may look alike, a shape filled the same way, so that colour
 *  is never the only sign: that throws, as does a shape there is not. */
function checked(states) {
  const looks = new Map();
  for (const [name, s] of Object.entries(states ?? {})) {
    if (!MARKS[s?.shape]) throw new TypeError(`shapes: the state "${name}" has the shape "${s?.shape}"; a shape is one of ${Object.keys(MARKS).join(", ")}`);
    const look = `${s.shape}${s.fill ? " filled" : ""}`;
    if (looks.has(look)) throw new TypeError(`shapes: the states "${looks.get(look)}" and "${name}" look alike (${look}); give one another shape, or fill one`);
    looks.set(look, name);
  }
  return states ?? {};
}
/** The rules that colour a page's own states, to put after the shapes' CSS: each state's mark drawn in its
 *  token, --st-<name>, with the colour written as the fallback; a filled one filled with it, or with --st-<name>-fill.
 *  scope: the class the drawing has (.md). */
export function stateCSS(states, scope = ".md") {
  return Object.entries(checked(states)).map(([name, s]) => {
    const k = slug(name), line = s.colour ? `${scope} .status.st-${k} { stroke: var(--st-${k}, ${s.colour}); }\n` : "";
    const fill = !s.fill ? "" : typeof s.fill === "string" ? `var(--st-${k}-fill, ${s.fill})` : s.colour ? `var(--st-${k}, ${s.colour})` : "";
    return `${line}${fill ? `${scope} .status.st-${k}.filled { fill: ${fill}; }\n` : ""}`;
  }).join("");
}

/** how wide a label is at a size and in a face (the names' sans-600 at 16 unless said) */
export const wide = (t, size = 16, face = "sans-600") => measure(t, { face, size }).width;

/** A pen: what it draws goes into back (lines, plates) and front (boxes, words), each a list of scene items, drawn
 *  back first. weights: "frozen", "trained" or "" (what a box's fill is when a caller passes p.weights). Every shape is
 *  drawn upward from the y it is given (y is down, and a diagram's input is at the bottom), and gives back its top. */
export function pen({ weights = "", states = null } = {}) {
  const back = [], front = [], own = checked(states);
  /** a name (sans-600, 16) and a smaller note (sans, 13). on: the box it is on, "frozen" (the hatching is kept off it)
   *  or "trained" (on the accent). width: cut to fit it, with "…" */
  const text = (t, x, y, anchor = "middle", on = "", width = 0) => {
    const s = width && typeof t === "string" ? fit(t, width, { face: "sans-600", size: 16 }) : t;
    if (s) front.push({ class: on ? `name ${on}` : "name", text: s, x, y, anchor, face: "sans-600", size: 16 });
  };
  const small = (t, x, y, anchor = "start", on = "", width = 0) => {
    const s = width && typeof t === "string" ? fit(t, width, { face: "sans", size: 13 }) : t;
    if (s) front.push({ class: on ? `note ${on}` : "note", text: s, x, y, anchor, face: "sans", size: 13 });
  };
  const line = (...pts) => back.push({ class: "ln", path: path(pts.map(([x, y]) => ({ x, y }))) });
  /** a line ending in an arrowhead at its last point */
  const arrow = (...pts) => {
    const [x, y] = pts[pts.length - 1], [px, py] = pts[pts.length - 2], len = Math.hypot(x - px, y - py) || 1, tx = (x - px) / len, ty = (y - py) / len;
    line(...pts.slice(0, -1), [x - tx * 5, y - ty * 5]);
    back.push({ class: "arrow", path: arrowhead({ x: x - tx * 5, y: y - ty * 5 }, tx, ty) });
  };
  /** frozen weights: lines across the box, so they are told apart with no colour */
  const hatch = (x, y, w, h) => {
    const [x0, y0, x1, y1] = [x + 4, y + 4, x + w - 4, y + h - 4], d = [];
    for (let c = x0 + y0 + 6; c < x1 + y1; c += 8) { const a = Math.max(x0, c - y1), b = Math.min(x1, c - y0); d.push(path([{ x: a, y: c - a }, { x: b, y: c - b }])); }
    front.push({ class: "hatch", path: d.join("") });
  };
  /** A state's mark alone, its middle at (cx, cy). One of the pen's own states (pen({ states })) is one path of its
   *  shape, classed st-<name> for its colour (stateCSS) and filled when the state is; else one of the four of doing
   *  (busy, idle, waiting, failed), drawn as they always were, in the words' colour. A page's own state with the
   *  name of one of the four is the page's. Any other state throws. */
  const mark = (cx, cy, state) => {
    const data = { status: state }, s = own[state], r = 5;
    if (s) front.push({ class: `status mark mark-${s.shape} st-${slug(state)}${s.fill ? " filled" : ""}`, path: MARKS[s.shape](cx, cy), data });
    else if (!STATUS.includes(state)) throw new TypeError(`shapes: a status is ${[...new Set([...STATUS, ...Object.keys(own)])].join(", ")}, not "${state}"`);
    else if (state === "busy") front.push({ class: "status busy", circle: [cx, cy, r], data });
    else if (state === "failed") front.push({ class: "status failed", path: `M${cx - 4} ${cy - 4}L${cx + 4} ${cy + 4}M${cx - 4} ${cy + 4}L${cx + 4} ${cy - 4}`, data });
    else {
      front.push({ class: `status ${state}`, circle: [cx, cy, r], data });
      if (state === "waiting") front.push({ class: "status hand", path: `M${cx} ${cy - 3}V${cy}H${cx + 2.5}` });
    }
  };
  /** What a thing is doing, at (x, y) on its baseline: its mark, then its word (the state's own unless word says
   *  otherwise). Gives the x where it ends. */
  const status = (x, y, state, word = state) => {
    mark(x + 6, y - 4.5, state);
    small(word, x + 16, y);
    return Math.round((x + 16 + wide(word, 13, "sans")) * 10) / 10;
  };
  /** A legend: each state's mark with its word, from (x, y) on the first baseline, left to right, on a
   *  new line when the next would pass x + width. entries: [state, word] pairs, or states alone (the word is then
   *  the state's name). Each is one group (data-legend, and id-<name> when id is given). gap: the room between two;
   *  line: from one baseline to the next. Gives the last baseline. */
  const legend = (x, y, width, entries, { gap = 18, line = 26, id } = {}) => {
    let at = x, base = y;
    for (const e of entries) {
      const [state, word = state] = Array.isArray(e) ? e : [e];
      const w = 16 + wide(word, 13, "sans");
      if (at > x && at + w > x + width) { at = x; base += line; }
      const f0 = front.length;
      status(at, base, state, word);
      front.push({ g: front.splice(f0), data: { legend: state }, ...(id != null ? { id: `${id}-${slug(state)}` } : {}) });
      at += w + gap;
    }
    return base;
  };
  /** A box centred on x with its foot at y: its top comes back. fill: "frozen", "trained" or ""; glyph: a name in
   *  GLYPHS or a path, in its top right corner; sub: a note under its name; status: what it is doing, at its foot on
   *  the left (the box must be tall enough for it, 52 or more); dashed: a dashed edge (a thing that is not ours, a
   *  step that is only in training); id and data go on the box. Its name is cut to fit it. */
  const box = (x, y, w, h, label, { fill = "", r = 8, sub = "", glyph = "", data, id, status: st, dashed = false } = {}) => {
    const cls = ["box", fill === "trained" ? "trained" : "", dashed ? "dashed" : ""].filter(Boolean).join(" ");
    front.push({ class: cls, rect: [x - w / 2, y - h, w, h], r, ...(id != null ? { id } : {}), ...(data ? { data } : {}) });
    if (fill === "frozen") hatch(x - w / 2, y - h, w, h);
    const room = w - 12 - (glyph && h < 60 ? 48 : 0), mid = st ? y - h / 2 - 8 : y - h / 2;
    if (h < 30) small(label, x, mid + 4.5, "middle", fill, room);
    else text(label, x, mid + (sub ? -3 : 5.5), "middle", fill, room);
    small(sub, x, mid + 15, "middle", fill, w - 12);
    if (glyph) front.push({ class: `glyph ${fill}`.trim(), path: GLYPHS[glyph] ?? glyph, at: [x + w / 2 - 20, y - h + 8] });
    if (st) status(x - w / 2 + 10, y - 9, st);
    return y - h;
  };
  /** a thing that repeats `times` over: a second card behind it */
  const plate = (x, y, w, h, times = 1, r = 8, { dashed = false, id, data } = {}) => {
    const cls = dashed ? "plate dashed" : "plate";
    if (times > 1) back.push({ class: cls, rect: [x + 6, y - 6, w, h], r });
    back.push({ class: cls, rect: [x, y, w, h], r, ...(id != null ? { id } : {}), ...(data ? { data } : {}) });
  };
  /** a circle with a sign in it: "+" adds, "×" multiplies */
  const circle = (x, y, sign, r = 10) => {
    const k = sign === "+" ? r * 0.55 : r * 0.4;
    front.push({ class: "box", circle: [x, y, r], data: { sign } }, { class: "ln", path: sign === "+" ? `M${x - k} ${y}H${x + k}M${x} ${y - k}V${y + k}` : `M${x - k} ${y - k}L${x + k} ${y + k}M${x - k} ${y + k}L${x + k} ${y - k}` });
  };
  /** parts joined end to end, or parted: a small bar, its label beside it */
  const bar = (x, y, label) => { front.push({ class: "bar2", rect: [x - 28, y - 5, 56, 5], r: 1 }); small(label, x + 34, y + 2); return y - 5; };
  const pill = (x, y, label) => box(x, y, Math.ceil(wide(label)) + 36, 34, label, { r: 17 });
  /** How much of something is used: a track w wide with its foot at y, filled by value's share of total (a value past
   *  the total fills it, below 0 leaves it empty), and its words over it on the left. id goes on the fill, so a patch
   *  moves it. Gives its top. */
  const meter = (x, y, w, value, total, { label = "", id } = {}) => {
    const share = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
    front.push({ class: "track", rect: [x, y - 6, w, 6], r: 3 });   // in front, as a meter is drawn on a box
    front.push({ class: "fill", rect: [x, y - 6, Math.round(w * share * 10) / 10, 6], r: 3, data: { value, total }, ...(id != null ? { id } : {}) });
    small(label, x, y - 11, "start", "", w);
    return label ? y - 24 : y - 6;
  };
  /** A line between two boxes ({ x, y, w, h }, as a rect is written) with words on it. rail: an x the line runs up or
   *  down along (between boxes that have others between them), its words turned along it; without one, straight
   *  across from one box to the other where they face each other, else round one corner. end: an arrowhead at b.
   * dashed: a dashed line, for a way taken only sometimes (widgets/flow-diagram.js). Gives the points it
   *  went through. */
  const connector = (a, b, { label = "", rail = null, end = true, id, data, dashed = false } = {}) => {
    const mx = (o) => o.x + o.w / 2, my = (o) => o.y + o.h / 2;
    let pts;
    if (rail !== null) {
      const sa = rail < a.x ? a.x : a.x + a.w, sb = rail < b.x ? b.x : b.x + b.w;
      pts = [[sa, my(a)], [rail, my(a)], [rail, my(b)], [sb, my(b)]];
    } else {
      const lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w), top = Math.max(a.y, b.y), foot = Math.min(a.y + a.h, b.y + b.h);
      if (hi - lo > 8) { const x = (lo + hi) / 2, down = b.y > a.y; pts = [[x, down ? a.y + a.h : a.y], [x, down ? b.y : b.y + b.h]]; }
      else if (foot - top > 8) { const y = (top + foot) / 2, right = b.x > a.x; pts = [[right ? a.x + a.w : a.x, y], [right ? b.x : b.x + b.w, y]]; }
      else { const down = b.y > a.y; pts = [[mx(a), down ? a.y + a.h : a.y], [mx(a), my(b)], [mx(b) > mx(a) ? b.x : b.x + b.w, my(b)]]; }
    }
    const at = back.length;
    if (end) arrow(...pts); else line(...pts);
    back[at] = { ...back[at], class: dashed ? "ln connector dashed" : "ln connector", ...(id != null ? { id } : {}), ...(data ? { data } : {}) };
    if (label) {
      if (rail !== null) {
        const y = (my(a) + my(b)) / 2, left = rail < a.x;
        front.push({ class: "note label", text: label, x: 0, y: 0, anchor: "middle", face: "sans", size: 13, at: [left ? rail - 5 : rail + 14, y], turn: -90 });
      } else {
        // beside the longest leg: to its right when it is upright, over it when it lies across
        let [p, q] = [pts[0], pts[1]];
        for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) > Math.hypot(q[0] - p[0], q[1] - p[1])) [p, q] = [pts[i], pts[i + 1]];
        if (Math.abs(q[0] - p[0]) < 1) small(label, p[0] + 7, (p[1] + q[1]) / 2 + 4.5, "start");
        else small(label, (p[0] + q[0]) / 2, p[1] - 6, "middle");
        front[front.length - 1].class = "note label";
      }
    }
    return pts;
  };
  /** A node: a plain round point, its middle at (x, y), for a sketch's neurons, a graph's nodes, a data
   *  point. filled: solid, where an open one is a node not yet reached or not lit. label: a note under it. id and data
   *  go on it. Gives its top. */
  const node = (x, y, r = 7, { filled = false, label = "", id, data } = {}) => {
    front.push({ class: filled ? "node filled" : "node", circle: [x, y, r], ...(id != null ? { id } : {}), ...(data ? { data } : {}) });
    if (label) small(label, x, y + r + 14, "middle");
    return y - r;
  };
  /** Cells: a grid cols by rows, its top left at (x, y), each cell size across with gap between: an image's
   *  pixels, a spectrogram, a picture going from noise to clean. levels: a value 0 to 1 for each cell, row by row from
   *  the top, shaded in five steps of the words' colour (s0 is an empty cell, its edge only; s4 is solid), so a level
   *  is told by how dark it is, never by a colour; a missing level is 0. window: [col, row, cols, rows], cells ringed
   *  with a heavier edge (a filter's window over an image). id goes on the group. Gives its foot. */
  const cells = (x, y, cols, rows, size, levels = [], { gap = 2, window: win = null, id } = {}) => {
    const items = [], step = size + gap;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = Math.min(1, Math.max(0, Number(levels[r * cols + c]) || 0));
      items.push({ class: `cell s${Math.round(v * 4)}`, rect: [x + c * step, y + r * step, size, size], data: { col: c, row: r } });
    }
    if (win) { const [c, r, w, h] = win; items.push({ class: "window", rect: [x + c * step - gap, y + r * step - gap, w * step + gap, h * step + gap], r: 2 }); }
    front.push({ g: items, class: "cells", ...(id != null ? { id } : {}) });
    return y + rows * step - gap;
  };
  /** A curve: from a to b, bowed to one side by bend times the distance between them (to the left going
   *  from a to b; a negative bend bows it right), for an attention fan, a step that feeds back, a jump. end: an
   *  arrowhead at b. dashed: a way taken only sometimes. Gives the point at its middle. */
  const curve = (a, b, { bend = 0.3, end = false, dashed = false, id } = {}) => {
    const [ax, ay] = a, [bx, by] = b, dx = bx - ax, dy = by - ay;
    const cx = (ax + bx) / 2 + dy * bend, cy = (ay + by) / 2 - dx * bend;
    const r = (n) => Math.round(n * 10) / 10;
    // with an arrowhead, the line stops short of b by the head's length, along the way it comes in
    const tx = bx - cx, ty = by - cy, len = Math.hypot(tx, ty) || 1, ex = end ? bx - (tx / len) * 5 : bx, ey = end ? by - (ty / len) * 5 : by;
    back.push({ class: dashed ? "ln curve dashed" : "ln curve", path: `M${r(ax)} ${r(ay)}Q${r(cx)} ${r(cy)} ${r(ex)} ${r(ey)}`, ...(id != null ? { id } : {}) });
    if (end) back.push({ class: "arrow", path: arrowhead({ x: ex, y: ey }, tx / len, ty / len) });
    return [r((ax + 2 * cx + bx) / 4), r((ay + 2 * cy + by) / 4)];
  };
  /** What draw() puts in front made one link: a press on any of it goes to href. label names it for a reader. */
  const link = (href, draw, { label = "", id } = {}) => {
    const at = front.length;
    const out = draw();
    const items = front.splice(at);
    front.push({ a: items, href, class: "link", ...(id != null ? { id } : {}), ...(label ? { aria: { label } } : {}) });
    return out;
  };
  /** What draw() puts in front made one button: a group with the role, a tab stop (tabindex 0), its name
   *  for a reader, and its state when given (expanded, pressed: true or false). A page hears a press on it, by
   *  pointer or by Enter or space, with the vector layer's onPress. class: more classes beside "button". */
  const button = (draw, { label = "", id, data, expanded, pressed, class: cls = "" } = {}) => {
    const at = front.length;
    const out = draw();
    const aria = { role: "button", ...(label ? { label } : {}), ...(expanded !== undefined ? { expanded: String(!!expanded) } : {}), ...(pressed !== undefined ? { pressed: String(!!pressed) } : {}) };
    front.push({ g: front.splice(at), class: cls ? `button ${cls}` : "button", tab: 0, ...(id != null ? { id } : {}), ...(data ? { data } : {}), aria });
    return out;
  };
  return { back, front, weights, text, small, line, arrow, hatch, box, plate, circle, bar, pill, meter, mark, status, legend, connector, link, button, node, cells, curve };
}

/** A legend as a drawing of its own: the states' marks with their words in rows as wide as width allows.
 *  entries: as the pen's legend takes them. states: the page's own states, when it has them. label: its name for a
 *  reader. id: the start of each entry's id. */
export function legendOf(entries, { width = 390, states = null, label = "", id = "legend", class: cls = "fd md" } = {}) {
  const p = pen({ states }), foot = p.legend(8, 20, width - 16, entries, { id });
  return { w: width, h: foot + 10, class: cls, ...(label ? { label } : {}), items: [{ g: p.front, id }] };
}

/** The shapes' styles, under the diagram's class (md). The page's tokens colour them. */
export const CSS = `
.md .box { fill: var(--sheet, #fff); stroke: currentColor; stroke-width: 1.5; }
.md .open { fill: none; stroke: currentColor; stroke-width: 1.5; }
.md .plate { fill: var(--ground, #fff); stroke: currentColor; stroke-width: 1.2; }
.md .box.trained { fill: var(--brand, #112658); }
.md .hatch { fill: none; stroke: currentColor; stroke-width: 1; opacity: 0.35; }
.md .glyph { fill: none; stroke: currentColor; stroke-width: 1.3; }
.md .glyph.trained { stroke: var(--sheet, #fff); }
.md .bar2 { fill: currentColor; }
.md text { fill: currentColor; font-family: "IBM Plex Sans", var(--sans, system-ui, sans-serif); font-size: 13px; }
.md text.name { font-size: 16px; font-weight: 600; }
.md text.frozen { paint-order: stroke; stroke: var(--sheet, #fff); stroke-width: 5px; stroke-linejoin: round; }
.md text.trained { fill: var(--sheet, #fff); }
.md .dashed { stroke-dasharray: 5 4; }
.md .track { fill: none; stroke: currentColor; stroke-width: 1; }
.md .fill { fill: currentColor; }
.md .status { fill: none; stroke: currentColor; stroke-width: 1.5; }
.md .status.busy { fill: currentColor; }
.md .status.failed { stroke-width: 2; }
.md .status.hand { stroke-width: 1.2; }
.md text.label { paint-order: stroke; stroke: var(--ground, #fff); stroke-width: 5px; stroke-linejoin: round; }
.md .status.mark { stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
.md .mark.filled { fill: currentColor; }
.md .node { fill: var(--sheet, #fff); stroke: currentColor; stroke-width: 1.5; }
.md .node.filled { fill: currentColor; }
.md .cell { fill: currentColor; stroke: none; }
.md .cell.s0 { fill: none; stroke: currentColor; stroke-width: 0.75; stroke-opacity: 0.45; }
.md .cell.s1 { fill-opacity: 0.18; }
.md .cell.s2 { fill-opacity: 0.4; }
.md .cell.s3 { fill-opacity: 0.68; }
.md .window { fill: none; stroke: currentColor; stroke-width: 2.5; }
.md a.link { cursor: pointer; }
.md .button { cursor: pointer; }
.md .button:focus-visible { outline: 3px solid var(--c3, currentColor); outline-offset: 2px; }
.md .button:focus-visible .box { stroke-width: 3; }
.md a.link:focus-visible .box { stroke-width: 3; }
`;
