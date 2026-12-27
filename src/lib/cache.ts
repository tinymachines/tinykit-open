// Per-viewer memory of the last result each page showed, so an installed app that is offline
// (or facing an unreachable lake) still shows something true, labelled with when it was true.
// localStorage can be absent or throw (private windows, cleared site data); every call guards.
import { app } from "../app";

export interface Cached<T> { at: string; value: T }

export function save<T>(k: string, value: T) {
  try { localStorage.setItem(`${app().prefix}:${k}`, JSON.stringify({ at: new Date().toISOString(), value } satisfies Cached<T>)); } catch { /* no storage */ }
}

export function load<T>(k: string): Cached<T> | null {
  try { const s = localStorage.getItem(`${app().prefix}:${k}`); return s ? (JSON.parse(s) as Cached<T>) : null; } catch { return null; }
}
