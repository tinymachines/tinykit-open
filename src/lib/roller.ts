// The roller's settings and its read-out: how the wheel feels, and which look the reader picked for the Menu
// (lib/menu), as preferences of the app's own in the kit's store (lib/prefs: kept in this browser, signed in or not,
// and on the account once signed in); and a count of what the wheel has done since the page was loaded, for a page
// that shows it and for the checks.
//
// The keys are an app's own ("roller.feel", and the face last used under the app's "roller"), so a reader's settings
// there are kept when an app moves from its prototype to this.
import { useSyncExternalStore } from "react";
import { definePref } from "./prefs";
import { LOOKS, lookFor, type MenuLook, type MenuLookConfig } from "./menu";

/** How the wheel feels: degrees between two faces on the drum, the snap's length in ms, how hard the detent holds (0
 *  to 0.9), the thumb's travel for one face in px, and whether the snap goes past the detent and back. */
export interface RollerFeel { step: number; snap: number; detent: number; pitch: number; past: boolean }
export const FEEL: RollerFeel = { step: 52, snap: 300, detent: 0.55, pitch: 46, past: true };

// how it feels, as three choices each (the middle one is the standard)
export const DRUM = { big: 36, mid: FEEL.step, small: 72 } as const;
export const SNAP = { soft: { snap: 420, past: false }, firm: { snap: FEEL.snap, past: true }, hard: { snap: 170, past: true } } as const;
export const HOLD = { light: 0.25, mid: FEEL.detent, strong: 0.85 } as const;
export const TRAVEL = { short: 34, mid: FEEL.pitch, long: 64 } as const;
export interface FeelPick { drum: keyof typeof DRUM; snap: keyof typeof SNAP; hold: keyof typeof HOLD; travel: keyof typeof TRAVEL }
export const PICK: FeelPick = { drum: "mid", snap: "firm", hold: "mid", travel: "mid" };
const cleanPick = (x: unknown): FeelPick => {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const one = <K extends string>(v: unknown, of: Record<K, unknown>, d: K) => (typeof v === "string" && v in of ? (v as K) : d);
  return { drum: one(o.drum, DRUM, PICK.drum), snap: one(o.snap, SNAP, PICK.snap), hold: one(o.hold, HOLD, PICK.hold), travel: one(o.travel, TRAVEL, PICK.travel) };
};
/** the reader's choices for the wheel's feel */
export const feelPref = definePref<FeelPick>({ key: "roller.feel", scope: "app", fallback: PICK, check: cleanPick });
export const feelOf = (p: FeelPick): RollerFeel => ({ step: DRUM[p.drum], ...SNAP[p.snap], detent: HOLD[p.hold], pitch: TRAVEL[p.travel] });

/** the reader's pick of the Menu's look; null: the app's own */
export const menuLookPref = definePref<MenuLook | null>({ key: "menu.look", scope: "app", fallback: null,
  check: (v) => (v === null || (typeof v === "string" && (LOOKS as readonly string[]).includes(v)) ? (v as MenuLook | null) : undefined) });
export { lookFor };
export type { MenuLookConfig };

/** what the wheel has done since the page was loaded */
export interface RollerRead { face: string; rolls: number; by: string; presses: number; last: string }
let read: RollerRead = { face: "", rolls: 0, by: "", presses: 0, last: "" };
const heard = new Set<() => void>();
export const sayRoller = (r: Partial<RollerRead>) => {
  read = { ...read, ...r };
  (window as unknown as { __kitRoller?: RollerRead }).__kitRoller = read;
  heard.forEach((f) => f());
};
export const rollerRead = () => read;
export const useRollerRead = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, rollerRead, rollerRead);
