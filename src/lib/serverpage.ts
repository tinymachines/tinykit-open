// A list too long to hold, read from the server a page at a time: the page and the sort are kept in the address
// (?page=7&sort=-mag), so a reload or a shared link opens on the same page in the same order, and the back button
// goes back a page. components/Table takes it as `server` (the column heads become sort buttons, and components/Pages
// is the line under it: Previous, Page 7 of 445, Next, a jump to a page, the count).
//
//   const p = useServerPage("/api/v1/slots?kind=eq", { per: 25, sort: "-time" });
//   <Table server={p} cols={[{ key: "time", head: "When", sort: true, cell: ... }, ...]} rowKey={(r) => r.id} unit={["quake", "quakes"]} />
//
// The source is an address on the app's own host, asked for with page, per and sort added to its query, that answers
// { rows: [...], total: n } (or anything `read` turns into that); or a function (q, signal) => { rows, total }, named by
// `key` so the hook knows when it is another list. Only the page asked for is held.
import { useEffect, useRef, useState } from "react";
import { navigate, useSearch, withQuery } from "./router";

export interface ServerQuery {
  /** from 1 */
  page: number;
  per: number;
  /** a column's sort key, or "" for the server's own order */
  sort: string;
  dir: "asc" | "desc";
}
export interface ServerAnswer<T> { rows: T[]; total: number }
export type ServerSource<T> = string | ((q: ServerQuery, signal: AbortSignal) => Promise<ServerAnswer<T>>);

export interface ServerPage<T> {
  /** the rows of the page shown (the last page's while the next is read) */
  rows: T[];
  /** every row the server has, and the pages they make (at least 1) */
  total: number;
  pages: number;
  page: number;
  per: number;
  sort: string;
  dir: "asc" | "desc";
  /** a page is being read */
  busy: boolean;
  /** the last read failed: why, in the server's words or the network's */
  error: string | null;
  /** read before: false until the first page has come */
  read: boolean;
  /** go to page n (held to 1 .. pages) */
  go: (n: number) => void;
  /** sort by a column's key: the same key again turns the order round */
  sortBy: (key: string) => void;
  /** read the page again (after a failure) */
  again: () => void;
  /** the page of this list that holds the first row so, null where none is; only for a list held whole
   *  (lib/heldpage): a server is not asked for the page a row is on */
  holding?: (is: (row: T) => boolean) => ServerPage<T> | null;
}

/** "-mag" is mag, high to low; "mag" low to high; "" the server's own order */
export function parseSort(v: string | null, fallback = ""): { sort: string; dir: "asc" | "desc" } {
  const s = (v ?? fallback).trim();
  if (!/^-?[A-Za-z0-9_.]{0,60}$/.test(s)) return parseSort(fallback);
  return s.startsWith("-") ? { sort: s.slice(1), dir: "desc" } : { sort: s, dir: "asc" };
}
export const sortParam = (sort: string, dir: "asc" | "desc") => (sort ? `${dir === "desc" ? "-" : ""}${sort}` : "");

/** a page number from the address: a whole number from 1, else 1 */
export function parsePage(v: string | null): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/** pages for a total (at least one, so an empty list is "page 1 of 1") */
export const pagesOf = (total: number, per: number) => Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, per)));

/** the source's address with this page's query added (its own query kept) */
export function pageAddress(source: string, q: ServerQuery): string {
  return withQuery({ page: q.page, per: q.per, sort: sortParam(q.sort, q.dir) || null }, source);
}

export function useServerPage<T>(source: ServerSource<T>, { per = 25, param = "page", sortKey = "sort", sort: fallbackSort = "", key, read }: {
  per?: number;
  /** the address's key for the page ("page"), and for the sort ("sort"): two lists on one page name their own */
  param?: string;
  sortKey?: string;
  /** the order before the reader picks one: "-time" */
  sort?: string;
  /** names a function source, so another list (a filter changed) starts over at page 1 */
  key?: string;
  /** the server's answer as { rows, total } where it says them otherwise */
  read?: (json: unknown) => ServerAnswer<T>;
} = {}): ServerPage<T> {
  const search = useSearch();
  const page = parsePage(search.get(param));
  const { sort, dir } = parseSort(search.get(sortKey), fallbackSort);
  const id = typeof source === "string" ? source : key ?? "";
  const [got, setGot] = useState<{ id: string; rows: T[]; total: number; read: boolean }>({ id, rows: [], total: 0, read: false });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const src = useRef(source); src.current = source;
  const rd = useRef(read); rd.current = read;
  // another list (its address or key changed) goes back to page 1
  const was = useRef(id);
  useEffect(() => {
    if (was.current === id) return;
    was.current = id;
    if (page !== 1) navigate(withQuery({ [param]: null }), { replace: true, scroll: false });
  }, [id, page, param]);
  useEffect(() => {
    const ac = new AbortController();
    const q: ServerQuery = { page, per, sort, dir };
    setBusy(true);
    const s = src.current;
    const ask: Promise<ServerAnswer<T>> = typeof s === "string"
      ? fetch(pageAddress(s, q), { signal: ac.signal, credentials: "include" }).then(async (r) => {
        if (!r.ok) throw new Error(`${r.status}${r.statusText ? ` ${r.statusText}` : ""}`);
        const j: unknown = await r.json();
        return rd.current ? rd.current(j) : (j as ServerAnswer<T>);
      })
      : s(q, ac.signal);
    ask.then((a) => {
      if (ac.signal.aborted) return;
      if (!a || !Array.isArray(a.rows) || !Number.isFinite(a.total)) throw new Error("the answer has no rows and total");
      setGot({ id, rows: a.rows, total: a.total, read: true });
      setError(null);
      setBusy(false);
      // past the last page (the list shrank, or an address typed by hand): the last page
      const last = pagesOf(a.total, per);
      if (page > last) navigate(withQuery({ [param]: last === 1 ? null : last }), { replace: true, scroll: false });
    }).catch((e: unknown) => {
      if (ac.signal.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    });
    return () => ac.abort();
  }, [id, page, per, sort, dir, param, tries]);
  const same = got.id === id;
  const total = same ? got.total : 0;
  const pages = pagesOf(total, per);
  return {
    rows: same ? got.rows : [], total, pages, page, per, sort, dir, busy, error, read: same && got.read,
    go: (n: number) => {
      const to = Math.min(Math.max(1, Math.round(n)), pages);
      if (to !== page) navigate(withQuery({ [param]: to === 1 ? null : to }), { scroll: false });
    },
    sortBy: (k: string) => {
      const next = k === sort ? (dir === "asc" ? "desc" : "asc") : "asc";
      navigate(withQuery({ [sortKey]: sortParam(k, next) || null, [param]: null }), { replace: true, scroll: false });
    },
    again: () => setTries((x) => x + 1),
  };
}
