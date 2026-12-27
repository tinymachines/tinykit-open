// A source's hue and shape from its place in the app's own order (components/SourceMark).
const HUES = [255, 45, 310, 90, 355, 175];
const SHAPES = ["circle", "square", "triangle", "diamond", "hexagon", "star", "plus", "pentagon"] as const;
export const PATH: Record<(typeof SHAPES)[number] | "ring" | "dash", string> = {
  circle: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2z", ring: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2zm0 3a3 3 0 1 1 0 6 3 3 0 1 1 0-6z",
  square: "M2.5 2.5h11v11h-11z", triangle: "M8 1.5l6.5 12h-13z", diamond: "M8 1l7 7-7 7-7-7z", hexagon: "M8 1.5l5.6 3.25v6.5L8 14.5l-5.6-3.25v-6.5z",
  star: "M8 1.2l1.9 4.3 4.7.4-3.6 3.1 1.1 4.6L8 11.2l-4.1 2.4 1.1-4.6-3.6-3.1 4.7-.4z", plus: "M6 1.5h4v4.5h4.5v4H10v4.5H6V10H1.5V6H6z",
  pentagon: "M8 1.5l6.5 4.7-2.5 7.8H4L1.5 6.2z", dash: "M2 6.5h12v3H2z",
};
const extra: string[] = [];

/** a source's hue and shape from its place in `order` (null hue: the quiet dash, for "other") */
export function markOf(id: string, order: string[]): { hue: number | null; shape: keyof typeof PATH } {
  if (id === "other") return { hue: null, shape: "dash" };
  let i = order.indexOf(id);
  if (i < 0) { if (!extra.includes(id)) extra.push(id); i = order.length + extra.indexOf(id); }
  return { hue: HUES[i % HUES.length], shape: SHAPES[(i + Math.floor(i / HUES.length)) % SHAPES.length] };
}
