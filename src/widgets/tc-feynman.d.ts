// widgets/tc-feynman.js defines the <tc-feynman> element when it is loaded and exports nothing. This file is here so
// a page in TypeScript may load it only when it needs it: await import("…/widgets/tc-feynman.js"). The element's
// attributes are in widgets/jsx.ts; what its `tc-feynman` event carries is below.
import type { Cell, Coupling, Diagram, Problem } from "./feynman";
export interface FeynmanDetail { ok: boolean; name: string; problems: Problem[]; order: number; loops: number; amplitude: Coupling | null; cells: Cell[]; diagram: Diagram }
