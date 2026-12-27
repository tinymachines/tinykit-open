// A panel layout (components/Panels) as plain data for a preference: each panel's id, width in columns and height
// in rows, in order. `fitLayout` makes any stored value a layout of the panels there are; `layoutCheck` is that as a
// preference's `check`.

/** one panel's place: its id, its width in columns, its height in rows */
export interface PanelPlace { id: string; w: number; h: number }
export type PanelLayout = PanelPlace[];

const clamp = (n: unknown, lo: number, hi: number, dflt: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt);

/** A layout fit to the panels there are: the known ids in the order given, each span within 1..cols and 1..rows;
 *  an id the layout lacks is added at the end at the fallback's size (or one by one); an id no panel has is dropped.
 *  With `fill: false` (Panels' tray) an id the layout lacks stays off the page instead, in the tray. */
export function fitLayout(v: unknown, ids: string[], cols = 4, rows = 4, fallback: PanelLayout = [], { fill = true }: { fill?: boolean } = {}): PanelLayout {
  const out: PanelLayout = [];
  const seen = new Set<string>();
  for (const p of Array.isArray(v) ? v : []) {
    if (!p || typeof p !== "object") continue;
    const { id, w, h } = p as Partial<PanelPlace>;
    if (typeof id !== "string" || !ids.includes(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, w: clamp(w, 1, cols, 1), h: clamp(h, 1, rows, 1) });
  }
  for (const id of ids) {
    if (seen.has(id) || !fill) continue;
    const f = fallback.find((p) => p.id === id);
    out.push({ id, w: clamp(f?.w, 1, cols, 1), h: clamp(f?.h, 1, rows, 1) });
  }
  return out;
}

/** The `check` for a layout preference: anything stored comes out as a layout of these panels, or undefined.
 *  `fill: false` for a Panels with a tray, where a panel may be off the page. */
export function layoutCheck(ids: string[], cols = 4, rows = 4, fallback: PanelLayout = [], opts: { fill?: boolean } = {}) {
  return (v: unknown): PanelLayout | undefined => (Array.isArray(v) ? fitLayout(v, ids, cols, rows, fallback, opts) : undefined);
}
