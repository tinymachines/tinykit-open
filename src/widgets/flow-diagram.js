// Flow diagrams: boxes and arrows written as text, drawn with the diagrams' shapes (widgets/shapes.js) on the vector
// layer, the third notation after the Feynman drawing and the model diagram.
//
// The text, one thing a line (docs/flow-diagrams.md):
//
//     Room listener: audio pipeline                 the first line that is not a box, an arrow or a key: the name
//     box mic 1 0 Mic or mic array                  a box: its id, its column, its row (from 0), its name
//     box noise 1 3 Steady-noise removal | Wiener   after " | ", a second, smaller line
//     box doa 0 0 Direction of arrival (dashed)     "(dashed)" at the end: a dashed edge (used only sometimes)
//     mic -> base                                   an arrow
//     mic --> doa                                   a dashed arrow
//     stt -> keep : confident words                 words on the arrow
//     key Dashed: only with two or more mics.       a line of words under the drawing
//     # a comment
//
// Where a box goes is written, a column and a row: the layout is the writer's, so a drawing reads the way it was meant.
// Plain JavaScript with no DOM; the page puts the SVG in.
import { CSS as LINES } from "./feynman.js";
import { CSS as SHAPES, pen } from "./shapes.js";
import { toSVG } from "./vector/scene.js";

/** the grid: a column's step and a box's width, a row's step and a box's height, the margin, a key line's step */
export const GRID = { col: 268, w: 228, row: 84, h: 54, pad: 16, key: 22 };

/** The text read: { flow, problems }. A problem names its line ("line 4: ...") or the box or arrow it is about; with
 *  any, there is no picture (read()). */
export function parse(text) {
  const flow = { name: "", boxes: [], arrows: [], keys: [] }, problems = [];
  String(text ?? "").split("\n").forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, "").replace(/^\s*#.*$/, "").trim();
    if (!line) return;
    let m = /^box\s+([\w-]+)\s+(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    if (m) {
      const dashed = /\s*\(dashed\)$/.test(m[4]);
      const [name, sub = ""] = m[4].replace(/\s*\(dashed\)$/, "").split(/\s+\|\s+/);
      flow.boxes.push({ id: m[1], col: Number(m[2]), row: Number(m[3]), name: name.trim(), sub: sub.trim(), dashed });
      return;
    }
    m = /^([\w-]+)\s+(-->|->)\s+([\w-]+)(?:\s*:\s*(.+))?$/.exec(line);
    if (m) { flow.arrows.push({ from: m[1], to: m[3], dashed: m[2] === "-->", label: (m[4] ?? "").trim() }); return; }
    m = /^key\s+(.+)$/.exec(line);
    if (m) { flow.keys.push(m[1]); return; }
    if (/^box\b/.test(line)) { problems.push(`line ${i + 1}: a box is "box", its id, its column, its row and its name: ${line}`); return; }
    if (!flow.name) { flow.name = line; return; }
    problems.push(`line ${i + 1}: not a box, an arrow or a key: ${line}`);
  });
  const ids = new Set(), at = new Map();
  for (const b of flow.boxes) {
    if (ids.has(b.id)) problems.push(`box ${b.id} is named twice`);
    ids.add(b.id);
    const cell = `${b.col} ${b.row}`;
    if (at.has(cell)) problems.push(`box ${b.id} is in the same place as box ${at.get(cell)} (column ${b.col}, row ${b.row})`);
    else at.set(cell, b.id);
  }
  for (const a of flow.arrows) for (const end of [a.from, a.to]) if (!ids.has(end)) problems.push(`an arrow names ${end}, which is not a box`);
  if (!flow.boxes.length) problems.push("there is no box: a box is written as box, its id, its column, its row and its name");
  return { flow, problems };
}

/** The flow as a scene on the vector layer: arrows behind, boxes over them, the keys under the drawing. A box carries
 *  data-node, an arrow data-from and data-to, so a page can find them. */
export function sceneOf(flow, { grid = GRID } = {}) {
  const g = { ...GRID, ...grid }, p = pen();
  const cols = Math.max(1, ...flow.boxes.map((b) => b.col + 1)), rows = Math.max(1, ...flow.boxes.map((b) => b.row + 1));
  const at = new Map(flow.boxes.map((b) => [b.id, { x: g.pad + b.col * g.col, y: g.pad + b.row * g.row, w: g.w, h: g.h }]));
  for (const a of flow.arrows) {
    const from = at.get(a.from), to = at.get(a.to);
    if (from && to) p.connector(from, to, { label: a.label, dashed: a.dashed, data: { from: a.from, to: a.to } });
  }
  for (const b of flow.boxes) {
    const r = at.get(b.id);
    p.box(r.x + r.w / 2, r.y + r.h, r.w, r.h, b.name, { sub: b.sub, dashed: b.dashed, data: { node: b.id } });
  }
  let h = g.pad + (rows - 1) * g.row + g.h + g.pad;
  for (const k of flow.keys) { h += g.key - 4; p.small(k, g.pad, h, "start"); }
  if (flow.keys.length) h += g.pad - 4;
  const w = g.pad * 2 + (cols - 1) * g.col + g.w;
  return { w, h, class: "fd md flow", label: `${flow.name ? `${flow.name}: ` : ""}${flow.boxes.map((b) => b.name).join(", ")}`, items: [{ g: [...p.back, ...p.front] }] };
}

/** The styles: the lines' and the diagrams' shapes. The page's tokens colour them. */
export const CSS = `${LINES}${SHAPES}`;

/** Text to everything: { ok, flow, problems, svg }. With a problem there is no picture. The SVG carries no styles: the
 *  page puts CSS in once, so the drawing takes the page's theme (toSVG's css would set each colour to its fallback). */
export function read(text, opts = {}) {
  const { flow, problems } = parse(text);
  return { ok: !problems.length, flow, problems, svg: problems.length ? "" : toSVG(sceneOf(flow, opts)) };
}
