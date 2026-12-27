// Types for widgets/flow-diagram.js (plain JavaScript): boxes and arrows written as text, each box in the column and
// row the text gives it, drawn with the diagrams' shapes. docs/flow-diagrams.md has the notation.
import type { Scene } from "./vector/scene.js";

export interface FlowBox { id: string; col: number; row: number; name: string; sub: string; dashed: boolean }
export interface FlowArrow { from: string; to: string; label: string; dashed: boolean }
export interface Flow { name: string; boxes: FlowBox[]; arrows: FlowArrow[]; keys: string[] }
/** the grid: a column's step and a box's width, a row's step and a box's height, the margin, a key line's step */
export interface Grid { col: number; w: number; row: number; h: number; pad: number; key: number }
export const GRID: Grid;
export function parse(text: string): { flow: Flow; problems: string[] };
export function sceneOf(flow: Flow, opts?: { grid?: Partial<Grid> }): Scene;
export const CSS: string;
export function read(text: string, opts?: { grid?: Partial<Grid> }): { ok: boolean; flow: Flow; problems: string[]; svg: string };
