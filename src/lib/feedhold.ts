// What holds a feed's list still under a reader (every feed of a block, and the button that shows what waits): while
// a pointer is over an element, or the focus is in it, the feeds keep their new items back.
//
// And while the list's top is above the screen. A reader partway down it by touch has no pointer over it, and a row
// put in above moved what they were reading: Chrome holds the page still by itself, WebKit (an iPhone) does not, and
// the list jumped 96 px after four messages.
import { useCallback, useEffect, useRef, type FocusEvent, type RefObject } from "react";

/** what a list that can be held still gives its holder and the line over it: a feed (lib/pageapi FeedRead), or any keyed
 * list (lib/heldrows) */
export interface Holdable { feed: {
  /** new rows that wait */
  pending: number;
  /** show them */
  show: () => void;
  /** a reader is in the list, or has left it */
  hold: (on: boolean) => void;
} }

export function useHold(holds: readonly ((on: boolean) => void)[], top?: RefObject<HTMLElement | null>) {
  const inside = useRef({ pointer: false, focus: false, past: false }), mine = useRef(holds);
  useEffect(() => { mine.current = holds; });
  const set = useCallback((which: "pointer" | "focus" | "past", v: boolean) => {
    const x = inside.current, was = x.pointer || x.focus || x.past;
    x[which] = v;
    const now = x.pointer || x.focus || x.past;
    if (was !== now) for (const h of mine.current) h(now);
  }, []);
  useEffect(() => {
    const el = top?.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // the screen is taken to go on far below, so the top is out of it only when it is above: a jump straight past the
    // list is seen too
    const io = new IntersectionObserver((es) => { const e = es.at(-1); if (e) set("past", !e.isIntersecting && e.boundingClientRect.top < innerHeight / 2); }, { rootMargin: "0px 0px 1000000px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [top, set]);
  // gone from the page while holding: let go (once, when this goes; not at each redraw, which let go under the reader)
  useEffect(() => { const x = inside.current; return () => { if (x.pointer || x.focus || x.past) for (const h of mine.current) h(false); }; }, []);
  return {
    onPointerEnter: () => set("pointer", true), onPointerLeave: () => set("pointer", false),
    onFocus: () => set("focus", true), onBlur: (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) set("focus", false); },
  };
}
