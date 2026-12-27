// A page of rows at a time, for a list the page already holds whole: components/Table pages with it, and a long
// ul.records can too (components/Table exports Paging, the line under it: how many of how many, Show more, All).
import { useState } from "react";

export interface Paged<T> {
  /** the rows shown so far */
  shown: T[];
  /** rows not shown yet */
  left: number;
  total: number;
  /** rows a page */
  page: number;
  more: () => void;
  all: () => void;
}

export interface Place { sig: string; len: number; n: number }

/** Whether a list is the one the reader was paging through, so its place is kept: the same first row (or, with no key,
 *  the same length) and no shorter. A list grown at its end (a server's own Show more) keeps its place; one narrowed
 * (a filter, a search) starts over at one page, even when its first row is the same (v0.3.127: an app's run list,
 * shown
 *  whole and then searched, stayed whole). */
export const samePlace = (st: Place, sig: string, len: number): boolean => st.sig === sig && len >= st.len;

/** `page` rows of `rows` at a time. A new list starts over at one page: with `keyOf`, a list whose first row is another
 *  or that is shorter (the same list grown at its end keeps its place); without, a list of another length. */
export function usePaged<T>(rows: T[], page = 25, keyOf?: (r: T) => string): Paged<T> {
  const sig = keyOf ? (rows.length ? keyOf(rows[0]) : "") : String(rows.length);
  const [st, setSt] = useState<Place>({ sig, len: rows.length, n: page });
  const n = samePlace(st, sig, rows.length) ? st.n : page;
  const shown = rows.length > n ? rows.slice(0, n) : rows;
  return {
    shown, left: rows.length - shown.length, total: rows.length, page,
    more: () => setSt({ sig, len: rows.length, n: Math.min(rows.length, n + page) }),
    all: () => setSt({ sig, len: rows.length, n: rows.length }),
  };
}
