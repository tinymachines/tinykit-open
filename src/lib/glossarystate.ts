// The glossary helper's switch: whether it is on, and what the page it reads has, kept where every part can see it. A
// toggle anywhere on the page (components/GlossaryToggle), the part that reads the page (components/Glossary) and a
// list of the page's terms all meet here, by a scope's name.
//
// The scope "app" is the app's own glossary over its pages. Whether it is on is a preference of the kit's store
// (lib/prefs), scope "app", key "glossary": kept in this browser, once someone signs in, on their account in this
// app's own prefs. So it is remembered for each reader, for each app, and one app's choice says nothing of another's.
// It is off until the reader turns it on. Any other scope (the zoo's example) is on or off for as long as the page is
// open, and is kept nowhere.
//
// This file is small on purpose: the frame loads it for every app, and loads the part that reads a page only once the
// helper is on.
import { definePref } from "./prefs";
import type { Found, Stats } from "./glossarypage";

/** the app's helper, on or off: off unless the reader turned it on */
export const glossaryOn = definePref<boolean>({ key: "glossary", scope: "app", fallback: false });

/** what a scope is now: on or off; read (a pass over the page is done); the page's terms; what the last pass cost;
 *  and what went wrong reading the glossary, in words, when something did */
export interface ScopeState { on: boolean; ready: boolean; found: Found[]; stats: Stats | null; problem: string }
export interface Scope {
  get(): ScopeState;
  subscribe(f: () => void): () => void;
  /** turn it on or off (the app's: saved as the reader's choice for this app) */
  turn(on: boolean): void;
  /** the part that reads the page says what it found */
  publish(p: Partial<Omit<ScopeState, "on">>): void;
  /** bring a term's first place on the page into view and open it; false when no page is being read or it is nowhere */
  show(id: string): boolean;
  /** set by the part that reads the page, while it does */
  shower: ((id: string) => boolean) | null;
}
const scopes = new Map<string, Scope>();
/** A scope by its name, made when first asked for ("app": the app's own). */
export function scopeOf(name = "app"): Scope {
  const had = scopes.get(name);
  if (had) return had;
  const mine = name === "app", subs = new Set<() => void>();
  let state: ScopeState = { on: mine ? glossaryOn.get() : false, ready: false, found: [], stats: null, problem: "" };
  const set = (p: Partial<ScopeState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
  const s: Scope = {
    get: () => state,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    turn: (on) => { if (mine) glossaryOn.set(on); else set({ on }); },
    publish: (p) => set(p),
    show: (id) => s.shower?.(id) ?? false,
    shower: null,
  };
  if (mine) glossaryOn.subscribe(() => { if (glossaryOn.get() !== state.on) set({ on: glossaryOn.get() }); });
  scopes.set(name, s);
  return s;
}
