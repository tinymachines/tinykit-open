// A page file's api source at run time (the app language, docs/app-language.md "data"): a GET of an address on the
// app's own host, read when the page opens and again when a value in its address changes, and the states a reader
// meets while it is read, which the kit draws (components/ApiLine) and no page writes.
//
//   reading    asked, no answer yet
//   slow       still no answer after SLOW_MS: the line says it is taking longer than usual
//   answered   the answer is here, and it is data (JSON)
//   failed     no answer, an answer that is not data, or one the server refused: the line says why, with Try again
//   limited    429: the server said to wait. The line counts the seconds down (Retry-After, held to 1 s .. 5 min, 10 s
//              when the server names none) and the read is made again by itself when they are up
//
// What a reader is shown meanwhile is `data`: the answer; until the first one, the source's snapshot where the page
// file gives one; and while another address of the same source is read (the next page of a list), the last answer.
// `has` says there is something to draw, `fresh` that it is this address's own answer.
//
// What it will not do, whatever a page file or a value says: ask another host, or ask with anything but GET. The
// address is made by `apiAddress` from the page file's own words and from values, each value written as ONE part of
// the path (encodeURIComponent), so a value adds no part, no query, no scheme and no host of its own. A value that is
// empty, "." or ".." would change which path is asked (a browser drops a part for ".."), so then nothing is asked at
// all. `mayRead` holds the finished address once more before the request: from "/", not "//", no backslash, no
// control character, and the same origin as the page once the browser has read it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mayRead, retryAfter, RETRY_MAX_S } from "./apiaddress";
import { EVERY_LEAST, FEED_KEEP, FEED_KEEP_MOST, FEED_MAX, PING_LEAST, PING_MOST, pingWord } from "./feedrule";
export { EVERY_LEAST, FEED_KEEP, FEED_KEEP_MOST, FEED_MAX };
import { langOf } from "./copy";
import type { Holdable } from "./feedhold";
import { useHeldRows } from "./heldrows";
import { asStep, list, num, pointer, text } from "./pagerun";
import { pagesOf, parseSort, sortParam, type ServerPage } from "./serverpage";
import { useWho, useWhoId, type Who } from "./members";
import { useRefresh } from "./refresh";

/** the least between two reads a nudge brings */
export const NUDGE_LEAST_MS = 2000;
export const SLOW_MS = 4000, TIMEOUT_MS = 30000;

// Two states in which nothing is asked, and nothing is said either:
//   waiting    its address rests on another source's answer, which is not here yet (the keys a roster sorts by, the
//              kind its own condition reads). That source has its own line. A waiting source said
//              "Reading" itself, and went on saying it for ever when the source it waited on had failed.
//   off        its own condition (`when`) is not so: a held kind's roster, a placeless kind's pins. Nothing that
//              reads it is drawn.
export type ReadState = "reading" | "slow" | "answered" | "failed" | "limited" | "waiting" | "off";
/** why a read failed: the server's status, no answer, none in time, an answer that is not data, an address not to ask */
export interface Why { code: "status" | "network" | "timeout" | "shape" | "address" | "list" | "map" | "missing" | "none" | "limited"; status?: number }
export interface ApiRead {
  state: ReadState;
  /** what to draw: the answer, the snapshot until one comes, the last answer while another address is read */
  data: unknown;
  /** there is something to draw */
  has: boolean;
  /** `data` is this address's own answer */
  fresh: boolean;
  /** failed: why */
  why: Why | null;
  /** answered, and the list the page reads from it holds no rows: the kit's line says so where the page
   *  has no words of its own for it, so a page is never left blank */
  empty: boolean;
  /** limited: whole seconds until it is asked again */
  retryIn: number;
  /** limited: the whole wait, which does not change while it is counted down */
  retryOf?: number;
  /** ask again now (after a failure; and on a pull, for a page file that says refresh) */
  again: () => void;
  /** when the page last read this record's answer ("$read.name"), an ISO moment: every read that answered,
   *  the same answer again too where the page says when; kept while the next is read */
  read?: string;
  /** the address whose answer `data` is; none for a snapshot */
  from?: string;
  /** the reader is given English and reads another language (`useApiIn`) */
  fell?: boolean;
}

export { apiAddress, mayRead, pagedQuery, pathPart, retryAfter, sortSent, RETRY_DEFAULT_S, RETRY_MAX_S } from "./apiaddress";

export type Asked = { ok: true; data: unknown } | { ok: false; why: Why; retry?: number };
/** One read: a GET of `address` on `origin`, and what came of it. It never throws. */
export async function ask(address: string, origin: string, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<Asked> {
  if (!mayRead(address, origin)) return { ok: false, why: { code: "address" } };
  let r: Response;
  try { r = await fetcher(address, { method: "GET", credentials: "same-origin", redirect: "error", headers: { Accept: "application/json" }, signal }); }
  catch { return { ok: false, why: { code: signal.aborted ? "timeout" : "network" } }; }
  if (r.status === 429) return { ok: false, why: { code: "status", status: 429 }, retry: retryAfter(r.headers.get("Retry-After")) };
  if (!r.ok) return { ok: false, why: { code: "status", status: r.status } };
  try { return { ok: true, data: await r.json() as unknown }; } catch { return { ok: false, why: { code: signal.aborted ? "timeout" : "shape" } }; }
}

/** What the page reads an answer as: a list at a pointer ("" for the answer itself), or a map. An answer
 *  that is JSON and not that (a map of an error's words where rows were read, a list where fields were) is a failure
 *  said as one, where it used to draw nothing. */
export interface Reads { list?: string; map?: boolean;
  /** lists the page reads inside a source read as a map, by their pointers: one that is there and is no
   *  list is a failure; they may be empty or missing, which `noRows` tells */
  lists?: readonly string[];
  /** what the answer must hold (a page file's `must:`), by pointers from what the source gives: `has`, there
   *  and not null (an empty list is there); `rows`, a list with at least one row, where none means the server is down */
  must?: { has?: readonly string[]; rows?: readonly string[] } }
/** an answer held to what the page reads it as: "ok", "empty" (the list holds no rows), or what it is not */
export function fits(answer: unknown, at: string | undefined, reads: Reads): "ok" | "empty" | "list" | "map" | "missing" | "none" {
  const v = at ? pointer(answer, at) : answer;
  for (const ptr of reads.must?.has ?? []) if ((ptr ? pointer(v, ptr) : v) == null) return "missing";
  for (const ptr of reads.must?.rows ?? []) { const l = ptr ? pointer(v, ptr) : v; if (!Array.isArray(l)) return "list"; if (!l.length) return "none"; }
  if (reads.list !== undefined) { const l = reads.list ? pointer(v, reads.list) : v; if (!Array.isArray(l)) return "list"; if (!l.length) return "empty"; }
  if (reads.map && (v === null || typeof v !== "object" || Array.isArray(v))) return "map";
  for (const ptr of reads.lists ?? []) { const l = pointer(v, ptr); if (l != null && !Array.isArray(l)) return "list"; }
  return "ok";
}

/** Whether none of these lists inside a read's data holds a row: each empty, or not there. A page that
 *  reads only lists from a source and gets none drew five empty widgets and no word; the kit's line says it now, and
 *  a widget whose own lists are all empty is not drawn. False until the answer is here. */
export function noRows(read: ApiRead, lists: readonly string[]): boolean {
  if (read.state !== "answered" || !read.fresh || !lists.length) return false;
  return lists.every((ptr) => { const l = pointer(read.data, ptr); return l == null || (Array.isArray(l) && l.length === 0); });
}

/** A server that goes on answering 429: the wait it names, twice as long each time, and after `LIMIT_TRIES`
 *  waits no more: the read has failed and Try again is the reader's to press. A server that always answered 429 was
 *  asked once a second for as long as the page was open. `n` is which 429 in a row this is, from 1; null: stop. */
export const LIMIT_TRIES = 5;
export const limitWait = (retry: number, n: number): number | null => (n > LIMIT_TRIES ? null : Math.min(RETRY_MAX_S, retry * 2 ** (n - 1)));

interface Held { address: string | null; state: ReadState; answer: unknown; answered: boolean; own: boolean; why: Why | null; until: number; wait?: number;
  /** the address `answer` came from */
  from?: string;
  /** when the answer was read: ms, 0 before any */
  at?: number;
  /** the record `answer` is of: its address without the query */
  of: string }
/** Which record an address is of: its path, and the query's values that name one (`names`: the compiler gives
 *  those that come from the page's own address). The rest of a query narrows, orders or
 *  pages the same thing, so what was read stays while the next is read; another record's answer is never drawn under this
 *  one's address. */
export const recordOf = (address: string, names: readonly string[] = []): string => {
  const [path, query] = address.split("?");
  if (!names.length) return path!;
  const said = new URLSearchParams(query);
  return JSON.stringify([path, ...names.map((n) => said.getAll(n))]);
};

/** An api source, read. `address`: from `apiAddress`; null asks nothing and is a failure said as one; undefined
 * is an address that waits on another source's answer, and asks nothing until it is known; false
 * is a source whose own condition is not so, which is not asked at all. */
/** When a source read again on a timer is next due, in ms from `now`: `every` seconds after its last read
 *  ended, at once where that has passed, and never (null) while the page is hidden or the browser is offline. */
/** What a read asks, by who is reading (lib/members): a members-only source asks nothing until the account
 *  has answered, and nothing while nobody is signed in, which is `out`: a read that failed with 401, asked of nobody.
 *  `who` is "" for a source open to everyone, which is asked as it always was. */
export function gate<T extends string | null | undefined | false>(asked: T, who: Who | ""): { address: T | undefined; out: boolean } {
  const waits = (who === "wait" || who === "out") && typeof asked === "string";
  return { address: waits ? undefined : asked, out: who === "out" && typeof asked === "string" };
}
/** Whether a members-only page shows the sign-in notice, by who is reading and what its reads came to */
export const membersOut = (who: Who | "", reads: readonly ApiRead[]): boolean => who === "out" || reads.some(signedOut);
export function nextRead(lastDone: number, every: number, now: number, shown: boolean, online: boolean): number | null {
  if (!shown || !online) return null;
  return Math.max(0, lastDone + Math.max(EVERY_LEAST, every) * 1000 - now);
}
export function useApi(asked: string | null | undefined | false, { snapshot, at, list: asList, map: asMap, lists, must, every, within, names, members, stamp, nudge }: { snapshot?: unknown; at?: string;
  /** the page says when it read this source ("$read.name"): a re-read on a timer that brings the same answer
   *  again is stamped too, so "Read 3 minutes ago" stays true (it is drawn again; nothing else on the page changes) */
  stamp?: boolean;
  /** members only (lib/members): nothing is asked until the account has answered, nor while nobody is signed
   *  in, which is then a read that failed with 401 without a word sent; read again when who is signed in changes */
  members?: boolean;
  /** read again as soon as the app's server sends the mesh a message of one of these kinds; only with
   *  `every`, and only while someone is signed in */
  nudge?: readonly string[];
  /** the keys of the query that say which record this is: see recordOf */
  names?: readonly string[];
  /** read again every so many seconds while the page is shown: see the lines on it below */
  every?: number;
  /** how many seconds an answer may take; TIMEOUT_MS unless said */
  within?: number } & Reads = {}): ApiRead {
  const whoId = useWhoId(!!members), { address, out } = gate(asked, useWho(!!members));
  const held = must ? JSON.stringify(must) : "", longest = within ? within * 1000 : TIMEOUT_MS, limits = useRef<{ address: string; n: number }>({ address: "", n: 0 });
  const kinds = (nudge ?? []).join("\u0000");
  const which = (names ?? []).join("\u0000"), record = typeof address === "string" ? recordOf(address, which ? which.split("\u0000") : []) : null;
  const inside = (lists ?? []).join("\u0000");   // the lists by what they say, so a new array of the same pointers is the same read
  const [h, setH] = useState<Held>({ address: address || null, state: address === null ? "failed" : address === false ? "off" : address === undefined ? "waiting" : "reading", answer: undefined, answered: false, own: false, why: address === null ? { code: "address" } : null, until: 0, of: "" });
  const [tries, setTries] = useState(0);
  const [, tick] = useState(0);
  const last = useRef<{ answer: unknown; answered: boolean; of: string; at?: number; from?: string }>({ answer: undefined, answered: false, of: "" });
  useEffect(() => {
    // what it waits for is gone, so another record is on the way: what was read from the last one goes with it
    if (address === undefined) last.current = { answer: undefined, answered: false, of: "" };
    if (address === undefined || address === false) { setH({ address: null, state: address === false ? "off" : "waiting", ...last.current, own: false, why: null, until: 0 }); return; }
    if (address === null) { setH({ address, state: "failed", ...last.current, own: false, why: { code: "address" }, until: 0 }); return; }
    const ac = new AbortController(), of = record!;
    let done = false;
    setH({ address, state: "reading", ...last.current, own: false, why: null, until: 0 });
    const slow = setTimeout(() => { if (!done) setH((x) => (x.address === address && x.state === "reading" ? { ...x, state: "slow" } : x)); }, SLOW_MS);
    const late = setTimeout(() => ac.abort(), longest);
    const judged = (a: unknown) => fits(a, at, { list: asList, map: asMap, lists: inside ? inside.split("\u0000") : [], must: held ? JSON.parse(held) as Reads["must"] : undefined });
    let again: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined;
    // Read again on a timer (a page file's `every:`). The next read is due `every` seconds after the last one ENDED, so a
    // slow read is never started again on top of itself. Nothing is read while the page is hidden or the browser is
    // offline; on coming back a read that is overdue is made at once. A re-read is quiet: the page keeps what it shows,
    // its focus and its scroll, and the kit's line says nothing, so a screen reader is told of no refresh, only of a
    // change of state (a re-read that failed, and the next that worked).
    let lastDone = 0, timer: ReturnType<typeof setTimeout> | undefined, inflight = true, told = false, ac2: AbortController | undefined;   // (the first read is in flight from the start; `told`: its 429 named a wait, and nothing is asked before that)
    const shown = () => typeof document === "undefined" || document.visibilityState === "visible", online = () => typeof navigator === "undefined" || navigator.onLine !== false;
    const due = () => {
      if (!every || stopped || told) return;
      if (timer) { clearTimeout(timer); timer = undefined; }
      const wait = nudged ? (shown() && online() ? Math.max(0, lastDone + NUDGE_LEAST_MS - Date.now()) : null) : nextRead(lastDone, every, Date.now(), shown(), online());
      if (wait !== null && !inflight) timer = setTimeout(refresh, wait);
    };
    const refresh = () => {
      if (stopped || !shown() || !online()) return;   // (never two at once: due() starts none while one is out)
      inflight = true; nudged = false; ac2 = new AbortController();
      const late2 = setTimeout(() => ac2?.abort(), longest);
      void ask(address, location.origin, ac2.signal).then((a) => {
        clearTimeout(late2); inflight = false; lastDone = Date.now();
        if (stopped) return;
        if (a.ok) {
          const fit = judged(a.data);
          if (fit !== "ok" && fit !== "empty") setH((x) => (x.address === address ? { ...x, state: "failed", own: false, why: { code: fit } } : x));
          // the same answer again changes nothing on the page; a new one is put in its place
          else { const same = last.current.answered && JSON.stringify(last.current.answer) === JSON.stringify(a.data); last.current = { answer: same ? last.current.answer : a.data, answered: true, of, from: address, at: Date.now() }; limits.current = { address, n: 0 }; setH((x) => (x.address !== address ? x : same && x.state === "answered" && x.own && !stamp ? x : { address, state: "answered", ...last.current, own: true, why: null, until: 0 })); }
        } else if (!a.retry) setH((x) => (x.address === address ? { ...x, state: "failed", own: false, why: a.why } : x));
        // told to wait (429): the next read is no sooner than the server said, each wait twice the last, and after five it is
        // the reader's to ask again, as on a page that reads once (a timer asked on for ever)
        if (!a.ok && a.retry) {
          const wait = limited(a.retry);
          if (wait === null) { setH((x) => (x.address === address ? { ...x, state: "failed", own: false, why: { code: "limited" } } : x)); return; }
          lastDone = Date.now() + Math.max(0, wait - every!) * 1000;
        }
        due();
      });
    };
    // how long to wait after this 429, the count of them kept; null: no more, until the reader asks
    const limited = (retry: number): number | null => {
      const n = limits.current.address === address ? limits.current.n + 1 : 1, wait = limitWait(retry, n);
      limits.current = { address, n }; told = told || wait === null;
      return wait;
    };
    const back = () => due();
    const unride: (() => void)[] = []; let nudged = false;
    if (every && typeof document !== "undefined") { document.addEventListener("visibilitychange", back); addEventListener("online", back); addEventListener("offline", back); addEventListener("pageshow", back); }
    void ask(address, location.origin, ac.signal).then((a) => {
      done = true; clearTimeout(slow); clearTimeout(late);
      lastDone = Date.now(); inflight = false; if (a.ok || !a.retry) due();
      if (stopped) return;
      if (a.ok) {
        // an answer that is data, and not what the page reads it as: a failure, with what was shown before kept
        const fit = judged(a.data);
        limits.current = { address, n: 0 };
        if (fit !== "ok" && fit !== "empty") { setH({ address, state: "failed", ...last.current, own: false, why: { code: fit }, until: 0 }); return; }
        last.current = { answer: a.data, answered: true, of, from: address, at: Date.now() }; setH({ address, state: "answered", ...last.current, own: true, why: null, until: 0 }); return;
      }
      if (a.retry) {
        const wait = limited(a.retry);
        told = true;   // (nothing is asked before the wait is over, and nothing at all once it has given up)
        if (wait === null) { setH({ address, state: "failed", ...last.current, own: false, why: { code: "limited" }, until: 0 }); return; }
        setH({ address, state: "limited", ...last.current, own: false, why: a.why, until: Date.now() + wait * 1000, wait });
        beat = setInterval(() => tick((n) => n + 1), 1000);
        again = setTimeout(() => setTries((x) => x + 1), wait * 1000);
        return;
      }
      setH({ address, state: "failed", ...last.current, own: false, why: a.why, until: 0 });
    });
    let stopped = false;
    return () => {
      stopped = true; done = true; clearTimeout(slow); clearTimeout(late); if (again) clearTimeout(again); if (beat) clearInterval(beat); ac.abort();
      if (timer) clearTimeout(timer); ac2?.abort(); for (const f of unride) f();
      if (every && typeof document !== "undefined") { document.removeEventListener("visibilitychange", back); removeEventListener("online", back); removeEventListener("offline", back); removeEventListener("pageshow", back); }
    };
  }, [address, record, tries, at, asList, asMap, inside, held, every, longest, whoId, stamp, kinds]);
  // the address has changed and the effect has not run yet: this address is being read, whatever the last one came to
  const now: Held = address === undefined || address === false ? { ...h, state: address === false ? "off" : "waiting", own: false, why: null } : h.address === address ? h : { ...h, state: address === null ? "failed" : "reading", own: false, why: address === null ? { code: "address" } : null };
  // what was read is this record's or it is not shown; an address with a part still to come is of no record yet
  // (another's answer stood under it)
  const mine = now.answered && record !== null && now.of === record, shown = mine ? now.answer : snapshot;
  // nobody is signed in, and the source is members only: a read that failed with 401, asked of nobody
  if (out) return { state: "failed", data: undefined, has: false, fresh: false, why: { code: "status", status: 401 }, empty: false, retryIn: 0, again: () => {} };
  return {
    // a source that is off has nothing to draw, whatever it answered before its condition changed
    state: now.state, data: now.state === "off" ? undefined : at ? pointer(shown, at) : shown, has: now.state !== "off" && (mine || snapshot !== undefined), fresh: now.own && now.state === "answered", why: now.why,
    empty: now.state === "answered" && now.own && fits(now.answer, at, { list: asList }) === "empty",
    retryIn: now.state === "limited" ? Math.max(0, Math.ceil((now.until - Date.now()) / 1000)) : 0,
    ...(now.state === "limited" && now.wait ? { retryOf: now.wait } : {}),
    ...(mine && now.from ? { from: now.from } : {}),
    ...(mine && now.at ? { read: new Date(now.at).toISOString() } : {}),
    again: () => { limits.current = { address: "", n: 0 }; setTries((n) => n + 1); },
  };
}

/** An api source in the reader's language (a page file's `lang:`). `asked` makes the address for a language: the
 *  reader's where the API answers in it (`has`), else English. One the API has not got in the reader's language yet, a
 *  404, is asked for in English instead; `fell` is that the reader is given English and reads another language, which the
 *  page says once at its top (components/LangLine). Any other failure is a failure, and is said as one. */
export function useApiIn(asked: (lang: string) => string | null | undefined | false, has: readonly string[], opts: Parameters<typeof useApi>[1] = {}): ApiRead {
  const { lang, fell } = langOf(has);
  const own = useApi(asked(lang), opts), none = lang !== "en" && notFound(own);
  const english = useApi(none ? asked("en") : false, opts);
  return none ? { ...english, fell: english.has } : { ...own, fell: fell && own.has };
}

/** A pull at the top of a page file that says `refresh: true`: its api sources are read again, as a hand
 *  page that hands its reads' reload to useRefresh (lib/refresh) has them read again; without it a pull loads the
 *  page again whole. What was read stays shown while the next is read. */
export function usePull(reads: readonly ApiRead[]): void {
  useRefresh(() => { for (const r of reads) r.again(); });
}

/** A paged source as the kit's server-paged table takes it (components/Table `server`): the page's rows and the total
 *  from the answer, the page and the order from the page's state, and what a press sets. The states of the read are
 *  the kit's line's to say (components/ApiLine), so the table is given no error of its own. */
export function apiPage<T = unknown>(read: ApiRead, { rows, total, per, page, sort, onPage, onSort }: {
  /** pointers into the answer */
  rows: string; total: string;
  per: number; page: unknown; sort: unknown;
  onPage: (page: number) => void;
  onSort: (sort: string) => void;
}): ServerPage<T> {
  const got = list(pointer(read.data, rows)) as T[];
  const all = Math.max(0, Math.floor(num(pointer(read.data, total), got.length)));
  const size = Math.max(1, Math.floor(per)), pages = pagesOf(all, size), at = Math.max(1, Math.floor(num(page, 1)));
  const { sort: key, dir } = parseSort(text(sort));
  return {
    rows: got, total: all, pages, page: at, per: size, sort: key, dir, busy: read.state === "reading" || read.state === "slow", error: null, read: read.has,
    go: (n: number) => { const to = Math.min(Math.max(1, Math.round(n)), pages); if (to !== at) onPage(to); },
    // a press on a head is a step a reader can go back from (the order is words in the address, and words changed
    // replaced the step, as typing in a filter does, so Back from a sorted list skipped the list)
    sortBy: (k: string) => asStep(() => onSort(sortParam(k, k === key && dir === "asc" ? "desc" : "asc"))),
    again: read.again,
  };
}

/** A source that answered 404: for one whose address carries a parameter of the page's path, there is no
 *  such thing, and the page is Not here. */
export const notFound = (r: ApiRead): boolean => r.state === "failed" && r.why?.code === "status" && r.why.status === 404;

/** A read that a reader must sign in for: it answered 401, or nobody is signed in and it is members only */
export const signedOut = (r: ApiRead): boolean => r.state === "failed" && r.why?.code === "status" && r.why.status === 401;
/** A read the server refused to the reader who is signed in: it answered 403 */
export const refused = (r: ApiRead): boolean => r.state === "failed" && r.why?.code === "status" && r.why.status === 403;
/** Whether a members-only page (a page file's `members:`) shows the sign-in notice in place of its layout:
 *  the account has answered that nobody is signed in, or one of its reads answered 401 */
export function useMembersOut(reads: readonly ApiRead[]): boolean {
  return membersOut(useWho(true), reads);
}

/** Whether a column's head is a sort button: where the answer names the keys it sorts by, only one of those. */
export const canSort = (sortable: unknown, key: string): boolean => list(sortable).map(text).includes(key);


// --------------------------------------------------------------------------------------------------------------- A
// feed: a source over a websocket on the app's own host, for a page file's `feed:`.
//
// The page listens. The one thing it may send is a keep-alive, a fixed word the page file wrote, on a timer (`ping`):
// some servers hang up on a line that says nothing. Each message is held to what the page file says it must be (JSON,
// a record, with the fields it needs, and no longer than FEED_MAX characters); one that is not is dropped and counted,
// never drawn. A message that is well made and not the page's (`only`: a welcome, a pong, another kind of event) is
// passed over without a count. The list is the last `keep` of them, the newest first. A line that drops is tried again after 1 s,
// then 2, 4, up to 30, each a little early or late so that many pages do not all return at once; and at once when the
// page is shown again or the browser comes back online. While a reader's pointer or focus is in the list, new items
// wait behind a line that says how many there are, so nothing moves under a hand.
// ---------------------------------------------------------------------------------------------------------------


/** which messages are the page's (a feed's `only`): for each field, the values it may have */
export type FeedOnly = Readonly<Record<string, readonly (string | number | boolean)[]>>;
/** One message as the page may draw it; null: dropped (and counted); false: well made and not the page's (passed
 *  over, not counted). It is JSON that is a record, no longer than `max` characters, with something said in each
 *  field of `needs`. */
export function feedAccept(text: unknown, needs: readonly string[] = [], max: number = FEED_MAX, only?: FeedOnly): Record<string, unknown> | null | false {
  if (typeof text !== "string" || text.length > max) return null;
  let v: unknown;
  try { v = JSON.parse(text); } catch { return null; }
  return feedRow(v, needs, only);
}
/** a row of a feed's first list, held the same way a message is */
export function feedRow(v: unknown, needs: readonly string[] = [], only?: FeedOnly): Record<string, unknown> | null | false {
  if (v == null || typeof v !== "object" || Array.isArray(v)) return null;
  const rec = v as Record<string, unknown>;
  // not the page's: a field of `only` that is not one of the values written for it (the value itself, not its words)
  if (only) for (const k of Object.keys(only)) if (!only[k]!.some((x) => x === rec[k])) return false;
  for (const k of needs) { if (!Object.prototype.hasOwnProperty.call(rec, k)) return null; const x = rec[k]; if (x == null || (typeof x === "string" && x.trim() === "")) return null; }
  return rec;
}
/** How long to wait before the next try, in ms: 1 s after the first drop, doubling to 30 s, each from four fifths to
 *  six fifths of that (`rand` is 0 to 1), so pages that dropped together do not all return together. */
export function feedBackoff(tries: number, rand: number = Math.random()): number {
  const base = Math.min(30_000, 1000 * 2 ** Math.max(0, Math.min(10, Math.floor(tries))));
  return Math.round(base * (0.8 + 0.4 * Math.min(1, Math.max(0, rand))));
}
/** What tells one item of a feed from another: the first entry that the item has, an entry being a field or
 *  several fields together. Null: it has none of them. */
export type FeedKeys = readonly (string | readonly string[])[];
export function feedId(x: unknown, keys: FeedKeys): string | null {
  if (x == null || typeof x !== "object") return null;
  const rec = x as Record<string, unknown>;
  for (const [i, k] of keys.entries()) {
    const vals = (typeof k === "string" ? [k] : k).map((f) => rec[f]);
    if (vals.every((v) => (typeof v === "string" && v !== "") || typeof v === "number")) return `${i} ${JSON.stringify(vals.map(String))}`;
  }
  return null;
}
/** an item's time from a field: an ISO time, or seconds or milliseconds since 1970; null when it is neither */
export function feedTime(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? (Math.abs(v) < 1e11 ? v * 1000 : v) : null;
  const t = typeof v === "string" && /^\d{4}-\d\d/.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
}
/** The newest first, by a field that holds a time. An item with no time in it stays by the one it follows. */
export function feedOrder(items: readonly unknown[], time?: string): unknown[] {
  if (!time) return [...items];
  let last = Infinity;
  return items.map((x) => { last = feedTime((x as Record<string, unknown> | null)?.[time]) ?? last; return { x, t: last }; }).sort((a, b) => (a.t === b.t ? 0 : b.t - a.t)).map((y) => y.x);
}
/** The list with newer items put before it: the newest first, `keep` at most; an item whose `key` an earlier one
 *  already has is left out, so one event sent twice is drawn once. */
export function feedMerge(have: readonly unknown[], newer: readonly unknown[], keep: number, key?: string | FeedKeys, time?: string): unknown[] {
  // the one that came last is kept, and then the list is ordered: an event corrected to an earlier time lost to what it
  // corrected
  const out: unknown[] = [], seen = new Set<string>(), most = Math.max(1, Math.min(FEED_KEEP_MOST, Math.floor(Number(keep)) || 1)), keys = typeof key === "string" ? [key] : key;
  for (const x of [...newer, ...have]) {
    const k = keys ? feedId(x, keys) : null;
    if (k !== null) { if (seen.has(k)) continue; seen.add(k); }
    out.push(x);
  }
  return feedOrder(out, time).slice(0, most);
}
/** The rows of a first list that the page does not have yet, each once: what came while the line was down.
 *  A row with none of the keys is told by all it says. */
export function feedMissed(have: readonly unknown[], rows: readonly unknown[], keys: FeedKeys = []): unknown[] {
  const id = (x: unknown) => feedId(x, keys) ?? JSON.stringify(x), seen = new Set(have.map(id));
  return rows.filter((x) => { const k = id(x); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** What the page has, each item that the server now says otherwise put right: an event corrected while the
 *  line was down kept its old words. `newer`: items that came since the line opened, which stay as they are. */
export function feedCorrect(have: readonly unknown[], rows: readonly unknown[], keys: FeedKeys, newer: (x: unknown) => boolean = () => false): unknown[] {
  const now = new Map<string, unknown>();
  for (const r of rows) { const k = feedId(r, keys); if (k !== null && !now.has(k)) now.set(k, r); }
  return have.map((x) => { const k = feedId(x, keys); return k !== null && now.has(k) && !newer(x) ? now.get(k) : x; });
}
/** what a field says, to be held against the same field of another version of the item: a moment is one moment however
 *  it is written */
const fieldSays = (v: unknown): string => JSON.stringify(typeof v === "string" ? feedTime(v) ?? v : v) ?? "";
/** The fields that two versions of one item both have and say otherwise. A message and the list's row of the
 *  same event need not have the same fields, and a moment other than the feed's own `time` (when it was sent, when it
 *  was stored) is no news of the event. */
export function feedDiffers(a: unknown, b: unknown, time?: string): string[] {
  const x = (a ?? {}) as Record<string, unknown>, y = (b ?? {}) as Record<string, unknown>;
  return Object.keys(x).filter((f) => Object.prototype.hasOwnProperty.call(y, f) && fieldSays(x[f]) !== fieldSays(y[f]) && (f === time || typeof x[f] !== "string" || feedTime(x[f]) === null));
}
/** Whether a list's row is an earlier version of what the page has: in the fields a live message changed, it
 *  says what the page had before that message. The list is behind the feed, and the page's own words stay. */
export function feedBehind(row: unknown, now: unknown, before: readonly unknown[], time?: string): boolean {
  const r = row as Record<string, unknown>;
  return before.some((old) => {
    const changed = feedDiffers(old, now, time).filter((f) => Object.prototype.hasOwnProperty.call(r, f));
    return changed.length > 0 && changed.every((f) => fieldSays(r[f]) === fieldSays((old as Record<string, unknown>)[f]));
  });
}
/** A feed's address: the path the page file wrote, on the page's own host, over the page's own kind of line (wss on
 *  https). Null for anything that is not a plain path of this site: no scheme, no host, no "..", no query. */
export function feedAddress(path: unknown, loc: { protocol: string; host: string }): string | null {
  if (typeof path !== "string" || !/^\/(?!\/)[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(path) || path.split("/").some((x) => x === "." || x === "..")) return null;
  return `${loc.protocol === "https:" ? "wss:" : "ws:"}//${loc.host}${path}`;
}

/** A feed's line: what the kit says of it (components/FeedLine). Two: `catching`, the line is open
 *  again and what came while it was down is being read; `partial`, it is open and that could not be read. */
export type FeedLineState = "connecting" | "live" | "retrying" | "catching" | "partial" | "offline";
/** how long a line must have stayed open for its next drop to be tried after a second again; how long a reader who has
 *  left the list has to reach the button before what waits is shown; how long the first list waits for the line */
export const FEED_STEADY_MS = 5000, FEED_LEAVE_MS = 2500, FEED_START_MS = 500;
/** how many earlier versions of one item are kept, to tell a list that is behind */
const FEED_BEFORE = 8;
/** An api source read again on a timer whose list keeps the reader's place (a page file's `hold:`): the
 *  read as it is, with its rows (at `rows`, "" for the data itself) held still while a reader is in a block that draws
 *  them. An answer from another address (a filter changed) is another list, and is shown at once. */
export function useHeldApi(read: ApiRead, { rows: at, key }: { rows: string; key: readonly string[] }): ApiRead & Holdable {
  const all = read.has ? (at ? pointer(read.data, at) : read.data) : undefined, list = Array.isArray(all) ? all as unknown[] : NO_ROWS;
  const held = useHeldRows(list, (r) => { const v = getOf(r, key); return typeof v === "string" || typeof v === "number" ? String(v) : ""; }, read.from);
  const data = useMemo(() => (list === NO_ROWS || held.rows === list ? read.data : putAt(read.data, at, held.rows)), [read.data, held.rows, at, list]);
  return { ...read, data, feed: held.feed };
}
const NO_ROWS: unknown[] = [];
const getOf = (v: unknown, path: readonly string[]): unknown => path.reduce<unknown>((x, k) => (x !== null && typeof x === "object" && Object.prototype.hasOwnProperty.call(x, k) ? (x as Record<string, unknown>)[k] : undefined), v);
/** a value with another in the place a pointer names; what is there stays as it was */
export function putAt(v: unknown, ptr: string, now: unknown): unknown {
  if (!ptr) return now;
  const [k, ...rest] = ptr.slice(1).split("/"), name = k!.replace(/~1/g, "/").replace(/~0/g, "~"), under = rest.length ? `/${rest.join("/")}` : "";
  if (Array.isArray(v)) return v.map((x, i) => (String(i) === name ? putAt(x, under, now) : x) as unknown);
  return v !== null && typeof v === "object" ? { ...v, [name]: putAt((v as Record<string, unknown>)[name], under, now) } : v;
}

/** A feed as a page reads it: a read whose data is the list, with what the kit's line and the list's holder need. */
export interface FeedRead extends ApiRead {
  feed: {
    line: FeedLineState;
    /** new items held back while a reader is in the list */
    pending: number;
    /** messages dropped: not JSON, not a record, lacking a field the page needs, or too long */
    dropped: number;
    /** show the held items now */
    show: () => void;
    /** a reader's pointer or focus came into the list (true) or left it (false) */
    hold: (on: boolean) => void;
    /** read the first list again, after it failed */
    again: () => void;
  };
}
/** A feed. `path` is a path on the app's own host; null draws an empty list and connects to nothing.
 *
 * The first list (`start`) is read when the line opens, and again each time it comes back: what was sent
 *  while it was down is in that list and nowhere else. Until it is here the line is not said to be live. */
export function useFeed(path: string | null, { keep = FEED_KEEP, needs, key, keys, time, start, rows, max = FEED_MAX, only, ping }: { keep?: number; needs?: readonly string[]; key?: string;
  /** what tells two messages apart, tried in order, an entry being a field or several together; in place of `key` */
  keys?: FeedKeys;
  /** the field that holds a message's time: the list is ordered by it, the newest first */
  time?: string;
  /** which messages are the page's; the rest are passed over without a count */
  only?: FeedOnly;
  /** a keep-alive: a fixed word sent every so many seconds while the line is open. The one thing a feed sends. */
  ping?: { say: string; every: number };
  /** an address on the app's own host read with a GET, to fill the list before the first message and after a drop */
  start?: string | null;
  /** where the first list is in that answer ("/events"); the answer itself when left out */
  rows?: string; max?: number } = {}): FeedRead {
  const wanted = (needs ?? []).join("\u0000"), sifted = only ? JSON.stringify(only) : "", say = ping && pingWord(ping.say) ? ping.say : "", beatEvery = say ? Math.min(PING_MOST, Math.max(PING_LEAST, Number(ping!.every) || PING_LEAST)) : 0;
  const told = JSON.stringify(keys ?? (key ? [key] : []));
  const s = useRef({ items: [] as unknown[], pending: [] as unknown[], bad: 0, badRows: 0, badShown: 0, holders: 0, started: !start, leaving: undefined as ReturnType<typeof setTimeout> | undefined, refill: () => {},
    /** what the list now says otherwise, by what tells an item, put right once no reader is in it (v0.3.291: kept from one
     *  reading of the list to the next, and counted with what waits) */
    right: new Map<string, unknown>(),
    /** what a live message put other words in place of, by the same */
    before: new Map<string, unknown[]>() });
  const [line, setLine] = useState<FeedLineState>("connecting");
  const [, redraw] = useState(0);
  // the same functions for the life of the page: what holds the list (lib/feedhold) lets go when one changes
  const flush = useCallback(() => {
    const x = s.current;
    if (x.leaving) { clearTimeout(x.leaving); x.leaving = undefined; }
    const by = JSON.parse(told) as FeedKeys;
    if (x.right.size) { x.items = feedOrder(feedCorrect(x.items, [...x.right.values()], by), time); x.right.clear(); }
    if (x.pending.length) { x.items = feedMerge(x.items, x.pending, keep, by, time); x.pending = []; }
    x.badShown = x.bad + x.badRows;
    redraw((n) => n + 1);
  }, [keep, told, time]);
  const hold = useCallback((on: boolean) => {
    const x = s.current;
    x.holders = Math.max(0, x.holders + (on ? 1 : -1));
    if (x.leaving) { clearTimeout(x.leaving); x.leaving = undefined; }
    // a reader who leaves the list may be on the way to the button that shows what waits: it is shown for them after a
    // while, not under their hand (it was shown as they left, and the button was gone before it was reached)
    if (x.holders === 0) x.leaving = setTimeout(flush, FEED_LEAVE_MS);
  }, [flush]);
  const again = useCallback(() => s.current.refill(), []);
  useEffect(() => {
    const x = s.current, need = wanted ? wanted.split("\u0000") : [], sift = sifted ? JSON.parse(sifted) as FeedOnly : undefined, by = JSON.parse(told) as FeedKeys;
    x.items = []; x.pending = []; x.right.clear(); x.before.clear(); x.bad = 0; x.badRows = 0; x.badShown = 0; x.started = !start;   // (not the holders: a reader in the list is still in it)
    const url = typeof location === "undefined" ? null : feedAddress(path, location);
    let stopped = false, ws: WebSocket | null = null, tries = 0, openedAt = 0, everOpen = false;
    let timer: ReturnType<typeof setTimeout> | undefined, paint: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined;
    // the first list: whether what is here is as the line left off ("ok"), and the read that is out
    let filled: "no" | "ok" | "failed" = start ? "no" : "ok", fills = 0, fillTries = 0, fillTimer: ReturnType<typeof setTimeout> | undefined, fillAc: AbortController | undefined;
    let notBefore = 0, owed = false;   // a 429 on the list named a wait; a read of it fell due while the browser was offline
    const since = { now: new WeakSet<object>() };   // the messages that came since the line last opened: newer than the list read then
    const shown = () => document.visibilityState === "visible", online = () => navigator.onLine !== false, held = () => x.holders > 0 || !!x.leaving;
    // many messages at once are drawn once; how many were left out is not changed under a reader (it takes room)
    const soon = () => { if (!paint) paint = setTimeout(() => { paint = undefined; if (stopped) return; if (!held()) x.badShown = x.bad + x.badRows; redraw((n) => n + 1); }, 200); };
    const said = () => setLine(!online() ? "offline" : !ws || ws.readyState !== 1 ? (everOpen || tries ? "retrying" : "connecting") : filled === "ok" ? "live" : filled === "failed" ? "partial" : everOpen ? "catching" : "connecting");
    const fill = () => {
      if (stopped || !start) return;
      if (fillTimer) { clearTimeout(fillTimer); fillTimer = undefined; }
      // offline past its next try, it was never asked again: it is owed, and asked once back online
      owed = !online();
      if (owed) return;
      // told to wait, it is not asked sooner because the line dropped again
      if (Date.now() < notBefore) { filled = "failed"; fillTimer = setTimeout(fill, notBefore - Date.now()); said(); return; }
      fillAc?.abort();
      const mine = ++fills, ac = fillAc = new AbortController(), late = setTimeout(() => ac.abort(), TIMEOUT_MS);
      filled = "no"; said();
      void ask(start, location.origin, ac.signal).then((a) => {
        clearTimeout(late);
        if (stopped || mine !== fills) return;
        const list = a.ok ? (rows ? pointer(a.data, rows) : a.data) : null;
        if (!Array.isArray(list)) {
          filled = "failed"; if (!a.ok && a.retry) notBefore = Date.now() + a.retry * 1000;
          if (fillTries < LIMIT_TRIES) fillTimer = setTimeout(fill, Math.max(!a.ok && a.retry ? a.retry * 1000 : 0, feedBackoff(fillTries++)));
          said(); soon(); return;
        }
        filled = "ok"; fillTries = 0; notBefore = 0; x.started = true;
        const got = list.map((r) => feedRow(r, need, sift));
        x.badRows = got.filter((r) => r === null).length;
        // a row that says what a live message has since corrected is the list's to catch up with, not the page's to go back to
        const has = new Map<string, unknown>();
        for (const i of [...x.pending, ...x.items]) { const k = feedId(i, by); if (k !== null && !has.has(k)) has.set(k, i); }
        const here = got.filter((r) => { const k = r ? feedId(r, by) : null; return !!r && (k === null || !feedBehind(r, has.get(k), x.before.get(k) ?? [], time)); });
        const newer = since.now, right = (l: unknown[]) => feedOrder(feedCorrect(l, here, by, (i) => newer.has(i as object)), time);
        x.pending = right(x.pending);
        if (held()) { const now = right(x.items); for (const i of now) { const k = feedId(i, by); if (k !== null && !x.items.includes(i)) x.right.set(k, i); } }
        else x.items = right(x.items);
        const missed = feedMissed([...x.items, ...x.pending], got.filter((r) => !!r), by);
        if (held() && x.items.length) x.pending = feedMerge(missed, x.pending, keep, by, time);
        else {
          // behind the messages that came since the line opened, before everything older
          const n = x.items.findIndex((i) => !since.now.has(i as object)), at = n < 0 ? x.items.length : n;
          x.items = feedMerge([], [...x.items.slice(0, at), ...missed, ...x.items.slice(at)], keep, by, time);
        }
        if (!held()) x.badShown = x.bad + x.badRows;
        said(); soon();
      });
    };
    x.refill = () => { fillTries = 0; notBefore = 0; fill(); };   // the reader's own Try again
    const connect = () => {
      if (stopped || ws || !url) return;
      if (timer) { clearTimeout(timer); timer = undefined; }
      if (!online()) { said(); return; }
      let mine: WebSocket;
      try { mine = new WebSocket(url); } catch { again2(); return; }
      ws = mine; said();
      mine.onopen = () => {
        if (ws !== mine) return;
        openedAt = Date.now(); since.now = new WeakSet(); fillTries = 0;
        if (start) fill(); else said();
        everOpen = true;
        // the keep-alive: the page file's own word, as it wrote it, while this line is open and the page is shown and
        // online (a hidden page says nothing; a server that hangs up on it is called again when the page is shown)
        if (say) { if (beat) clearInterval(beat); beat = setInterval(() => { if (ws === mine && mine.readyState === 1 && shown() && online()) mine.send(say); }, beatEvery * 1000); }
      };
      mine.onmessage = (e: MessageEvent) => {
        if (ws !== mine) return;
        const rec = feedAccept(e.data, need, max, sift);
        if (rec === false) return;   // not the page's: passed over
        if (!rec) { x.bad++; soon(); return; }
        since.now.add(rec);
        // what it corrects is kept, so that a list that is behind can be told from one that knows better
        const k = feedId(rec, by);
        if (k !== null) {
          const old = [x.right.get(k), ...[...x.pending, ...x.items].filter((i) => feedId(i, by) === k)].filter((i) => i && feedDiffers(i, rec, time).length > 0);
          if (old.length) x.before.set(k, [...(x.before.get(k) ?? []), ...old].slice(-FEED_BEFORE));
          x.right.delete(k);
          if (x.before.size > FEED_KEEP_MOST * 2) { const here = new Set([...x.pending, ...x.items].map((i) => feedId(i, by))); for (const b of [...x.before.keys()]) if (b !== k && !here.has(b)) x.before.delete(b); }
        }
        if (held()) x.pending = feedMerge(x.pending, [rec], keep, by, time);
        else x.items = feedMerge(x.items, [rec], keep, by, time);
        soon();
      };
      mine.onclose = () => {
        if (ws !== mine) return;
        ws = null; if (beat) { clearInterval(beat); beat = undefined; }
        // a server that opens the line and hangs up at once was called again every second: only a line that stayed open
        // starts the waits afresh
        if (openedAt && Date.now() - openedAt >= FEED_STEADY_MS) tries = 0;
        openedAt = 0; again2();
      };
      mine.onerror = () => { try { mine.close(); } catch { /* closed already */ } };
    };
    const again2 = () => {
      if (stopped) return;
      const wait = feedBackoff(tries++);
      said();
      // a page nobody is looking at does not keep knocking: it tries again when it is shown
      if (!online() || !shown()) return;
      timer = setTimeout(() => { timer = undefined; connect(); }, wait);
    };
    // shown again, or the connection changed: offline is said at once; back online with the line still open it is live
    // again (a line that outlived a short gap is not opened twice), and with none it is opened
    const back = () => { said(); if (online() && !ws && shown()) connect(); if (online() && owed) fill(); };
    document.addEventListener("visibilitychange", back); addEventListener("online", back); addEventListener("offline", back); addEventListener("pageshow", back);
    connect();
    // the first list does not wait for a line that is slow to open, or that nothing answers
    const early = start ? setTimeout(() => { if (!fills) fill(); }, FEED_START_MS) : undefined;
    return () => {
      stopped = true; fillAc?.abort(); x.refill = () => {};
      for (const t of [timer, paint, fillTimer, early, x.leaving]) if (t) clearTimeout(t);
      x.leaving = undefined; if (beat) clearInterval(beat);
      document.removeEventListener("visibilitychange", back); removeEventListener("online", back); removeEventListener("offline", back); removeEventListener("pageshow", back);
      const was = ws; ws = null; try { was?.close(); } catch { /* closed already */ }
    };
  }, [path, start, rows, keep, told, time, max, wanted, sifted, say, beatEvery]);
  const x = s.current, has = x.started || x.items.length > 0, ids = JSON.parse(told) as FeedKeys;
  // corrections that wait, each once: one that says nothing else in the fields both have is put right without a word
  const fixes = x.right.size ? x.items.filter((i) => { const k = feedId(i, ids), now = k === null ? undefined : x.right.get(k); return now !== undefined && feedDiffers(i, now, time).length > 0 && !x.pending.some((w) => feedId(w, ids) === k); }).length : 0;
  return {
    state: has ? "answered" : "reading", data: x.items, has, fresh: has, why: null, empty: has && x.items.length === 0, retryIn: 0, again,
    feed: { line, pending: x.pending.length + fixes, dropped: x.badShown, show: flush, hold, again },
  };
}
