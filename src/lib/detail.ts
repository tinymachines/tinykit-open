// How much detail a reader wants, for one page read by two kinds of reader: "plain" (a newcomer: plain words, one
// number a section) and "deep" (a builder or a researcher: the parts named, the live exhibits, the links to the
// code). A fleet pref (lib/prefs): one choice for every app on the kit, kept on this device and on the account once
// signed in; default plain. Written onto <html data-detail> as well, so CSS can key on it. The words for each level
// are the app's. From an app's beta; here "detail", since the kit's zoom is the text size.
import { definePref, usePref } from "./prefs";

export type Detail = "plain" | "deep";
export const detailPref = definePref<Detail>({ key: "detail", scope: "fleet", fallback: "plain", check: (v) => (v === "plain" || v === "deep" ? v : undefined) });

const mark = (d: Detail) => { if (typeof document !== "undefined") document.documentElement.dataset.detail = d; };

/** the level in force, and a setter */
export function useDetail(): [Detail, (d: Detail) => void] {
  const [d, set] = usePref(detailPref);
  mark(d);
  return [d, (v: Detail) => { mark(v); set(v); }];
}
