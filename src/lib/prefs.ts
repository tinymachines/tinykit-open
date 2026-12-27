// A preference in one line: definePref({ key, scope, fallback }). Kept in this browser and, once someone signs in, on
// their account. Two scopes:
//   "app"   this app's own, in the app's prefs beside the theme and the shortcuts (lib/account.ts, slot "own")
//   "fleet" one value for every app on the kit (the account service's fleet prefs, merged key by key on the server,
//           so one app's save never drops another's keys)
// Signed out, a fleet pref is this browser's for this app only: a browser keeps each site's storage apart. On sign-in
// the account wins for every key it has; a key it lacks, this browser gives it. `check` turns what is stored into the
// value or undefined: the account is input too, and another app may have written a fleet key. Without one, a value of
// the fallback's kind is taken (a string for a string, an array for an array).
//
// A change made here is not lost to the account's copy. An app pref goes to the account half a second after it is
// set, and not at all until the account's prefs have been read, which then win. So for someone signed in, a pref set
// before they arrived came back as the account had it (an effect turned off came back on), and one set in the last
// half second before the page was left was never sent. Now each app pref set here is noted, with the time, in this
// browser's storage, until a save from here is known to have reached the account. When the account's prefs arrive, a
// key noted since the account was last written keeps this browser's value and is sent; one written there since
// (another device, later) wins, as the last write does for every pref. A save still waiting goes as the page is left.
// The note is this device's clock and the account's time the server's, in whole seconds: where the two differ by more
// than that, a change within that of another device's may win or lose wrongly. Signed out, nothing is noted (at a
// sign-in the account wins), and a note is given only to the account it was made under. A fleet key waiting to be
// sent is likewise kept when the account's fleet prefs arrive.
//
// Kept whole is right for a pref that is one value. A pref that is several (on, a surface, each knob) says otherwise
// with `unsent`, for its own key only:
//   merge   unsent: (account, here, base) => value. The kit notes the key as before, and with it `base`: what this
//           browser had before its first change not yet sent (undefined when it had nothing set). When the account's
//           copy arrives and the note still stands, the pref becomes merge(account's, this browser's, base), checked,
//           and that is sent. A part here that is still base's was not changed here, so the account's is taken.
//   "own"   unsent: "own". The kit keeps no note of the key at all: the account's copy is taken as it comes, and the
//           app's own notes say what to lay over it (useAccount's prefsAt tells it they arrived). The save as the
//           page is left still carries it with the rest.
import { useSyncExternalStore } from "react";
import { app, key } from "../app";
import { registerPref, useAccount } from "./account";
import { io } from "./io";

export type PrefScope = "app" | "fleet";
export interface PrefSpec<T> {
  key: string; scope: PrefScope; fallback: T; check?: (v: unknown) => T | undefined;
  /** the browser's key under the app's prefix, when not pref.<scope>.<key>: the theme keeps the one it had ("theme") */
  local?: string;
  /** App scope. How a change made here and not yet sent meets the account's copy when that arrives (the head of this
   *  file): left out, this browser's value is kept whole; a function, the value merge(account, here, base) gives;
   *  "own", the kit stands aside (no note) and the app's own notes decide. */
  unsent?: "own" | ((account: T, here: T, base: T | undefined) => T);
}
export interface Pref<T> {
  readonly key: string;
  readonly scope: PrefScope;
  /** the value, or the fallback when it has never been set */
  get: () => T;
  set: (v: T) => void;
  /** back to the fallback, here and on the account */
  reset: () => void;
  isSet: () => boolean;
  /** f runs on every change, from anywhere; returns the way to stop */
  subscribe: (f: () => void) => () => void;
}

interface Entry {
  check: (v: unknown) => unknown; local?: string; value: unknown; read: boolean; subs: Set<() => void>;
  unsent?: "own" | ((account: unknown, here: unknown, base: unknown) => unknown);
}
const SCOPES: PrefScope[] = ["app", "fleet"];
const defined: Record<PrefScope, Map<string, Entry>> = { app: new Map(), fleet: new Map() };
// what the account sent for keys no pref here defines (later in this app, or another app's): kept, so a save never drops them
const others: Record<PrefScope, Record<string, unknown>> = { app: {}, fleet: {} };
const stored = (scope: PrefScope, k: string, e: Entry) => key(e.local ?? `pref.${scope}.${k}`);
const KEY_OK = /^[a-z][a-z0-9.-]{0,39}$/;
const WAIT_MS = 500;
const opts: RequestInit = { cache: "no-store", credentials: "same-origin" };

// -- what was set here and is not yet known to be on the account (app scope) ------------------------------------------

// when (this device's clock, ms), under whose account (null: not known yet), and for a pref with a merge, what this
// browser had before its first change not yet sent ("base" left out: nothing was set)
interface Note { at: number; who: string | null; base?: unknown }
const UNSENT = () => key("pref.app.unsent");
function notes(): Record<string, Note> {
  try {
    const j: unknown = JSON.parse(localStorage.getItem(UNSENT()) ?? "{}");
    if (!j || typeof j !== "object" || Array.isArray(j)) return {};
    return Object.fromEntries(Object.entries(j as Record<string, Note>).filter(([, n]) => n && typeof n.at === "number"));
  } catch { return {}; }
}
function keepNotes(all: Record<string, Note>) {
  try { if (Object.keys(all).length) localStorage.setItem(UNSENT(), JSON.stringify(all)); else localStorage.removeItem(UNSENT()); } catch { /* no storage: the save still goes */ }
}
const signedOut = () => { const a = useAccount.getState(); return a.loaded && a.reached && !a.me; };
const who = () => { const me = useAccount.getState().me; return me ? String(me.id) : null; };
function noteSet(k: string, e: Entry, before: unknown) {
  if (signedOut() || e.unsent === "own") return;
  const all = notes(), was = all[k];
  const n: Note = { at: Date.now(), who: who() };
  if (typeof e.unsent === "function") {
    // the base stays the one from before the first change not yet sent, however many follow it
    const base = was && "base" in was && (was.who === null || was.who === n.who) ? was.base : before;
    if (base !== undefined) n.base = base;
  }
  keepNotes({ ...all, [k]: n });
}
/** a note this browser still has to give the account written at `at` (the server's time, or undefined: not known) */
function owed(k: string, at: string | undefined): boolean {
  const n = notes()[k];
  if (!n || (n.who !== null && n.who !== who())) return false;
  const written = at ? Date.parse(at) : NaN;
  return Number.isNaN(written) || n.at > written;
}

function sameKind(fallback: unknown) {
  return (v: unknown) => {
    if (Array.isArray(fallback)) return Array.isArray(v) ? v : undefined;
    if (fallback !== null && typeof fallback === "object") return v !== null && typeof v === "object" && !Array.isArray(v) ? v : undefined;
    return typeof v === typeof fallback ? v : undefined;
  };
}

function value(scope: PrefScope, k: string, e: Entry): unknown {
  if (!e.read) {
    e.read = true;
    try { const s = localStorage.getItem(stored(scope, k, e)); e.value = s === null ? undefined : e.check(JSON.parse(s)); } catch { e.value = undefined; }
  }
  return e.value;
}

/** Puts a value in place here (undefined: not set), without saving it anywhere else. */
function put(scope: PrefScope, k: string, e: Entry, v: unknown) {
  e.read = true;
  e.value = v;
  try { if (v === undefined) localStorage.removeItem(stored(scope, k, e)); else localStorage.setItem(stored(scope, k, e), JSON.stringify(v)); } catch { /* no storage */ }
  e.subs.forEach((f) => f());
}

/** What is set here, by key, and what the account holds for keys not defined here. */
function setHere(scope: PrefScope): Record<string, unknown> {
  const out: Record<string, unknown> = { ...others[scope] };
  for (const [k, e] of defined[scope]) { const v = value(scope, k, e); if (v !== undefined) out[k] = v; }
  return out;
}

// -- saving: the app's own ride in the app's prefs; the fleet's go up as a merge of the keys that changed -------------

let appTimer: ReturnType<typeof setTimeout> | null = null;
/** the app's prefs to the account now; every note made before it went with it, once the account has taken it */
async function sendApp(keepalive = false) {
  if (appTimer) { clearTimeout(appTimer); appTimer = null; }
  const sent = Date.now();
  if (!(await useAccount.getState().savePrefs(keepalive))) return;
  const all = notes(), left = Object.fromEntries(Object.entries(all).filter(([, n]) => n.at > sent));
  if (Object.keys(left).length !== Object.keys(all).length) keepNotes(left);
}
function saveApp() {
  if (appTimer) clearTimeout(appTimer);
  appTimer = setTimeout(() => void sendApp(), WAIT_MS);
}

let fleetDue: Record<string, unknown> = {};
let fleetTimer: ReturnType<typeof setTimeout> | null = null;
async function sendFleet(keepalive = false) {
  if (fleetTimer) { clearTimeout(fleetTimer); fleetTimer = null; }
  // signed out, a change is this browser's; at sign-in the account wins and is given only what it lacks
  if (!useAccount.getState().me) { fleetDue = {}; return; }
  if (!Object.keys(fleetDue).length) return;
  const body = fleetDue;
  fleetDue = {};
  try {
    const r = await io(`${app().apiBase}/v1/me/prefs/fleet`, { ...opts, quiet: true, keepalive, method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok && r.status !== 413) fleetDue = { ...body, ...fleetDue };   // a refusal for size will not get better
  } catch { fleetDue = { ...body, ...fleetDue }; }   // offline: the next change or sign-in carries it
}
function saveFleet(k: string, v: unknown) {
  fleetDue[k] = v === undefined ? null : v;
  if (fleetTimer) clearTimeout(fleetTimer);
  fleetTimer = setTimeout(() => void sendFleet(), WAIT_MS);
}

// -- the account's copy coming in ------------------------------------------------------------------------------------

/** The account's values for one scope: theirs win, but for a key set here since the account was written (`at`) and
 * not yet sent; returns the keys this browser has to give it: those it lacks, and those kept. */
function take(scope: PrefScope, from: Record<string, unknown>, at?: string): Record<string, unknown> {
  others[scope] = {};
  const kept = new Set<string>();
  for (const [k, v] of Object.entries(from)) {
    const e = defined[scope].get(k);
    if (!e) { others[scope][k] = v; continue; }
    if (scope === "app" ? e.unsent !== "own" && owed(k, at) : k in fleetDue) {
      kept.add(k);
      // a pref with a merge: the account's copy and this browser's, laid together as the pref says
      if (scope === "app" && typeof e.unsent === "function") {
        const theirs = e.check(v), here = value(scope, k, e), base = notes()[k]?.base;
        if (theirs !== undefined && here !== undefined) { const m = e.check(e.unsent(theirs, here, base === undefined ? undefined : e.check(base))); if (m !== undefined) put(scope, k, e, m); }
      }
      continue;
    }
    const ok = e.check(v);
    if (ok !== undefined) put(scope, k, e, ok);
  }
  // a note the account has overtaken (written there since, from here or another device) is done with
  if (scope === "app") { const all = notes(), left = Object.fromEntries(Object.entries(all).filter(([k]) => kept.has(k) || (!(k in from) && owed(k, at)))); if (Object.keys(left).length !== Object.keys(all).length) keepNotes(left); }
  const lacks: Record<string, unknown> = {};
  for (const [k, e] of defined[scope]) { const v = value(scope, k, e); if ((v !== undefined && !(k in from)) || kept.has(k)) lacks[k] = v === undefined ? null : v; }
  return lacks;
}

let slotted = false;
function slot() {
  if (slotted) return;
  slotted = true;
  registerPref({ key: "own", get: () => setHere("app"), set: (v, at) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return;
    if (Object.keys(take("app", v as Record<string, unknown>, at)).length) saveApp();
  } });
}

async function pullFleet() {
  try {
    const r = await io(`${app().apiBase}/v1/me/prefs/fleet`, { ...opts, quiet: true });
    if (!r.ok) return;
    const j = await r.json() as { prefs: Record<string, unknown> };
    const lacks = take("fleet", j.prefs ?? {});
    fleetDue = { ...lacks, ...fleetDue };
  } catch { return; }
  await sendFleet();
}

let watching = false;
function watch() {
  if (watching) return;
  if (typeof window === "undefined") return;   // a build baking a page into HTML has no window, storage or account to watch; the browser watches on its first pref
  watching = true;
  // each time someone is found signed in (a page load, a sign-in): the account's fleet prefs, and send what it lacks
  useAccount.subscribe((s, was) => {
    if (s.me && s.me.id !== was.me?.id && defined.fleet.size) void pullFleet();
    if (s.loaded && s.reached && !s.me && (was.me || !was.loaded)) keepNotes({});   // signed out: this browser's own, nothing owed
  });
  if (useAccount.getState().me) void pullFleet();
  // a change in another tab of this app
  window.addEventListener("storage", (ev) => {
    for (const scope of SCOPES) for (const [k, e] of defined[scope]) if (ev.key === stored(scope, k, e)) { e.read = false; e.subs.forEach((f) => f()); }
  });
  // leaving: what is waiting goes now, not half a second after the page has gone
  window.addEventListener("pagehide", () => { void sendFleet(true); if (appTimer) void sendApp(true); });
}

/** Defines a preference. Call it once, at the top of a module: `export const clock = definePref({ key: "clock",
 *  scope: "fleet", fallback: "12h", check: (v) => (v === "12h" || v === "24h" ? v : undefined) })`. A fleet key
 *  means the same in every app that defines it, so name it for what it is, not for the app. */
export function definePref<T>(spec: PrefSpec<T>): Pref<T> {
  const { key: k, scope, fallback } = spec;
  if (!KEY_OK.test(k)) throw new Error(`definePref: "${k}" is not a key (lower case, digits, dots and dashes, up to 40)`);
  if (defined[scope].has(k)) throw new Error(`definePref: "${k}" is defined twice in the ${scope} scope`);
  if (spec.unsent !== undefined && scope !== "app") throw new Error(`definePref: "${k}" says unsent, which is for an app pref (a fleet key is merged on the server, key by key)`);
  if (spec.unsent !== undefined && spec.unsent !== "own" && typeof spec.unsent !== "function") throw new Error(`definePref: "${k}" unsent is "own" or a merge function`);
  const e: Entry = { check: spec.check ?? sameKind(fallback), local: spec.local, value: undefined, read: false, subs: new Set(), unsent: spec.unsent as Entry["unsent"] };
  defined[scope].set(k, e);
  if (scope === "app") slot();
  watch();
  const save = (v: unknown, before: unknown) => { if (scope === "app") { noteSet(k, e, before); saveApp(); } else saveFleet(k, v); };
  return {
    key: k,
    scope,
    get: () => { const v = value(scope, k, e); return (v === undefined ? fallback : v) as T; },
    set: (v: T) => {
      const ok = e.check(v);
      if (ok === undefined) throw new TypeError(`definePref: ${JSON.stringify(v)} is not a value for "${k}"`);
      const before = value(scope, k, e);
      put(scope, k, e, ok);
      save(ok, before);
    },
    reset: () => { const before = value(scope, k, e); put(scope, k, e, undefined); save(undefined, before); },
    isSet: () => value(scope, k, e) !== undefined,
    subscribe: (f) => { e.subs.add(f); return () => { e.subs.delete(f); }; },
  };
}

/** The value now, and a setter; the component follows changes made anywhere (another component, the account, another tab). */
export function usePref<T>(p: Pref<T>): [T, (v: T) => void] {
  const v = useSyncExternalStore(p.subscribe, p.get, p.get);   // the same read on a server (a page baked into HTML): the stored value, else the fallback
  return [v, p.set];
}
