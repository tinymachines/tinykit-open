// A plan: a workflow drawn as one clean diagram, from plain data. Steps run top to bottom (a phone reads it as well
// as a screen), a step can be a gate (a check that passes or sends the work back to an earlier step, drawn as a
// return rail on the right), steps can run in parallel (side by side when there is room, stacked when not), and a
// lane says where a step happens (you, the kit, the host), as a coloured tag. The kit's fonts, tokens and type size,
// so it reads like the page it sits on; no library, no fixed layout engine, no arrows pointing at nothing.
//
// A step may carry where the work stands (`state`: done, here, next, waiting; for a path drawn with a book or a job
// on it): done is ticked and quiet, here is drawn heavy, next is outlined, waiting is dashed and quiet. Each is said
// in a word on the card too, never by colour alone; `Plan.states` puts the app's own words in place of the kit's.
//
// One renderer, two outputs: renderPlan(plan, { theme: "page" }) gives an SVG that takes the page's tokens (the
// reader's theme reaches it), for components/Plan.tsx; { theme: "paper" | "night" } gives a standalone SVG with the
// kit's built-in colours, for a README or a document (`kit plan <file> --out plan.svg`). No browser globals here, so
// the same code runs under bun.
//
// Mermaid's trouble is that it draws for nobody: a fixed font, hairline arrows, boxes sized to the text. This sizes
// text to the kit's measures and wraps it, and leaves the drawing to the few shapes a plan needs.

export interface Step {
  /** named only when a gate sends the work back here: "pages" */
  id?: string;
  title: string;
  /** one or two sentences; wrapped */
  detail?: string;
  /** a key into Plan.lanes: where this happens */
  lane?: string;
  /** a command or two, one per line, in mono */
  code?: string;
  /** a check: what passing means, what failing means, and the step (by id) the work goes back to on a failure */
  gate?: { pass?: string; fail: string; back?: string };
  /** where the work stands at this step; drawn by shape and said in a word (Plan.states) */
  state?: StepState;
}
export type StepState = "done" | "here" | "next" | "waiting";
/** Steps that run at once; `title` names the group ("three host steps") */
export interface Parallel { title?: string; parallel: Step[] }
export interface Plan {
  title: string;
  subtitle?: string;
  /** lane key to its label: { you: "You", kit: "The kit", host: "The host" }; colours follow this order */
  lanes?: Record<string, string>;
  /** the word each state is said in on its card; the kit's: Done, Now, Next, Waiting */
  states?: Partial<Record<StepState, string>>;
  steps: (Step | Parallel)[];
}
const STATE_WORDS: Record<StepState, string> = { done: "Done", here: "Now", next: "Next", waiting: "Waiting" };
export interface PlanOptions {
  /** the drawing's width in CSS pixels; the height follows. Default 640, least 320 */
  width?: number;
  /** "page": the page's tokens (an inline SVG on a kit page); "paper" or "night": the kit's built-in colours, fixed */
  theme?: "page" | "paper" | "night";
}

// ---------------------------------------------------------------- colours and type (the kit's: styles/kiosk.css)
type Tok = "ground" | "sheet" | "ink" | "ink2" | "mute" | "line" | "tint" | "c1" | "c2" | "c3" | "c0" | "alert";
// kept equal to lib/theme.ts BUILT_IN paper and night (ground sheet ink ink2 mute line tint) and the chart series
const PALETTE: Record<"paper" | "night", Record<Tok, string>> = {
  paper: { ground: "#e2e7eb", sheet: "#f7f9fa", ink: "#16202b", ink2: "#2a3542", mute: "#5b6774", line: "#c6cdd3", tint: "#e3e8f2", c1: "#2f55a4", c2: "#b8741a", c3: "#138a72", c0: "#7f8b96", alert: "#b3261e" },
  night: { ground: "#0f1620", sheet: "#18222e", ink: "#e8edf2", ink2: "#cdd6df", mute: "#9aa8b5", line: "#34414f", tint: "#22324a", c1: "#6a92e8", c2: "#c7852c", c3: "#2ba687", c0: "#8a96a2", alert: "#ff8a7a" },
};
const VARS: Record<Tok, string> = { ground: "--ground", sheet: "--sheet", ink: "--ink", ink2: "--ink2", mute: "--mute", line: "--line", tint: "--tint", c1: "--c1", c2: "--c2", c3: "--c3", c0: "--c0", alert: "--alert" };
type Face = "disp" | "sans" | "serif" | "mono";
const FONTS: Record<Face, string> = {
  // single quotes: these go inside a double-quoted style attribute
  disp: "'Avenir Next Condensed','Gill Sans','Gill Sans MT','Arial Narrow','Segoe UI',system-ui,sans-serif",
  sans: "'Avenir Next','Gill Sans','Gill Sans MT',Calibri,'Segoe UI',system-ui,sans-serif",
  serif: "Charter,'Iowan Old Style','Bitstream Charter','Sitka Text',Cambria,Georgia,serif",
  mono: "ui-monospace,'SF Mono',Menlo,Consolas,monospace",
};
/** how wide a character runs, as a share of the size, per face: enough to wrap well with room to spare */
const EM: Record<Face, number> = { disp: 0.5, sans: 0.56, serif: 0.52, mono: 0.62 };
const LANE_COLOURS: Tok[] = ["c1", "c2", "c3", "c0"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** words into lines no wider than `max` (CSS px) at `size` in `face`; a word longer than a line stands alone */
export function wrap(text: string, max: number, size: number, face: Face): string[] {
  const w = (s: string) => s.length * size * EM[face];
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (w(next) <= max || !line) line = next;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
  }
  return lines;
}

// ---------------------------------------------------------------- layout
const M = 16, PAD = 14, BADGE = 26, GAP = 28, COL_GAP = 14, RAIL = 16;
const TITLE = 18, DETAIL = 15, CODE = 13, LABEL = 12;
const LH = { title: 23, detail: 21, code: 18, label: 16 };

interface Laid { step: Step; num: string; x: number; y: number; w: number; h: number; title: string[]; detail: string[]; code: string[]; gateLines: string[] }

function measure(step: Step, num: string, x: number, y: number, w: number, laneLabel: string | undefined, backNum?: string, stateLabel?: string): Laid {
  const textX = PAD + BADGE + 10;
  const tags = [laneLabel, stateLabel].filter(Boolean) as string[];
  const textW = w - textX - PAD - tags.reduce((n, t) => n + t.length * 11 * EM.sans + 16, 0);   // the lane and state tags sit on the title line
  const title = wrap(step.title, textW, TITLE, "disp");
  const detail = step.detail ? wrap(step.detail, w - textX - PAD, DETAIL, "serif") : [];
  const code = step.code ? wrap(step.code, w - textX - PAD - 20, CODE, "mono") : [];
  const gateLines: string[] = [];
  if (step.gate) {
    if (step.gate.pass) gateLines.push(`Passes: ${step.gate.pass}`);
    gateLines.push(`Fails: ${step.gate.fail}${backNum ? `, back to ${backNum}` : ""}`);
  }
  let h = PAD + title.length * LH.title;
  if (detail.length) h += 4 + detail.length * LH.detail;
  if (code.length) h += 10 + code.length * LH.code + 10;
  if (gateLines.length) h += 6 + gateLines.length * LH.label;
  h += PAD;
  return { step, num, x, y, w, h, title, detail, code, gateLines };
}

/** The drawing: an SVG string. */
export function renderPlan(plan: Plan, opts: PlanOptions = {}): string {
  const W = Math.max(320, Math.round(opts.width ?? 640));
  const theme = opts.theme ?? "page";
  const c = (t: Tok) => (theme === "page" ? `var(${VARS[t]})` : PALETTE[theme][t]);
  const font = (weight: number, size: number, face: Face) => `font:${weight} ${size}px ${theme === "page" ? `var(--${face})` : FONTS[face]}`;
  const laneKeys = Object.keys(plan.lanes ?? {});
  const laneColour = (lane?: string) => c(LANE_COLOURS[Math.max(0, laneKeys.indexOf(lane ?? "")) % LANE_COLOURS.length]);
  const stateWord = (st?: StepState) => (st ? (plan.states?.[st] ?? STATE_WORDS[st]) : undefined);
  const stateColour: Record<StepState, Tok> = { done: "c3", here: "ink", next: "c1", waiting: "mute" };

  // numbers and ids first, so a gate can name the step it goes back to
  const all: { step: Step; num: string }[] = [];
  plan.steps.forEach((item, i) => {
    if ("parallel" in item) item.parallel.forEach((s, j) => all.push({ step: s, num: `${i + 1}${String.fromCharCode(97 + j)}` }));
    else all.push({ step: item, num: String(i + 1) });
  });
  const numOf = (id?: string) => all.find((a) => a.step.id === id)?.num;
  const rails = all.filter((a) => a.step.gate?.back && numOf(a.step.gate.back)).map((a) => a.step);
  const railSpace = rails.length ? 10 + rails.length * RAIL : 0;
  const x0 = M, contentW = W - 2 * M - railSpace;

  // the title block
  let y = M;
  const out: string[] = [];
  const titleLines = wrap(plan.title, W - 2 * M, 22, "disp");
  for (const l of titleLines) { out.push(`<text x="${x0}" y="${y + 20}" style="${font(600, 22, "disp")};fill:${c("ink")}">${esc(l)}</text>`); y += 27; }
  if (plan.subtitle) for (const l of wrap(plan.subtitle, W - 2 * M, DETAIL, "serif")) { out.push(`<text x="${x0}" y="${y + 15}" style="${font(400, DETAIL, "serif")};fill:${c("mute")}">${esc(l)}</text>`); y += LH.detail; }
  if (laneKeys.length) {
    y += 8;
    let lx = x0;
    for (const k of laneKeys) {
      out.push(`<circle cx="${lx + 5}" cy="${y + 8}" r="5" fill="${laneColour(k)}"/>`);
      out.push(`<text x="${lx + 16}" y="${y + 12}" style="${font(600, LABEL, "sans")};fill:${c("mute")};letter-spacing:.04em">${esc(plan.lanes![k].toUpperCase())}</text>`);
      lx += 16 + plan.lanes![k].length * LABEL * EM.sans * 1.1 + 22;
    }
    y += 22;
  }
  y += 10;

  // the steps
  const laid: Laid[] = [];
  const rows: { boxes: Laid[]; title?: string; y: number; h: number }[] = [];
  plan.steps.forEach((item, i) => {
    if (i > 0) y += GAP;
    if ("parallel" in item) {
      // side by side only when every card gets 240px; a card narrower than that wraps every other word
      const n = item.parallel.length, cols = (contentW - (n - 1) * COL_GAP) / n >= 240 ? n : 1, colW = (contentW - (cols - 1) * COL_GAP) / cols;
      const top = y + (item.title ? LH.label + 6 : 0) + 12;   // room for the split bar and a group title
      const boxes: Laid[] = [];
      let rowY = top, rowH = 0;
      item.parallel.forEach((s, j) => {
        const col = j % cols;
        if (j > 0 && col === 0) { rowY += rowH + COL_GAP; rowH = 0; }
        const num = `${i + 1}${String.fromCharCode(97 + j)}`;
        const b = measure(s, num, x0 + col * (colW + COL_GAP), rowY, colW, s.lane ? plan.lanes?.[s.lane] : undefined, s.gate?.back ? numOf(s.gate.back) : undefined, stateWord(s.state));
        boxes.push(b); rowH = Math.max(rowH, b.h);
      });
      // a row's cards stand the same height
      for (const b of boxes) { const peers = boxes.filter((o) => o.y === b.y); b.h = Math.max(...peers.map((o) => o.h)); }
      const bottom = Math.max(...boxes.map((b) => b.y + b.h));
      rows.push({ boxes, title: item.title, y, h: bottom + 12 - y });
      laid.push(...boxes);
      y = bottom + 12;   // the join bar sits here
    } else {
      const b = measure(item, String(i + 1), x0, y, contentW, item.lane ? plan.lanes?.[item.lane] : undefined, item.gate?.back ? numOf(item.gate.back) : undefined, stateWord(item.state));
      rows.push({ boxes: [b], y, h: b.h });
      laid.push(b); y += b.h;
    }
  });
  const H = y + M;

  // defs: the arrowhead, in the connector's colour
  out.unshift(`<defs><marker id="plan-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c("mute")}"/></marker></defs>`);
  const line = (d: string, colour = c("mute"), arrow = true, dash = false) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="1.6"${dash ? ` stroke-dasharray="4 4"` : ""}${arrow ? ` marker-end="url(#plan-arrow)"` : ""}/>`;

  // connectors: between rows; a parallel row gets a split bar above and a join bar below
  const mid = x0 + contentW / 2;
  rows.forEach((row, i) => {
    const parallel = row.boxes.length > 1 || plan.steps[i] !== row.boxes[0].step;
    if (parallel) {
      const left = Math.min(...row.boxes.map((b) => b.x + b.w / 2)), right = Math.max(...row.boxes.map((b) => b.x + b.w / 2));
      const barY = row.y + (row.title ? LH.label + 6 : 0) + 2, joinY = row.y + row.h - 2;
      if (row.title) out.push(`<text x="${x0}" y="${row.y + LABEL}" style="${font(600, LABEL, "sans")};fill:${c("mute")};letter-spacing:.04em">${esc(row.title.toUpperCase())}</text>`);
      out.push(line(`M${left} ${barY}H${right}`, c("mute"), false));
      out.push(line(`M${left} ${joinY}H${right}`, c("mute"), false));
      for (const b of row.boxes) {
        const cx = b.x + b.w / 2;
        // the first card in a column drops from the split bar; a card below another chains from it (drawn below)
        if (!row.boxes.some((o) => o.x === b.x && o.y < b.y)) out.push(line(`M${cx} ${barY}V${b.y}`));
        if (!row.boxes.some((o) => o.x === b.x && o.y > b.y)) out.push(line(`M${cx} ${b.y + b.h}V${joinY}`, c("mute"), false));
      }
      // stacked (one column): the cards chain down
      for (const b of row.boxes) { const below = row.boxes.find((o) => o.x === b.x && o.y > b.y && !row.boxes.some((p) => p.x === b.x && p.y > b.y && p.y < o.y)); if (below) out.push(line(`M${b.x + b.w / 2} ${b.y + b.h}V${below.y}`)); }
    }
    if (i < rows.length - 1) {
      const next = rows[i + 1];
      const from = parallel ? row.y + row.h - 2 : row.y + row.h;
      const to = next.boxes.length > 1 || plan.steps[i + 1] !== next.boxes[0].step ? next.y + (next.title ? LH.label + 6 : 0) + 2 : next.y;
      const gate = row.boxes.length === 1 ? row.boxes[0].step.gate : undefined;
      out.push(line(`M${mid} ${from}V${to}`));
      if (gate?.pass) out.push(`<text x="${mid + 8}" y="${from + (to - from) / 2 + 4}" style="${font(600, LABEL, "sans")};fill:${c("c3")}">${esc("pass")}</text>`);
    }
  });

  // the cards
  for (const b of laid) {
    const lane = b.step.lane && laneKeys.includes(b.step.lane) ? b.step.lane : undefined;
    const st = b.step.state;
    const quiet = st === "done" || st === "waiting";   // a step behind or ahead: its words drawn quieter
    // the card's edge says the state by shape: heavy where the work is, outlined for next, dashed while it waits
    const edge = st === "here" ? ` stroke="${c("ink")}" stroke-width="3"` : st === "next" ? ` stroke="${c("c1")}" stroke-width="2"` : st === "waiting" ? ` stroke="${c("line")}" stroke-dasharray="6 5"` : ` stroke="${c("line")}"`;
    out.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="12" fill="${c("sheet")}"${edge}/>`);
    if (lane) out.push(`<path d="M${b.x + 12} ${b.y}h-0a12 12 0 0 0-12 12v${b.h - 24}a12 12 0 0 0 12 12z" fill="${laneColour(lane)}"/>`);
    // the badge: a circle with the number, or a diamond for a gate; a tick in place of the number once done
    const bx = b.x + PAD + BADGE / 2, by = b.y + PAD + BADGE / 2;
    const badge = st === "done" ? c("c3") : st === "waiting" ? c("mute") : c("ink");
    if (b.step.gate) out.push(`<path d="M${bx} ${by - BADGE / 2}L${bx + BADGE / 2} ${by}L${bx} ${by + BADGE / 2}L${bx - BADGE / 2} ${by}z" fill="${badge}"/>`);
    else out.push(`<circle cx="${bx}" cy="${by}" r="${BADGE / 2}" fill="${badge}"/>`);
    if (st === "done") out.push(`<path d="M${bx - 6} ${by}l4 4.5l8-9" fill="none" stroke="${c("sheet")}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`);
    else out.push(`<text x="${bx}" y="${by + 4.5}" text-anchor="middle" style="${font(700, b.num.length > 2 ? 11 : 13, "sans")};fill:${c("sheet")}">${esc(b.num)}</text>`);
    // the tags on the title line, from the right: the state's word, then the lane
    let tagX = b.x + b.w - PAD;
    const word = stateWord(st);
    if (st && word) {
      out.push(`<text x="${tagX}" y="${b.y + PAD + 12}" text-anchor="end" style="${font(700, 11, "sans")};fill:${c(stateColour[st])};letter-spacing:.06em">${esc(word.toUpperCase())}</text>`);
      tagX -= word.length * 11 * EM.sans + 16;
    }
    if (lane) out.push(`<text x="${tagX}" y="${b.y + PAD + 12}" text-anchor="end" style="${font(600, 11, "sans")};fill:${laneColour(lane)};letter-spacing:.06em">${esc(plan.lanes![lane].toUpperCase())}</text>`);
    const tx = b.x + PAD + BADGE + 10;
    let ty = b.y + PAD + TITLE - 1;
    for (const l of b.title) { out.push(`<text x="${tx}" y="${ty}" style="${font(600, TITLE, "disp")};fill:${c(quiet ? "ink2" : "ink")}">${esc(l)}</text>`); ty += LH.title; }
    if (b.detail.length) { ty += 4; for (const l of b.detail) { out.push(`<text x="${tx}" y="${ty - 3}" style="${font(400, DETAIL, "serif")};fill:${c(quiet ? "mute" : "ink2")}">${esc(l)}</text>`); ty += LH.detail; } }
    if (b.code.length) {
      ty += 6;
      const ch = b.code.length * LH.code + 10;
      out.push(`<rect x="${tx}" y="${ty - 2}" width="${b.x + b.w - PAD - tx}" height="${ch}" rx="6" fill="${c("tint")}"/>`);
      let cy = ty + CODE + 2;
      for (const l of b.code) { out.push(`<text x="${tx + 10}" y="${cy}" style="${font(500, CODE, "mono")};fill:${c("ink")}" xml:space="preserve">${esc(l)}</text>`); cy += LH.code; }
      ty += ch + 8;
    }
    if (b.gateLines.length) {
      ty += 2;
      for (const l of b.gateLines) { out.push(`<text x="${tx}" y="${ty + LABEL - 2}" style="${font(600, LABEL, "sans")};fill:${l.startsWith("Fails") ? c("alert") : c("c3")}">${esc(l)}</text>`); ty += LH.label; }
    }
  }

  // return rails: a failed gate sends the work back up, on the right, one rail per gate
  rails.forEach((step, k) => {
    const from = laid.find((b) => b.step === step)!, to = laid.find((b) => b.step.id === step.gate!.back)!;
    const rx = W - M - k * RAIL - 4;
    const fy = from.y + from.h / 2, toY = to.y + to.h / 2 + 6 + k * 8;
    out.push(line(`M${from.x + from.w} ${fy}H${rx}V${toY}H${to.x + to.w + 2}`, c("alert"), true, true));
  });

  const done = all.filter((a) => a.step.state === "done").length, here = all.find((a) => a.step.state === "here");
  const label = `${plan.title}: ${all.length} steps${rails.length ? `, ${rails.length} ${rails.length === 1 ? "check" : "checks"}` : ""}`
    + (done ? `, ${done} ${(stateWord("done") ?? "done").toLowerCase()}` : "") + (here ? `; ${(stateWord("here") ?? "now").toLowerCase()}: ${here.num}, ${here.step.title}` : "");
  const ground = theme === "page" ? "" : `<rect width="${W}" height="${H}" fill="${c("ground")}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}" class="tc-plan"><title>${esc(label)}</title>${ground}${out.join("")}</svg>`;
}
