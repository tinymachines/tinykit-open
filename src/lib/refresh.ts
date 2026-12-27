// Refresh, the kit's: what pulling a page down at its top does (components/PullToRefresh). A page that can read its
// data afresh says how with useRefresh(fn); then a pull runs every such fn and the page stays where it is. A page
// that says nothing is loaded again whole. Either way the kit asks the service worker whether a new version is
// waiting (the update bar offers it as ever).
import { useEffect, useRef } from "react";
import { checkForUpdate } from "./pwa";

type Fn = () => unknown | Promise<unknown>;
const fns = new Set<{ current: Fn }>();

/** How this page reads its data afresh, while it is shown. */
export function useRefresh(fn: Fn): void {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => { fns.add(ref); return () => { fns.delete(ref); }; }, []);
}

/** Whether a page shown now refreshes its own data (else a pull reloads it). */
export const refreshes = () => fns.size > 0;

/** Refresh what is shown: the pages' own, or a reload; and a look for a new version. Resolves when done (never, for a
 *  reload). Also fires `tc:refresh` on the window, for whatever else wants to know. */
export async function refresh(): Promise<"own" | "reload"> {
  window.dispatchEvent(new Event("tc:refresh"));
  const update = checkForUpdate().catch(() => false);
  if (!fns.size) {
    await Promise.race([update, new Promise((r) => setTimeout(r, 1500))]);
    location.reload();
    return "reload";
  }
  await Promise.all([...fns].map(async (f) => { try { await f.current(); } catch { /* the page says its own failure */ } }));
  await update;
  return "own";
}
