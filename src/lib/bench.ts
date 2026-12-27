// "Show the Bench": the reader's own switch for the advanced section of the Menu (the models on the
// device, the parts, what the device can read). On by default; off greys every Bench page in the
// Menu with "switched off on your account". Kept in this browser and in the account's prefs.
import { useSyncExternalStore } from "react";
import { key } from "../app";

const KEY = () => key("bench");
const subs = new Set<() => void>();
// read on first use, not at import: the app's config (the key's prefix) may not be defined yet
let on: boolean | null = null;
const now = () => { if (on === null) { try { on = localStorage.getItem(KEY()) !== "off"; } catch { on = true; } } return on; };

export function benchOn(): boolean { return now(); }
export function setBench(v: boolean) {
  if (v === now()) return;
  on = v;
  try { if (v) localStorage.removeItem(KEY()); else localStorage.setItem(KEY(), "off"); } catch { /* no storage */ }
  for (const f of subs) f();
}
export function useBench(): boolean { return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, now, now); }
