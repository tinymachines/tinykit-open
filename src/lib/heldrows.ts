// A list read again and again, that keeps the reader's place: some apps' newest-first lists are polled, or come over
// an app's own line, and a feed's hold (lib/feedhold) was tied to a page file's feed. This is the same hold over any
// list whose rows can be told apart.
//
// While a reader is in the list (a pointer over it, the focus in it, its top above the screen: components/FeedHold):
//   a row that would come in above or among those shown waits, and is counted;
//   a row that comes after the last one shown is let in, since it moves nothing (a list's own Show more);
//   a row shown is drawn as it now is, and one that has gone from the list stays until the reader leaves.
// When the reader leaves, or presses "3 new: show them", the list is as it was last read.
//
//   const held = useHeldRows(lines, (l) => l.id);
//   <HeldLine read={held} what="the activity" />
//   <FeedHold read={held}><ul>{held.rows.map(...)}</ul></FeedHold>
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Holdable } from "./feedhold";

/** how long after the reader leaves the list what waits is shown: they may be on the way to the button that shows it */
export const HELD_LEAVE_MS = 2500;

/** what a held list shows, and how many rows wait; a row with no key is let in as it comes */
export function heldRows<T>(shown: readonly T[], next: readonly T[], keyOf: (row: T) => string): { rows: T[]; waiting: number } {
  if (!shown.length) return { rows: [...next], waiting: 0 };
  const now = new Map<string, T>();
  let last = -1;
  const had = new Set(shown.map(keyOf).filter(Boolean));
  next.forEach((r, i) => { const k = keyOf(r); if (k && !now.has(k)) now.set(k, r); if (k && had.has(k)) last = i; });
  const rows = shown.map((r) => { const k = keyOf(r); return k ? now.get(k) ?? r : r; });
  let waiting = 0;
  next.forEach((r, i) => {
    const k = keyOf(r);
    if (!k || had.has(k)) return;
    had.add(k);
    if (last >= 0 && i > last) rows.push(r); else waiting++;
  });
  return { rows, waiting };
}

/** `rows`, kept still while a reader is in them. `of` is what the list is of (an address, a filter's words): another
 *  list is shown at once, whoever is in it. */
export function useHeldRows<T>(rows: readonly T[], keyOf: (row: T) => string, of = ""): Holdable & { rows: T[] } {
  const [held, setHeld] = useState<{ of: string; rows: readonly T[] } | null>(null);
  const key = useRef(keyOf), live = useRef({ rows, of, holders: 0, leaving: undefined as ReturnType<typeof setTimeout> | undefined });
  const got = useMemo(() => (held && held.of === of ? heldRows(held.rows, rows, keyOf) : { rows: rows as T[], waiting: 0 }), [held, rows, of]);   // eslint-disable-line react-hooks/exhaustive-deps -- how a row is told apart does not change
  useEffect(() => { key.current = keyOf; live.current.rows = got.rows; live.current.of = of; });
  // another list under the same reader is held from its own first rows
  useEffect(() => { if (live.current.holders > 0) setHeld({ of, rows: live.current.rows }); }, [of]);
  const stop = () => { const x = live.current; if (x.leaving) { clearTimeout(x.leaving); x.leaving = undefined; } };
  useEffect(() => stop, []);
  const hold = useCallback((on: boolean) => {
    const x = live.current;
    x.holders = Math.max(0, x.holders + (on ? 1 : -1));
    stop();
    if (x.holders === 0) x.leaving = setTimeout(() => { x.leaving = undefined; setHeld(null); }, HELD_LEAVE_MS);
    else setHeld((h) => (h && h.of === x.of ? h : { of: x.of, rows: x.rows }));
  }, []);
  const latest = useRef(rows);
  useEffect(() => { latest.current = rows; });
  const show = useCallback(() => { stop(); setHeld(live.current.holders > 0 ? { of: live.current.of, rows: latest.current } : null); }, []);
  return { rows: got.rows, feed: { pending: got.waiting, show, hold } };
}
