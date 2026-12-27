// Where the words of a chart's marks go (marks close together wrote their words over each other and the last ran past
// the chart's edge; the kiosk's 1990, 1991 and 1992 lines, Katrina's two landfalls three hours apart). Each label
// stands beside its own line, to the right where there is room and to the left where the right would run past the
// edge, on the first row down from the top where it meets no other label. One that fits on no row is left out: its
// line stays, and the chart says it in the line under itself and in its spoken label. Plain functions with no DOM but
// `textWidth`, so a test can hold them; components/Plot, components/Bars and components/Charts (BinBars) draw with
// them.
//
// A label that met no other label could still stand by the wrong line. With two marks close together the second's
// words began to the right of both lines, and a label turned to the left ran back across an earlier mark's line
// (Katrina's Louisiana and Mississippi read as Florida's; five of the kiosk's six were crossed). So a label is now
// written only where no other mark's line stands in it, or between it and its own line: it is beside its own line and
// no other. One that has no such place is left out and said under the chart with its time, as before.
//
// Two more things.
// - A mark left out was listed under the chart with its time, and nothing on the chart said which line it was: on
//   Katrina at a phone's width the lines of Louisiana and Mississippi are 4px apart. A line with no words now carries
//   a letter (`placeTags`: A, B, C in the order across, centred on its own line, on the first row where it meets no
//   words and no other letter), and the list under the chart names each by its letter.
// - A label met no other label and no other mark's line, and could still lie on the curve it annotates ("Landfall,
//   Louisiana" on the wind curve at 1280px). `placeLabels` takes `blocked`: the chart says where its own drawing is,
//   and a label is not written there.
import { useEffect, useState, type RefObject } from "react";

export interface LabelSpot {
  /** 0 is the top row */
  row: number;
  /** which side of its line the label stands on */
  side: "right" | "left";
  /** the label's left edge */
  x: number;
}

/** `marks`: each line's place across (`x`) and its label's width (`w`), in the same units as the chart's edges `lo`
 *  and `hi`. Returns a spot for each mark in the order given, or null for a label with no room. A spot is beside the
 *  mark's own line, inside the chart, clear of every other label on its row, and with no other mark's line in it or
 *  between it and its own line (`clear`: how near another line may come to it). */
export function placeLabels(marks: { x: number; w: number }[], lo: number, hi: number, rows = 3, gap = 4, clear = 2, blocked?: (row: number, from: number, to: number) => boolean): (LabelSpot | null)[] {
  const out: (LabelSpot | null)[] = marks.map(() => null);
  const lines = marks.map((m) => m.x).filter((x) => Number.isFinite(x) && x >= lo && x <= hi);
  const taken: [number, number][][] = Array.from({ length: Math.max(1, rows) }, () => []);
  const order = marks.map((_, i) => i).sort((a, b) => marks[a]!.x - marks[b]!.x || a - b);
  for (const i of order) {
    const { x, w } = marks[i]!;
    if (!Number.isFinite(x) || !(w > 0) || x < lo || x > hi) continue;
    // the sides where the label and the gap to its own line hold no other mark's line (marks at one place share a line)
    const sides = ([["right", x + gap], ["left", x - gap - w]] as ["right" | "left", number][])
      .filter(([, at]) => !lines.some((l) => Math.abs(l - x) >= 0.5 && l >= Math.min(x, at) - clear && l <= Math.max(x, at + w) + clear));
    place: for (let row = 0; row < taken.length; row++) for (const [side, at] of sides) {
      if (at < lo || at + w > hi) continue;
      if (taken[row]!.some(([a, b]) => at < b + gap && at + w > a - gap)) continue;
      if (blocked?.(row, at, at + w)) continue;   // the chart's own drawing is there (a curve)
      taken[row]!.push([at, at + w]);
      out[i] = { row, side, x: at };
      break place;
    }
  }
  return out;
}

export interface TagSpot { name: string; row: number; /** the left edge of the letter's box */ x: number; /** the box's width */ w: number }
/** A, B ... Z, AA, AB ... */
export const tagName = (k: number): string => (k < 26 ? "" : tagName(Math.floor(k / 26) - 1)) + String.fromCharCode(65 + (k % 26));
/** A letter for each mark whose words are not written (`spots[i]` is null): `xs` each line's place across, `widths`
 *  each written label's width, `w` a letter's width. A letter is centred on its own line (moved in at the chart's
 *  edges), on the first of `rows` rows where it meets no written label and no other letter. Returns a letter and its
 *  place for each mark, in the order given; null for a mark that is written, is outside the chart, or has no row left
 *  (then nothing names it, and the list under the chart gives its time alone). The letters run in the order across. */
export function placeTags(xs: number[], spots: (LabelSpot | null)[], widths: number[], w: number, lo: number, hi: number, rows: number, gap = 2): (TagSpot | null)[] {
  const out: (TagSpot | null)[] = xs.map(() => null);
  const taken: [number, number][][] = Array.from({ length: Math.max(1, rows) }, () => []);
  spots.forEach((sp, i) => { if (sp && taken[sp.row]) taken[sp.row]!.push([sp.x, sp.x + widths[i]!]); });
  let k = 0;
  for (const i of xs.map((_, j) => j).sort((a, b) => xs[a]! - xs[b]! || a - b)) {
    const x = xs[i]!;
    if (spots[i] || !Number.isFinite(x) || x < lo || x > hi) continue;
    const at = Math.min(Math.max(x - w / 2, lo), Math.max(lo, hi - w));
    const row = taken.findIndex((r) => !r.some(([a, b]) => at < b + gap && at + w > a - gap));
    if (row < 0) continue;
    taken[row]!.push([at, at + w]);
    out[i] = { name: tagName(k++), row, x: at, w };
  }
  return out;
}

let pen: CanvasRenderingContext2D | null | undefined;
/** a line of text's width in px in a CSS font ("600 12px IBM Plex Sans, sans-serif"): the browser's own measure, and
 *  a careful guess where there is no canvas (a test, a server) */
export function textWidth(text: string, font: string): number {
  if (pen === undefined) { try { pen = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d"); } catch { pen = null; } }
  if (pen) { pen.font = font; const w = pen.measureText(text).width; if (w > 0 || !text) return w; }
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 14);
  let w = 0;
  for (const ch of text) w += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(ch) ? size : /[A-Z0-9mwMW]/.test(ch) ? size * 0.66 : /[ijl.,:;'|! ]/.test(ch) ? size * 0.32 : size * 0.56;
  return w;
}

/** A chart's box and the face its words are set in, for placing its marks' words: the element's width and height as
 *  they change, the family of --sans (or the element's own), and `n`, which moves when the page's fonts have loaded
 *  (so the words are measured again in the face they are drawn in). 0 wide until the element is on the page. */
export function useChartBox(ref: RefObject<HTMLElement | null>): { w: number; h: number; fam: string; n: number } {
  const [box, setBox] = useState({ w: 0, h: 0, fam: "sans-serif", n: 0 });
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => setBox((b) => ({ ...b, w: el.clientWidth, h: el.clientHeight, fam: getComputedStyle(el).getPropertyValue("--sans").trim() || getComputedStyle(el).fontFamily || "sans-serif" }));
    const ro = new ResizeObserver(read); ro.observe(el); read();
    let alive = true;
    void document.fonts?.ready.then(() => { if (alive) setBox((b) => ({ ...b, n: b.n + 1 })); }).catch(() => undefined);
    return () => { alive = false; ro.disconnect(); };
  }, [ref]);
  return box;
}

/** Where a mark's line stands across a chart of `n` bins, 0 to 1: the MIDDLE of its bin, `at` counted from 0. The line
 *  is drawn there and its words are placed from there (v0.3.265: one place for both, held by a test; placed from the
 *  bin's edge, a label was judged to fit where it ran past the chart by half a bin, and nothing failed). */
export const binMid = (at: number, n: number): number => (at + 0.5) / Math.max(1, n);

/** The words of marks on a chart whose marks are .bin-mark lines (StackBars, BinBars): each 14px with 3px of padding
 *  a side, in rows 18px apart from the top. `xs`: each mark's place across, 0 to 1. Nothing is placed until the box
 *  has a width. */
export function binMarkSpots(box: { w: number; h: number; fam: string }, xs: number[], labels: string[]): (LabelSpot | null)[] {
  if (!(box.w > 0)) return labels.map(() => null);
  return placeLabels(labels.map((l, i) => ({ x: xs[i]! * box.w, w: Math.ceil(textWidth(l, `14px ${box.fam}`)) + 7 })), 0, box.w, Math.max(1, Math.min(4, Math.floor((box.h - 2) / 18))), 4);
}
/** The letters of those marks' lines that have no words: each in a box as the words are, on any of the
 *  chart's rows. */
export function binMarkTags(box: { w: number; h: number; fam: string }, xs: number[], labels: string[], spots: (LabelSpot | null)[]): (TagSpot | null)[] {
  if (!(box.w > 0)) return labels.map(() => null);
  return placeTags(xs.map((x) => x * box.w), spots, labels.map((l) => Math.ceil(textWidth(l, `14px ${box.fam}`)) + 7), Math.ceil(textWidth("M", `600 14px ${box.fam}`)) + 7, 0, box.w, Math.max(1, Math.floor((box.h - 2) / 18)));
}
/** One entry of the line under a chart ("Also marked: ..."): the mark's letter where its line carries one, its time
 *  (or its value across), its words. */
export const alsoMarked = (tag: TagSpot | null | undefined, when: string, label: string): string => `${tag ? `${tag.name}: ` : ""}${when} ${label}`.trim();
