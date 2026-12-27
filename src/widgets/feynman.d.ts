// Types for widgets/feynman.js (plain JavaScript): Feynman diagrams from text. docs/feynman.md is the spec.
import type { Scene } from "./vector/scene.js";

export interface Line {
  id: string;
  particle: string;
  /** the antiparticle (W-minus for the W) */
  anti: boolean;
  kind: "in" | "out" | "internal";
  /** the vertex it starts at; null for an incoming line */
  from: string | null;
  /** the vertex it ends at; null for an outgoing line */
  to: string | null;
  /** the line of the text it was written on */
  n?: number;
  /** a line in or out: its own label ("e a -> out 2"), which sets its place on its side */
  label?: string;
}
export interface Vertex { id: string; lines: string[] }
export interface Diagram { name: string; lines: Line[]; vertices: Vertex[]; at?: Record<string, { x: number; y: number }> }

export interface Particle {
  id: string; name: string; kind: "quark" | "lepton" | "boson"; type?: string; gen?: number;
  /** in thirds of the electron's size */
  charge: number; colour: boolean; self: boolean; mass: number;
  sym: string; tex: string; sub?: string; sup?: [string, string]; m: { tex: string; text: string } | null; line?: "wavy" | "curly" | "dashed";
}
export interface Coupling { tex: string; text: string }
export interface AllowedVertex { kind: string; legs: string[]; coupling: Coupling }
export interface Theory {
  name: string;
  particles: Record<string, Particle>;
  order: string[];
  aliases?: Record<string, [string, boolean]>;
  vertices: AllowedVertex[];
  vertex(legs: string[]): AllowedVertex | undefined;
}

/** What was wrong. rule 0: the text could not be read; 1 to 5: the spec's rules. `code` names the failure (a page's
 *  own words can hang on it), `message` says it in English, `data` is what the message was made from. */
export interface Problem { rule: 0 | 1 | 2 | 3 | 4 | 5; code: string; vertex?: string | null; line?: number; message: string; data: Record<string, string | number | null> }
/** A cell of the coupling matrix the diagram uses: the two particles, the vertices they meet at, and the internal
 *  boson lines that join them. */
export interface Cell { a: string; b: string; vertices: string[]; lines: string[] }
export interface Derived { order: number; loops: number; pieces: number; cells: Cell[]; amplitude: Coupling | null }
export interface Layout { w: number; h: number; vertices: Record<string, { x: number; y: number }>; ends: Record<string, { x: number; y: number }> }
export interface Reading { ok: boolean; name: string; diagram: Diagram; problems: Problem[]; order: number; loops: number; cells: Cell[]; amplitude: Coupling | null; svg: string }

export function parse(text: string, theory: Theory): { diagram: Diagram; problems: Problem[] };
export function check(diagram: Diagram, theory: Theory): Problem[];
export function derive(diagram: Diagram, theory: Theory): Derived;
export function layout(diagram: Diagram): Layout;
/** the picture as a scene on the kit's vector layer (widgets/vector/scene.js): toNodes, toSVG or toPoints it */
export function sceneOf(diagram: Diagram, theory: Theory, opts?: { problems?: Problem[]; label?: string; layout?: Layout }): Scene;
/** the picture as SVG text: toSVG(sceneOf(...)) */
export function draw(diagram: Diagram, theory: Theory, opts?: { problems?: Problem[]; label?: string; layout?: Layout }): string;
export function read(text: string, theory: Theory, opts?: { label?: string }): Reading;
/** A particle as plain text: e⁻, ū, ν̄ₑ, νμ (no fake subscript for μ or τ). */
export function label(theory: Theory, id: string, anti?: boolean): string;
/** A particle as HTML with its generation a real <sub>: ν<sub>μ</sub>. */
export function labelHTML(theory: Theory, id: string, anti?: boolean): string;
/** Plain text made with label() as escaped HTML, each neutrino's generation set as a real <sub>. */
export function withSubscripts(text: string): string;
export function charge(thirds: number): string;
/** points as an SVG path, to a tenth of a pixel */
export function path(points: { x: number; y: number }[]): string;
/** an arrowhead's path, centred on a point and pointing along (tx, ty) */
export function arrowhead(at: { x: number; y: number }, tx: number, ty: number): string;
export const CSS: string;
export const W: number;
export const H: number;
