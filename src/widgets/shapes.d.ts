// Types for widgets/shapes.js (plain JavaScript): the diagrams' shapes, as items of a scene on the vector layer.
import type { Box, Face, Item, Pt, Run, Scene } from "./vector/scene.js";

/** words: plain, or runs (a subscript, a class of its own) */
export type RunText = Run | Run[];

export type Status = "busy" | "idle" | "waiting" | "failed";
/** the shapes a state's mark may be */
export type MarkShape = "circle" | "clock" | "cross" | "square" | "diamond" | "triangle" | "tick" | "bar";
/** One of a page's own states: its mark's shape; its colour (a CSS colour, the fallback of its token
 *  --st-<name>); filled with its colour (true) or with a colour of its own (the fallback of --st-<name>-fill). */
export interface State { shape: MarkShape; colour?: string; fill?: boolean | string }
export type States = Record<string, State>;
/** a legend's entry: a state and its word, or a state alone */
export type LegendEntry = string | [string, string?];
export type Weights = "" | "frozen" | "trained";
/** a box as a rect is written: its top left, its width and height */
export type Rect = Box;
export type Point = Pt;

/** a glyph, 12 by 12, for a box's corner, by its name */
export const GLYPHS: { embed: string; block: string; attn: string; ffn: string; head: string; machine: string; gpu: string; session: string };
export const STATUS: Status[];
/** each shape as a path about 11 across round (cx, cy) */
export const MARKS: Record<MarkShape, (cx: number, cy: number) => string>;
/** the rules that colour a page's own states, to put after CSS; scope is the drawing's class (.md). Throws on two
 *  states that look alike and on a shape there is not. */
export function stateCSS(states: States, scope?: string): string;
/** a legend as a drawing of its own: the states' marks with their words, in rows as wide as width allows */
export function legendOf(entries: LegendEntry[], opts?: { width?: number; states?: States | null; label?: string; id?: string; class?: string }): Scene;
/** text's width in pixels, in Plex: sans-600 at 16 unless said */
export function wide(text: RunText, size?: number, face?: Face): number;

export interface BoxOptions {
  fill?: Weights;
  r?: number;
  /** a second line under the name */
  sub?: string;
  /** a GLYPHS name, or a path of its own */
  glyph?: string;
  data?: Record<string, string | number>;
  id?: string;
  /** a mark and a word at the box's foot, the name moved up out of its way: one of the four, or one of the pen's own */
  status?: Status | string;
  dashed?: boolean;
}
export interface Pen {
  /** drawn first: lines, plates */
  back: Item[];
  /** drawn over them: boxes, words, marks */
  front: Item[];
  weights: Weights;
  /** a name (sans-600, 16); with a width, cut to fit it, with … */
  text(t: RunText, x: number, y: number, anchor?: "start" | "middle" | "end", on?: string, width?: number): void;
  /** a note (sans, 13); with a width, cut to fit it */
  small(t: RunText, x: number, y: number, anchor?: "start" | "middle" | "end", on?: string, width?: number): void;
  line(...pts: Point[]): void;
  arrow(...pts: Point[]): void;
  hatch(x: number, y: number, w: number, h: number): void;
  /** a box centred on x with its foot at y; its top comes back. Its name is cut to fit it. */
  box(x: number, y: number, w: number, h: number, label: RunText, opts?: BoxOptions): number;
  plate(x: number, y: number, w: number, h: number, times?: number, r?: number, opts?: { dashed?: boolean; id?: string; data?: Record<string, string | number> }): void;
  circle(x: number, y: number, sign: string, r?: number): number;
  bar(x: number, y: number, label: string): number;
  pill(x: number, y: number, label: string): number;
  /** used of total: a track w wide, its foot at y, filled by the share; its top comes back */
  meter(x: number, y: number, w: number, value: number, total: number, opts?: { label?: string; id?: string }): number;
  /** a state's mark alone, its middle at (cx, cy): one of the pen's own states, or one of the four of doing */
  mark(cx: number, cy: number, state: Status | string): void;
  /** a mark and a word on the baseline y; the x where it ends comes back. Throws on a state there is not. */
  status(x: number, y: number, state: Status | string, word?: string): number;
  /** each state's mark with its word from (x, y), wrapping at x + width; the last baseline comes back */
  legend(x: number, y: number, width: number, entries: LegendEntry[], opts?: { gap?: number; line?: number; id?: string }): number;
  /** what draw() puts in front made one button: role, tab stop, name, and its state when given; draw's answer comes back */
  button<T>(draw: () => T, opts?: { label?: string; id?: string; data?: Record<string, string | number>; expanded?: boolean; pressed?: boolean; class?: string }): T;
  /** a line between two boxes with words on it: straight where they face each other, else bent once, or along a rail
   *  (an x) at the side; its points come back */
  connector(a: Rect, b: Rect, opts?: { label?: string; rail?: number | null; end?: boolean; id?: string; data?: Record<string, string | number>; dashed?: boolean }): Point[];
  /** a plain round point, its middle at (x, y): open, or filled; a note under it; its top comes back */
  node(x: number, y: number, r?: number, opts?: { filled?: boolean; label?: string; id?: string; data?: Record<string, string | number> }): number;
  /** a grid cols by rows from its top left, each cell shaded by its level (0 to 1, row by row) in five steps of the
   * words' colour; window rings [col, row, cols, rows] with a heavier edge; its foot comes back */
  cells(x: number, y: number, cols: number, rows: number, size: number, levels?: number[], opts?: { gap?: number; window?: [number, number, number, number] | null; id?: string }): number;
  /** a line from a to b bowed by bend times their distance (left of the way from a to b; negative, right), an
   * arrowhead at b with end; the point at its middle comes back */
  curve(a: Point, b: Point, opts?: { bend?: number; end?: boolean; dashed?: boolean; id?: string }): Point;
  /** what draw() puts in front made one link to href; draw's answer comes back */
  link<T>(href: string, draw: () => T, opts?: { label?: string; id?: string }): T;
  /** the model diagram's: how an adapter is filled */
  adapter?: Weights;
}
export function pen(opts?: { weights?: Weights; states?: States | null }): Pen;
/** the shapes' styles, coloured by the page's tokens */
export const CSS: string;
