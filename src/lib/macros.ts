// Macros: buttons the reader assigns. This is the engine: the
// app's actions as macros, in named sets, registered after defineApp (never at module load: the kit's rule) or by a
// page while it is mounted. components/MacroGroup is the group of buttons a reader assigns them to; the assignments
// are an app pref (lib/prefs: this device, and the account once signed in), one list a group, so they follow the
// reader from phone to phone.
import { useSyncExternalStore } from "react";
import { definePref, type Pref } from "./prefs";
import { say } from "./toast";

export interface Macro {
  /** lower case, digits, dots and dashes: what a slot keeps */
  id: string;
  /** on the button, short: "Capture", "Dome" */
  label: string;
  /** the call chain; may be async. One that throws is said with a toast and leaves the page as it was */
  run: () => void | Promise<void>;
  /** the set it belongs to; "main" when unsaid. One app may have several (the AR view's, the reader's) */
  set?: string;
  /** a longer line for a screen reader or a hover */
  hint?: string;
  /** An icon drawn before the label, about 22px: an inline <svg>, viewBox 0 0 24 24, drawn in
   *  currentColor so it takes the button's ink in every theme. Trusted app source (a static string in the app); the
   *  kit draws only markup that is one <svg> with no script or on* handler, and the label stays for the reader */
  icon?: string;
  /** Whether a toggle macro is on now ("Auto"): its slot shows it lit, aria-pressed */
  pressed?: () => boolean;
  /** Its state word now, said after the label ("Dome: small") */
  value?: () => string;
}

/** The icon's markup when it is safe to draw: one <svg>, no <script>, <foreignObject> or on* handler, no javascript: */
export function iconMarkup(icon: string | undefined): string | null {
  if (!icon) return null;
  const s = icon.trim();
  if (!/^<svg[\s>]/i.test(s) || !/<\/svg>$/i.test(s)) return null;
  if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(s)) return null;
  return s;
}

const ID = /^[a-z][a-z0-9.-]{0,39}$/;
const sets = new Map<string, Macro[]>();
const subs = new Set<() => void>();
let tick = 0;
const emit = () => { tick++; subs.forEach((f) => f()); };
/** Redraw every group's slots: call it when a macro's `pressed` or `value` has changed by some other way than its own
 *  press (a group asks again after every press by itself). */
export const refreshMacros = () => emit();
/** A number that changes whenever the macros or their states do; a component that draws them follows it. */
export function useMacroTick(): number {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => tick, () => 0);
}

/** Register macros; a macro with an id already registered in its set replaces it. Returns the way to take these out
 *  again (a page that registered them on mount does so on unmount). */
export function defineMacros(list: Macro[]): () => void {
  const added: { set: string; id: string }[] = [];
  for (const m of list) {
    if (!ID.test(m.id)) throw new Error(`defineMacros: "${m.id}" is not an id (lower case, digits, dots and dashes, up to 40)`);
    const set = m.set ?? "main";
    const have = sets.get(set) ?? [];
    const i = have.findIndex((x) => x.id === m.id);
    if (i >= 0) have[i] = m; else have.push(m);
    sets.set(set, have);
    added.push({ set, id: m.id });
  }
  emit();
  return () => {
    for (const { set, id } of added) sets.set(set, (sets.get(set) ?? []).filter((x) => x.id !== id));
    emit();
  };
}

/** The macros in a set, in the order registered. */
export const macrosOf = (set = "main"): Macro[] => sets.get(set) ?? [];
export const macroById = (set: string, id: string | null): Macro | undefined => (id ? macrosOf(set).find((m) => m.id === id) : undefined);

const EMPTY: Macro[] = [];
/** The macros in a set now; the component follows registrations and removals. */
export function useMacros(set = "main"): Macro[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => sets.get(set) ?? EMPTY, () => EMPTY);
}

/** Run a macro. Returns whether it ran without throwing; a throw is said with a toast, in its own words when it has any. */
export async function runMacro(m: Macro): Promise<boolean> {
  try { await m.run(); return true; }
  catch (e) { say(`${m.label} did not run${e instanceof Error && e.message ? `: ${e.message}` : "."}`); return false; }
  finally { if (m.pressed || m.value) emit(); }
}

// ---------------------------------------------------------------- the assignments: an app pref a group

export type Slots = (string | null)[];
const prefs = new Map<string, Pref<Slots>>();
const slotsOk = (v: unknown): Slots | undefined => (Array.isArray(v) && v.every((x) => x === null || (typeof x === "string" && ID.test(x))) ? (v as Slots) : undefined);

/** The pref that keeps one group's assignments (`macros.<group id>`, app scope): a macro id or null a slot. A macro id
 *  the app no longer has reads as unset. Defined once a group id, however many times the group mounts. */
export function slotsPref(groupId: string): Pref<Slots> {
  if (!ID.test(groupId)) throw new Error(`MacroGroup: "${groupId}" is not an id (lower case, digits, dots and dashes, up to 40)`);
  let p = prefs.get(groupId);
  if (!p) { p = definePref<Slots>({ key: `macros.${groupId}`, scope: "app", fallback: [], check: slotsOk }); prefs.set(groupId, p); }
  return p;
}

/** The assignments as a group of `n` slots reads them: the kept list cut or padded to `n`, ids the set lacks as null,
 *  `defaults` filling slots never set. */
export function slotsOf(kept: Slots, n: number, set: string, defaults: Slots = []): Slots {
  const out: Slots = [];
  for (let i = 0; i < n; i++) {
    const id = i < kept.length ? kept[i] : defaults[i] ?? null;
    out.push(macroById(set, id) ? id : null);
  }
  return out;
}

/** The next macro after `id` in the set (`dir` 1) or the one before (`dir` -1), unset between the last and the first. */
export function roll(set: string, id: string | null, dir: 1 | -1 = 1): string | null {
  const ms = macrosOf(set);
  if (!ms.length) return null;
  const i = id ? ms.findIndex((m) => m.id === id) : -1;
  const next = i + dir;
  if (next >= ms.length || next < -1) return null;
  return next < 0 ? null : ms[next].id;
}
