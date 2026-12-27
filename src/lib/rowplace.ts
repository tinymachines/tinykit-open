// A table's row named by the address: /glossary#split opens at the row whose id is "split". A row is drawn once its
// data has come, long after the browser looked for the place, so the table looks for it itself: when the row is
// there, when a link to another row is pressed, and on Back.
//
// The reader is taken there once for each time the address is gone to. A list read again on a timer, or a table drawn
// anew because its rows changed in number, does not pull them back to it.
import { useEffect, useState, type RefObject } from "react";

/** the id the address names, "" for none */
export function hashId(hash: string): string {
  const h = hash.replace(/^#/, "");
  try { return decodeURIComponent(h); } catch { return h; }
}

let landed: string | null = null;

export interface RowPlace {
  /** the id the address names, "" for none, or for a table whose rows have none */
  id: string;
  /** the reader has gone somewhere else in the list: the address names no row any more, and nothing is added to the history */
  leave: () => void;
}
export function useRowPlace(on: boolean): RowPlace {
  const now = () => (on && typeof location !== "undefined" ? hashId(location.hash) : "");
  const [at, setAt] = useState(() => ({ id: now() }));
  useEffect(() => {
    if (!on) return;
    const moved = () => { landed = null; setAt({ id: hashId(location.hash) }); };
    const names = ["hashchange", "popstate", "tc:navigate"];
    for (const n of names) window.addEventListener(n, moved);
    return () => { for (const n of names) window.removeEventListener(n, moved); };
  }, [on]);
  return { id: on ? at.id : "", leave: () => {
    if (!at.id) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    landed = null; setAt({ id: "" });
  } };
}

/** Take the reader to the row the address names, once it is drawn (`there`): its top in view, and the keyboard at it. */
export function useRowLanding(body: RefObject<HTMLTableSectionElement | null>, place: RowPlace, there: boolean) {
  useEffect(() => {
    if (!place.id || !there) return;
    const mark = `${location.pathname}${location.search}#${place.id}`;
    if (landed === mark) return;
    // after the frame: a navigation scrolls the page to its top once it has told the page of itself
    const frame = requestAnimationFrame(() => {
      const row = [...(body.current?.rows ?? [])].find((r) => r.id === place.id);
      if (!row) return;
      landed = mark;
      row.scrollIntoView({ block: "start" });
      row.tabIndex = -1; row.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [body, place, place.id, there]);
}
