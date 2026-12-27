// The smallest router that does the job: the path is the state, pushState changes it,
// popstate follows the back button. nginx falls back to index.html for every path.
// A vignette link (/vignette/<id>, lib/vignette.ts, the sharing engine's E1) is read as the page it stands for once
// the engine has said which: usePath, useSearch and withQuery read the address through here(), and the address bar
// keeps the /vignette/ address until the reader goes somewhere else.
import { useEffect, useState } from "react";
import { app } from "../app";
import { here } from "./vignette";

export { here, hereHref } from "./vignette";

export function usePath(): string {
  const [path, setPath] = useState(() => here().pathname);
  useEffect(() => {
    const on = () => setPath(here().pathname);
    window.addEventListener("popstate", on);
    window.addEventListener("tc:navigate", on);
    // A child's effects run before this one, so a page that calls navigate() in its first effect (a redirect) dispatched
    // tc:navigate before anyone listened. Read the address once now; the same path is no render.
    on();
    return () => { window.removeEventListener("popstate", on); window.removeEventListener("tc:navigate", on); };
  }, []);
  return path;
}

/** The query string, followed: navigate fires tc:navigate, the back button popstate. A page that opens one of its
 * things with ?thread= or ?path= stays on the same path, so usePath alone would not re-render it. (some apps
 * and an app each kept a copy of this.) */
export function useSearch(): URLSearchParams {
  const [s, setS] = useState(() => here().search);
  useEffect(() => {
    const on = () => setS(here().search);
    window.addEventListener("popstate", on);
    window.addEventListener("tc:navigate", on);
    on();   // As usePath, a navigate() from a child's first effect came before this listener
    return () => { window.removeEventListener("popstate", on); window.removeEventListener("tc:navigate", on); };
  }, []);
  return new URLSearchParams(s);
}

/** Go to a path inside the app: a new history entry (or, with `replace`, the current one changed), the page told
 *  (tc:navigate), and the page scrolled to its top. `scroll: false` keeps the reader where they are, for state an app
 *  keeps in the address while it is being read (a search, a time, a view): with `replace`, nothing is added to the
 * history either. */
export function navigate(path: string, { replace = false, scroll = true }: { replace?: boolean; scroll?: boolean } = {}) {
  if (path === location.pathname + location.search) return;
  // a page putting its own state back in the address as a vignette link opened it: nothing changed, and the bar keeps
  // the link's address
  const h = here();
  if (h.pathname !== location.pathname && path === h.pathname + h.search) return;
  if (replace) history.replaceState(history.state, "", path); else history.pushState(null, "", path);
  window.dispatchEvent(new Event("tc:navigate"));
  if (scroll) window.scrollTo(0, 0);
}

/** This path with some query keys set (null or "" removes one) and the rest kept, for navigate:
 *  navigate(withQuery({ s: words, ch: null }), { scroll: false }). `from` defaults to the current address. */
export function withQuery(set: Record<string, string | number | null | undefined>, from: string = here().pathname + here().search): string {
  const at = from.indexOf("?"), path = at < 0 ? from : from.slice(0, at);
  const p = new URLSearchParams(at < 0 ? "" : from.slice(at + 1));
  for (const [k, v] of Object.entries(set)) { if (v == null || v === "") p.delete(k); else p.set(k, String(v)); }
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Off on pages outside the app: links there are plain loads. */
export const routing = { spa: true };

/** Whether an address of this site is one the server answers and not the app's pages (the config's `outside`: an API, a
 * folder of files, a page that was there before the app). The Menu always asked it; a pressed link does
 *  too: an Item to such an address said "Not here". */
export function served(href: string): boolean {
  let outside: RegExp | undefined;
  try { outside = app().outside; } catch { return false; }   // before defineApp: no page yet
  if (!outside) return false;
  outside.lastIndex = 0;   // one written with /g would answer every other time
  return outside.test(href.split(/[?#]/)[0]!);
}

/** onClick for an <a href> that should stay inside the app; one the server answers is left to the browser. */
export function onLink(e: React.MouseEvent<HTMLAnchorElement>) {
  if (!routing.spa) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  const href = e.currentTarget.getAttribute("href")!;
  if (served(href)) return;
  e.preventDefault();
  navigate(href);
}
