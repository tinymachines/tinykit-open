// A desk's kept layout (components/KeptPanels): the app preference desk.<keep> that holds the order and sizes a
// reader gave a page file's Panels. One preference a keep name, defined the first time it is drawn; what is stored is
// taken only as a layout of at most 32 places, each an id and a whole width and height from 1 to 12.
import { definePref, type Pref } from "./prefs";
import type { PanelLayout } from "./panels";

/** a keep name: lower case, digits and dashes, a letter first; the preference's key is desk.<keep> */
export const KEEP = /^[a-z][a-z0-9-]{0,29}$/;
const MOST = 32;
const kept = new Map<string, Pref<PanelLayout>>();
/** what is stored, as a layout: up to 32 places, each an id and a whole width and height; else nothing */
const asLayout = (v: unknown): PanelLayout | undefined => Array.isArray(v) && v.length <= MOST && v.every((p) => !!p && typeof p === "object"
  && typeof (p as { id?: unknown }).id === "string" && ((p as { id: string }).id.length <= 64)
  && [(p as { w?: unknown }).w, (p as { h?: unknown }).h].every((n) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 12))
  ? v.map((p: { id: string; w: number; h: number }) => ({ id: p.id, w: p.w, h: p.h })) : undefined;
/** the preference for a keep name, defined once however many times it is drawn */
export function keptLayout(keep: string): Pref<PanelLayout> {
  if (!KEEP.test(keep)) throw new Error(`KeptPanels: "${keep}" is not a keep name (lower case, digits and dashes, a letter first, up to 30)`);
  let p = kept.get(keep);
  if (!p) { p = definePref<PanelLayout>({ key: `desk.${keep}`, scope: "app", fallback: [], check: asLayout }); kept.set(keep, p); }
  return p;
}
