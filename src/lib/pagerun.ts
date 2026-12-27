// What a compiled page runs on (the app language v0, docs/app-language.md): the few closed functions the React that
// `kit gen` writes from a page file calls. A page file is data and so is everything it can say, so nothing here takes
// code from a page: a path is read one own field at a time, an expression is one of the operators below, a formatter is
// one of the ten named ones, and a link goes only to an address a reader may be sent to.
//
// A page written by hand needs none of this; it is here so generated pages stay small and all behave the same way.
import { createElement, Fragment, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { lang, langOf, tc } from "./copy";
import { ago } from "./ago";
import { here, navigate, onLink, useSearch, withQuery } from "./router";
import { applyHead } from "./head";
import { setHeadWords } from "./pagehead";
import { describe, sayHead, type Said } from "./seo";
import { carryEdged } from "./valuemarks";
import type { Paged } from "./paged";
import { fill } from "./slots";
import { ownAddress } from "./addressrule";
import { outsideAddress } from "./outsidehost";
export { outsideAddress };

// the head of a page whose path has a parameter is said in the reader's language too (lib/pagehead, which may not
// import lib/copy itself: it is loaded before the app is defined)
setHeadWords((key, english) => (lang() === "en" ? english : tc(key, english)));
import type { StateDef, StateValue } from "../types/page";

// ---------------------------------------------------------------------------------------------------------------
// routes: the generated table, and the page for a path
// ---------------------------------------------------------------------------------------------------------------

export interface PageProps { params: Record<string, string> }
export interface GenRoute { path: string; Page: ComponentType<PageProps> }

/** The route for a path, and the values of its ":name" parts; null when no page file has that path. */
export function matchRoute(routes: GenRoute[], path: string): { Page: ComponentType<PageProps>; params: Record<string, string> } | null {
  const parts = path.split("/");
  next: for (const r of routes) {
    const want = r.path.split("/");
    if (want.length !== parts.length) continue;
    const params: Record<string, string> = {};
    for (let i = 0; i < want.length; i++) {
      const w = want[i]!, p = parts[i]!;
      if (w.startsWith(":")) { if (!p) continue next; try { params[w.slice(1)] = decodeURIComponent(p); } catch { continue next; } }
      else if (w !== p) continue next;
    }
    return { Page: r.Page, params };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// values: read without trust
// ---------------------------------------------------------------------------------------------------------------

const own = (o: unknown, k: string): unknown => (o != null && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k) ? (o as Record<string, unknown>)[k] : undefined);

/** A path into a value, one own field at a time (never a prototype's). A step into a list by a name gives that field
 *  of each item, so `$data.events.mag` is every event's magnitude; a step by a number gives one item. */
export function get(v: unknown, path: readonly string[]): unknown {
  let at: unknown = v;
  for (let i = 0; i < path.length; i++) {
    const k = path[i]!;
    if (Array.isArray(at)) {
      if (/^\d+$/.test(k)) { at = at[Number(k)]; continue; }
      const rest = path.slice(i);
      return at.map((x) => get(x, rest));
    }
    at = own(at, k);
    if (at === undefined) return undefined;
  }
  return at;
}

/** An RFC 6901 pointer into a value ("/kinds/0"); "" is the value itself. */
export function pointer(v: unknown, p: string): unknown {
  if (!p) return v;
  let at: unknown = v;
  for (const raw of p.slice(1).split("/")) {
    const k = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    at = Array.isArray(at) ? (/^\d+$/.test(k) ? at[Number(k)] : undefined) : own(at, k);
    if (at === undefined) return undefined;
  }
  return at;
}

export const text = (v: unknown): string => (v == null ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) ? v.map(text).join(", ") : "");
export const num = (v: unknown, fallback = 0): number => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN; return Number.isFinite(n) ? n : fallback; };
export const truthy = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : v === "false" || v === "0" ? false : !!v);
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
/** one of the values a prop may take, else the fallback */
export const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

const SAFE = /^(https?:\/\/|mailto:)/i;
/** An address a reader may be sent to: one in this site ("/x", "#x"), or an http, https or mailto one. Anything else
 *  (javascript:, data:, a scheme of another kind) is no address: undefined. */
export function address(v: unknown): string | undefined {
  const h = text(v).trim();
  // eslint-disable-next-line no-control-regex -- an address with a control character in it is no address
  if (!h || /[\u0000-\u001f\u007f]/.test(h)) return undefined;
  // a backslash anywhere: a browser reads "/\\host" as "//host", another site's address (QA-4: three pictures were asked
  // of an outside host that way), and no address a page or its data should carry has one
  if (h.includes("\\")) return undefined;
  return SAFE.test(h) || (h.startsWith("/") && !h.startsWith("//")) || h.startsWith("#") ? h : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// the closed expressions
// ---------------------------------------------------------------------------------------------------------------

const same = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) || Array.isArray(b)) { const x = list(a), y = list(b); return x.length === y.length && x.every((v, i) => same(v, y[i])); }
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === "number" || typeof b === "number") { const x = num(a, NaN), y = num(b, NaN); return x === y; }
  return typeof a === "boolean" || typeof b === "boolean" ? truthy(a) === truthy(b) : text(a) === text(b);
};
/** less than 0, 0 or more: numbers by size, anything else as words in the reader's language; nothing sorts last */
export function order(a: unknown, b: unknown): number {
  if (a == null || b == null) return a == null ? (b == null ? 0 : 1) : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  const x = num(a, NaN), y = num(b, NaN);
  if (typeof a !== "string" && typeof b !== "string" && Number.isFinite(x) && Number.isFinite(y)) return x - y;
  return text(a).localeCompare(text(b), lang(), { numeric: true });
}
export const eq = (a: unknown, b: unknown) => same(a, b);
export const ne = (a: unknown, b: unknown) => !same(a, b);
const sized = (a: unknown, b: unknown) => a != null && b != null;
export const lt = (a: unknown, b: unknown) => sized(a, b) && order(a, b) < 0;
export const le = (a: unknown, b: unknown) => sized(a, b) && order(a, b) <= 0;
export const gt = (a: unknown, b: unknown) => sized(a, b) && order(a, b) > 0;
export const ge = (a: unknown, b: unknown) => sized(a, b) && order(a, b) >= 0;
/** `a in b`: a is one of the list b */
export const isIn = (a: unknown, b: unknown) => list(b).some((x) => same(x, a));
const low = (v: unknown) => text(v).toLocaleLowerCase();
/** `a contains b`, case-blind: the words b are in the words a, or the list a has b; an empty b is in everything */
export const contains = (a: unknown, b: unknown) => (Array.isArray(a) ? a.some((x) => low(x) === low(b)) : low(a).includes(low(b)));
/** Arithmetic: on numbers, and nothing (null) where either side is not one or the result is not: a missing
 *  count is not a 0, and a division by 0 is not a number. A comparison with nothing is false, so a rule worked out
 *  from a count that is not there does not hold. Numbers written as words ("12") are numbers. */
const both = (a: unknown, b: unknown, f: (x: number, y: number) => number): number | null => {
  // words are a number only as plain decimals: "12" and "2.5" are, "0x10", "1e3" and "Infinity" are words
  const plain = (v: unknown): number => (typeof v === "number" ? v : typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? Number(v) : NaN);
  const x = plain(a), y = plain(b), r = Number.isFinite(x) && Number.isFinite(y) ? f(x, y) : NaN;
  return Number.isFinite(r) ? r : null;
};
export const add = (a: unknown, b: unknown) => both(a, b, (x, y) => x + y);
export const sub = (a: unknown, b: unknown) => both(a, b, (x, y) => x - y);
export const mul = (a: unknown, b: unknown) => both(a, b, (x, y) => x * y);
export const div = (a: unknown, b: unknown) => both(a, b, (x, y) => x / y);
export const count = (v: unknown): number => (Array.isArray(v) ? v.length : typeof v === "string" ? v.length : v == null ? 0 : 1);
export const sum = (v: unknown): number => list(v).reduce<number>((a, x) => a + num(x), 0);

/** A list narrowed, ordered and cut: `each`'s where, sort and limit. */
export function each(of: unknown, q: { where?: (item: unknown) => boolean; sort?: readonly (readonly [readonly string[], boolean])[]; limit?: number; thin?: number } = {}): unknown[] {
  let rows = list(of);
  if (q.where) rows = rows.filter(q.where);
  if (q.sort?.length) {
    const by = q.sort;
    rows = rows.map((r, i) => [r, i] as const).sort((a, b) => {
      for (const [field, desc] of by) {
        const x = get(a[0], field), y = get(b[0], field);
        if (x == null || y == null) { if (x == null && y == null) continue; return x == null ? 1 : -1; }   // nothing is last, whichever way the order runs
        const c = order(x, y);
        if (c) return desc ? -c : c;
      }
      return a[1] - b[1];
    }).map((x) => x[0]);
  }
  if (q.limit != null && Number.isFinite(q.limit)) rows = rows.slice(0, Math.max(0, Math.floor(q.limit)));
  // thinned: at most so many, taken evenly through the list, the first and the last always among them
  if (q.thin != null && Number.isFinite(q.thin) && q.thin >= 2 && rows.length > q.thin) { const n = Math.floor(q.thin), last = rows.length - 1; rows = Array.from({ length: n }, (_, i) => rows[Math.round((i * last) / (n - 1))]); }
  return rows;
}
/** The greatest and the least of a list. Of its numbers, where it has any (a number, or words that are a
 *  plain decimal); else of its moments, given as they are written; else nothing. What is neither is passed over. */
const ends = (v: unknown, most: boolean): unknown => {
  const l = list(v), dec = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : typeof x === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(x) ? Number(x) : null);
  const ns = l.map(dec).filter((x): x is number => x !== null);
  if (ns.length) return ns.reduce((a, b) => (most ? (b > a ? b : a) : (b < a ? b : a)));
  const ms = l.filter((x): x is string => typeof x === "string" && /^\d{4}-\d\d-\d\d/.test(x.trim()) && moment(x.trim()) !== null);
  return ms.length ? ms.reduce((a, b) => { const x = moment(a.trim())!.getTime(), y = moment(b.trim())!.getTime(); return most ? (y > x ? b : a) : (y < x ? b : a); }) : null;
};
export const most = (v: unknown): unknown => ends(v, true);
export const least = (v: unknown): unknown => ends(v, false);
/** the days from one moment to another, a number; nothing where either is no moment */
export const days = (a: unknown, b: unknown): number | null => {
  const at = (v: unknown) => (typeof v === "string" && /^\d{4}-\d\d-\d\d/.test(v.trim()) ? moment(v.trim()) : null), x = at(a), y = at(b);
  return x && y ? (y.getTime() - x.getTime()) / 86_400_000 : null;
};
/** an item's key for React: its named field, else its place */
export const keyOf = (item: unknown, field: readonly string[] | null, i: number): string => { const k = field ? text(get(item, field)) : ""; return k || `#${i}`; };
/** the same by several fields together: "a" and "bc" are not "ab" and "c"; its place where it has none of them */
export const keyOfAll = (item: unknown, fields: readonly string[], i: number): string => { const ks = fields.map((f) => text(get(item, [f]))); return ks.some((k) => k !== "") ? JSON.stringify(ks) : `#${i}`; };

// ---------------------------------------------------------------------------------------------------------------
// the closed formatters
// ---------------------------------------------------------------------------------------------------------------

const moment = (v: unknown): Date | null => {
  const d = typeof v === "number" ? new Date(v) : typeof v === "string" && v ? new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T00:00:00Z` : v) : null;
  if (!d || !Number.isFinite(d.getTime())) return null;
  // a day that is not in the calendar is no date: the browser reads 2020-02-30 as the first of March, and the page said
  // so. Written as year, month and day, the month and the day must be ones that month has.
  const m = typeof v === "string" ? /^(\d{4})-(\d\d)-(\d\d)/.exec(v) : null;
  if (m) { const month = Number(m[2]), day = Number(m[3]); if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(Number(m[1]), month, 0)).getUTCDate()) return null; }
  return d;
};
/** `local` in a zone named (the reader's own where none is): the tests' way to say one */
export function localIn(v: unknown, style?: unknown, zone?: string): string {
  const d = moment(v);
  if (!d) return text(v);
  const how = oneOf(style, ["day", "date", "time", "both"] as const, "day");
  const z = zone ? { timeZone: zone } : {};
  if (how === "date") return new Intl.DateTimeFormat(lang(), { dateStyle: "medium", ...z }).format(d);
  if (how === "time") return new Intl.DateTimeFormat(lang(), { hour: "numeric", minute: "2-digit", ...z }).format(d);
  const day = new Intl.DateTimeFormat(lang(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", ...z }).format(d);
  return how === "both" ? `${day} (${fmt.time(d.toISOString())} UTC)` : day;
}
/** A page that says how long ago something was is drawn again every 15 s while it is shown, and at once
 *  when it is shown again, so "just now" becomes "1 min ago" with no read made. The compiled page calls it only where
 *  it uses the `ago` formatter. */
export const CLOCK_MS = 15_000;
export function useClock(every: number = CLOCK_MS): void {
  const [, tick] = useState(0);
  useEffect(() => {
    if (typeof document === "undefined") return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => { if (!timer && document.visibilityState === "visible") timer = setInterval(() => tick((n) => n + 1), every); };
    const stop = () => { if (timer) { clearInterval(timer); timer = undefined; } };
    const seen = () => { if (document.visibilityState === "visible") { tick((n) => n + 1); start(); } else stop(); };
    start();
    document.addEventListener("visibilitychange", seen);
    return () => { stop(); document.removeEventListener("visibilitychange", seen); };
  }, [every]);
}
const UNITS = ["B", "kB", "MB", "GB", "TB"];
/** how much of a value's JSON a page shows */
export const JSON_MOST = 200_000;
export const fmt = {
  /** a day in the reader's language, UTC: "Nov 7, 2026" ("short": 11/7/26; "long": November 7, 2026) */
  date(v: unknown, style: unknown = "medium"): string {
    const d = moment(v);
    return d ? new Intl.DateTimeFormat(lang(), { dateStyle: oneOf(style, ["short", "medium", "long"] as const, "medium"), timeZone: "UTC" }).format(d) : text(v);
  },
  /** how long ago a moment was, in the reader's language: "just now", "3 min ago", "2 hours ago", "5 days
   *  ago" (lib/ago, the kit.ago words). A page that uses it is drawn again every 15 s while it is shown (useClock),
   *  so the words keep up with the clock without a read. What is no moment is said as it is. */
  ago(v: unknown): string {
    const d = moment(v);
    return d ? ago(d.toISOString()) : text(v);
  },
  /** a moment in the reader's own zone, in the reader's language and with its own clock: the day and the
   *  time, "Dec 17, 3:04 PM" (no year: it is for what is recent); `date`, the day with its year, "Dec 17, 2026";
   *  `time`, the time alone, "3:04 PM"; `both`, the day and the time with the UTC time after it, "Dec 17, 3:04 PM
   *  (20:04 UTC)". `date` and `time` say a moment in UTC, as they always have. */
  local(v: unknown, style?: unknown): string { return localIn(v, style); },
  /** the time of day, UTC, on a 24 hour clock: "20:40" */
  time(v: unknown): string {
    const d = moment(v);
    return d ? new Intl.DateTimeFormat(lang(), { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).format(d) : text(v);
  },
  /** a number with its thousands grouped, as the reader's language writes it; `digits` holds it to that many decimals */
  number(v: unknown, digits?: unknown): string {
    const n = num(v, NaN);
    if (!Number.isFinite(n)) return text(v);
    const d = digits == null ? undefined : Math.min(20, Math.max(0, Math.floor(num(digits))));
    return new Intl.NumberFormat(lang(), d == null ? {} : { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  },
  /** a number to `digits` decimals (none unless said), not grouped: 5.25 round:1 is "5.3" */
  round(v: unknown, digits: unknown = 0): string {
    const n = num(v, NaN);
    return Number.isFinite(n) ? n.toFixed(Math.min(20, Math.max(0, Math.floor(num(digits))))) : text(v);
  },
  /** a value said by what it is: a number grouped, to three decimals at most; a moment as its day, and its
   *  time of day where it has one; true and false as yes and no; a list of plain values with commas between; words as
   *  they are. A record, and a list that holds records, say nothing here: they are drawn, not written. */
  auto(v: unknown): string {
    if (v == null) return "";
    if (typeof v === "number") return Number.isFinite(v) ? new Intl.NumberFormat(lang(), { maximumFractionDigits: 3 }).format(v) : "";
    if (typeof v === "boolean") return v ? words("kit.value.yes", "yes") : words("kit.value.no", "no");
    if (typeof v === "string") {
      const s = v.trim();
      if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s) && moment(s)) return `${fmt.date(s, "long")}, ${fmt.time(s)} UTC`;
      if (/^\d{4}-\d\d-\d\d$/.test(s) && moment(s)) return fmt.date(s, "long");
      return s;
    }
    if (Array.isArray(v)) return v.every((x) => x == null || typeof x !== "object") ? v.filter((x) => x != null && x !== "").map((x) => fmt.auto(x)).join(", ") : "";
    return "";
  },
  /** the band a number is in, by where each of the upper three starts: `band:4:6:7` is "low" below 4,
   *  "medium" from 4, "high" from 6, "critical" from 7; what is no number is "unscored". The kit's Mag takes it. */
  band(v: unknown, medium: unknown, high: unknown, critical: unknown): string {
    const n = typeof v === "number" ? v : typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? Number(v) : NaN;
    if (!Number.isFinite(n)) return "unscored";
    return n >= num(critical, Infinity) ? "critical" : n >= num(high, Infinity) ? "high" : n >= num(medium, Infinity) ? "medium" : "low";
  },
  /** a value as JSON, set out on lines, for a block of code; cut at 200,000 characters, and says so */
  json(v: unknown): string {
    let s = "";
    try { s = JSON.stringify(v, null, 2) ?? ""; } catch { return ""; }
    return s.length > JSON_MOST ? `${s.slice(0, JSON_MOST)}\n${words("kit.value.cut", "(cut here: {shown} of {of} characters are shown)", { shown: JSON_MOST.toLocaleString("en-US"), of: s.length.toLocaleString("en-US") })}` : s;
  },
  /** a size: 1536 is "1.5 kB" */
  bytes(v: unknown): string {
    let n = num(v, NaN), u = 0;
    if (!Number.isFinite(n)) return text(v);
    while (Math.abs(n) >= 1000 && u < UNITS.length - 1) { n /= 1000; u++; }
    return `${u && Math.abs(n) < 100 ? n.toFixed(1) : Math.round(n)} ${UNITS[u]}`;
  },
  /** a count and its word: 1 plural:event:events is "1 event", 3 is "3 events" */
  plural(v: unknown, one: unknown, many: unknown): string {
    const n = num(v);
    return `${fmt.number(n)} ${text(n === 1 ? one : many ?? one)}`;
  },
  /** the first `n` characters, with an ellipsis when there were more */
  cut(v: unknown, n: unknown = 80): string {
    const s = [...text(v)], k = Math.max(1, Math.floor(num(n, 80)));
    return s.length > k ? `${s.slice(0, k).join("").trimEnd()}…` : s.join("");
  },
  upper(v: unknown): string { return text(v).toLocaleUpperCase(lang()); },
  /** a value to another by an inline table; a value the table lacks becomes `other` (itself when there is none) */
  map(v: unknown, table: Readonly<Record<string, string>>, other?: string): string {
    const k = text(v);
    return Object.prototype.hasOwnProperty.call(table, k) ? table[k]! : other ?? k;
  },
};

/** A link to `to`, saying `words`: an anchor when the address is one a reader may be sent to (in this site it moves
 *  inside the app), and the words alone when it is not, so an address from data can never run anything. */
/** An address that is wholly a value from data (lib/addressrule): a path of this site or a place in the
 *  page, else undefined. The compiler writes this for an address prop bound to data and for a row's address; an
 *  address the page file began (R.address) is held when the page file is read. */
export const ownAddr = (v: unknown): string | undefined => ownAddress(typeof v === "string" ? v : v == null ? "" : text(v));
/** An address that is wholly a value from data, where the page file lists the hosts it may point to (v0.3.283, a
 *  widget's `outside:`): a path of this site, or an https address of exactly one of those hosts (lib/outsidehost),
 *  as the browser reads it; else undefined. */
export const ownOr = (v: unknown, hosts: readonly string[]): string | undefined => ownAddr(v) ?? outsideAddress(typeof v === "string" ? v : "", hosts)?.href;
/** The link formatter's link: to a value from data only where it is a path of this site; else its words.
 *  Another site's address from data is a link through `outside`, with its hosts listed. */
export function linkOwn(to: unknown, words: unknown): ReactNode {
  const href = ownAddr(to), said = text(words) || text(to);
  return href ? createElement("a", href.startsWith("/") ? { href, onClick: onLink } : { href }, said) : said;
}
export function link(to: unknown, words: unknown): ReactNode {
  const href = address(to), said = text(words) || text(to);
  if (!href) return said;
  const inside = href.startsWith("/");
  return createElement("a", inside ? { href, onClick: onLink } : SAFE.test(href) && !/^mailto:/i.test(href) ? { href, rel: "noopener" } : { href }, said);
}

/** A cell that is an outside link: a link where `outsideAddress` says the value is one, said as leaving the
 *  site and given nothing of this page (rel noopener noreferrer); else the words alone. */
export function outside(v: unknown, hosts: readonly string[], said: unknown): ReactNode {
  const to = outsideAddress(v, hosts), w = text(said) || text(v);
  if (!to) return w;
  return createElement("a", { href: to.href, rel: "noopener noreferrer", "data-outside": to.host },
    w, createElement("span", { "aria-hidden": "true" }, " \u2197"), createElement("span", { className: "sr-only" }, ` (${words("kit.link.outside", "leaves this site for {host}", { host: to.host })})`));
}

/** A cell made of parts: a list whose items are words, or { text, href } for words that are a link, one
 *  after another with `between` between them. A link goes only to a path or a place of this site, or to an https address
 *  of a host the page file lists; any other is its words. Words that are no list are said as they are. */
export function parts(v: unknown, hosts: readonly string[], between: string): ReactNode {
  if (!Array.isArray(v)) return text(v);
  const out: ReactNode[] = [];
  v.forEach((x: unknown, i) => {
    const o = x !== null && typeof x === "object" && !Array.isArray(x) ? x : null, w = o ? text(get(o, ["text"])) : text(x), href = o ? get(o, ["href"]) : null;
    if (!w) return;
    if (between && out.length) out.push(between);
    const mine = ownAddr(href);
    out.push(createElement(Fragment, { key: i }, mine ? linkOwn(mine, w) : typeof href === "string" && href ? outside(href, hosts, w) : w));
  });
  return createElement(Fragment, null, ...out);
}
/** a cell as a button: its own words, pressed; nothing to press where it says nothing */
export const pressed = (said: ReactNode, onClick: () => void): ReactNode => (said === null || said === undefined || said === "" ? said : createElement("button", { type: "button", className: "linkish cell-press", onClick }, said));
/** a row's id from a field: none where the field says nothing, or what no address can name */
export const rowId = (v: unknown): string | undefined => { const s = text(v).trim(); return s && !/\s/.test(s) ? s : undefined; };

/** A value from data, written for prose so Markdown shows it and obeys nothing in it: every mark it has (and every
 *  mark of an address: the colon, the slashes, the dots) as a character reference, which Markdown reads as the character
 *  itself and never as markup. So "**x**" is shown with its stars, and "https://example.org/a_b" is shown as it is,
 *  whole, with no link made of it and no backslash in it (QA-4: backslash escapes showed in an address and broke the
 *  link Markdown made of it). Line ends and runs of spaces become one space, so a value starts no block of its own.
 *  It holds in words only: in a link's address and in code Markdown shows the reference itself. The compiler writes
 *  `proseValue`, which holds in those too; this stays for a page written by hand that calls it. */
export const proseSafe = (v: unknown): string => text(v).replace(/\s+/g, " ").replace(/[!-/:-@[-`{-~]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A value from data, written for a page file's prose: shown as it is and obeyed in nothing, wherever in
 *  the prose it stands. Words, a heading, a link's words, and also a link's address and code, where `proseSafe`'s
 * references came out as themselves ("&;" for a hyphen). Its marks and spaces travel as private characters that
 *  Markdown has no rule for, and the safe renderer writes each for the place it landed in (lib/valuemarks.ts). The
 *  compiler writes this for every value in prose; the Markdown must be drawn `safe`, as the compiler draws it. */
export const proseValue = (v: unknown): string => carryEdged(text(v));

/** A lede's words with what stands between two backticks in the code face, as prose has it. `untick` is
 *  how a value goes into such words: its own backticks are put by, and drawn as they are. */
const TICK = "\uE001";
export const untick = (v: unknown): string => text(v).replaceAll("`", TICK);
export const coded = (words: string): ReactNode => createElement(Fragment, null, ...words.split(/(`[^`]+`)/).filter((s) => s !== "").map((s) => { const c = /^`[^`]+`$/.test(s), w = (c ? s.slice(1, -1) : s).replaceAll(TICK, "`"); return c ? createElement("code", { className: "pg-code" }, w) : w; }));

/** A page's words: the page file's English, or the reader's language where the app's copy has `key`, with each slot
 *  ("{0}") filled once from `vars` (lib/slots: "{{" and "}}" are braces of the words' own). */
export const words = (key: string, english: string, vars?: Record<string, string | number>): string => fill(lang() === "en" ? english : tc(key, english), vars);

/** A list from data as rows a widget can take (v0: QA-4, a null row in a list prop blanked the whole app): what is
 *  not a row is left out, and each field the widget reads is made what the widget needs, so a row that lacks one
 *  cannot throw inside it. `shape`: each field's kind, with "?" after it where the widget can do without the field. */
export type ShapeKind = string | { readonly list: ShapeKind; readonly o?: true; readonly n?: true; readonly m?: true } | { readonly record: Shape; readonly o?: true } | { readonly map: ShapeKind; readonly o?: true }
  /** an address in a row from data, with the hosts it may point to beside this site */
  | { readonly own: readonly string[]; readonly o?: true };
export type Shape = Readonly<Record<string, ShapeKind>>;
/** a row that lacks what it must have: left out whole */
const DROP = Symbol("left out");
const made = (v: unknown, kind: ShapeKind): unknown => {
  if (typeof kind !== "string") {
    // lists inside rows, rows inside rows, and a map keyed by name (a plot's series hold their points)
    if ("list" in kind) {
      if (v == null && kind.n) return null;
      const l = list(v).map((x) => made(x, kind.list)).filter((x) => x !== undefined && x !== DROP);
      if (!kind.m) return l;
      // a list a row must have something in (an area's rings): an empty ring is none, and a row with none is left out
      const some = l.filter((x) => !(Array.isArray(x) && !x.length));
      return some.length ? some : DROP;
    }
    if ("record" in kind) return record(v, kind.record);
    if ("own" in kind) return ownOr(v, kind.own);
    return mapOf(v, kind.map);
  }
  switch (kind) {
    case "number": return num(v);
    // a row without this number is left out: 0 would be a place or a reading it never had
    case "number!": { const n = num(v, NaN); return Number.isFinite(n) && v !== null && v !== "" ? n : DROP; }
    // a number that may be missing stays missing: the widget draws a gap
    case "number~": { const n = num(v, NaN); return Number.isFinite(n) && v !== null && v !== "" ? n : null; }
    // a row without this name is left out: an id that is empty names nothing
    case "text!": { const s = text(v).trim(); return s === "" ? DROP : text(v); }
    case "flag": return truthy(v);
    case "address": return address(v);
    // an address in a row from data: a path of this site, else none
    case "own": return ownAddr(v);
    case "pair": { const p = list(v).map(text); return p.length === 2 ? p : undefined; }
    case "number-pair": return numberPair(v);
    case "value": case "moment": return value(v);
    default: return text(v);
  }
};
/** two numbers, or nothing where the value is not two numbers */
export function numberPair(v: unknown): [number, number] | undefined {
  const p = list(v).map((x) => num(x, NaN));
  return p.length === 2 && p.every(Number.isFinite) ? [p[0]!, p[1]!] : undefined;
}
/** a number as a number, anything else as words */
export const value = (v: unknown): number | string => (typeof v === "number" && Number.isFinite(v) ? v : text(v));
/** a map keyed by name, each entry made what the widget needs; what is not an entry is left out */
export function mapOf(v: unknown, kind: ShapeKind): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (v == null || typeof v !== "object" || Array.isArray(v)) return out;
  for (const k of Object.keys(v)) { if (k in {}) continue; const m = made(get(v, [k]), kind); if (m !== undefined && m !== DROP) out[k] = m; }
  return out;
}
export function record(v: unknown, shape: Shape): Record<string, unknown> | undefined {
  if (v == null || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, spec] of Object.entries(shape)) {
    const optional = typeof spec === "string" ? spec.endsWith("?") : !!spec.o, x = get(v, [k]);
    if (x == null && optional) continue;
    const m = made(x, typeof spec === "string" && optional ? spec.slice(0, -1) : spec);
    if (m === DROP) { if (optional) continue; return undefined; }
    if (m !== undefined || !optional) out[k] = m;
  }
  return out;
}
/** A source made from another's data: the first item of a list that matches, or the entry of a map under a
 *  name; nothing where there is none. */
export function pick(of: unknown, by: { where?: (item: unknown) => boolean; key?: unknown }): unknown {
  if (by.where) return list(of).find(by.where) ?? null;
  const k = text(by.key);
  return of != null && typeof of === "object" && !Array.isArray(of) && k !== "" && !(k in {}) && Object.prototype.hasOwnProperty.call(of, k) ? (of as Record<string, unknown>)[k] ?? null : null;
}

/** Columns from data: each { head, field, format?, num?, sort?, lead?, wrap? }. The field is a name, or
 *  names with dots between; the format one of date, time, number, bytes or round:N. What is not a column (no head, a
 *  field that is no name, a second one of the same field) is left out; a format it does not know shows the value as
 *  it is. A head is shown as the data has it: data's words are not the page's to translate. `sortable`: where the
 *  server names the keys it sorts by, only those columns' heads sort. */
export interface DataCol { key: string; head: string; num?: boolean; wrap?: boolean; sort?: boolean; lead?: boolean; cell: (item: unknown) => string;
  /** it came from data: one on a field a written column shows gives way to it (`oneEach`) */
  data: true }
export function colsOf(v: unknown, sortable?: unknown): DataCol[] {
  const out: DataCol[] = [], seen = new Set<string>(), sorts = sortable === undefined ? null : list(sortable).map(text);
  // columns that arrive as a map keyed by field: one a name, its field the name unless it says another. Read as a list,
  // the whole map was taken for one column.
  const rows = v != null && typeof v === "object" && !Array.isArray(v) ? entries(v).map((e) => (e.value != null && typeof e.value === "object" && !Array.isArray(e.value) ? { field: e.key, ...(e.value as Record<string, unknown>) } : null)) : list(v);
  for (const c of rows) {
    const head = text(get(c, ["head"])), field = text(get(c, ["field"]));
    if (!head || !/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(field)) continue;
    const path = field.split("."), key = path.join("_");
    if (path.some((x) => x in {}) || seen.has(key)) continue;
    seen.add(key);
    const f = text(get(c, ["format"])), round = /^round:(\d)$/.exec(f);
    const show = f === "date" ? fmt.date : f === "time" ? fmt.time : f === "number" ? fmt.number : f === "bytes" ? fmt.bytes : round ? (x: unknown) => fmt.round(x, Number(round[1])) : text;
    out.push({ data: true, key, head, ...(truthy(get(c, ["num"])) ? { num: true } : {}), ...(truthy(get(c, ["wrap"])) ? { wrap: true } : {}), ...(truthy(get(c, ["lead"])) ? { lead: true } : {}),
      ...((sorts ? sorts.includes(key) : truthy(get(c, ["sort"]))) ? { sort: true } : {}), cell: (item) => show(get(item, path)) });
  }
  return out;
}

/** A table's columns, one a key: a column from data on a field a written column already shows gives way
 *  to the written one (both were drawn, and both heads carried the order's arrow); of two from data, the first. */
export function oneEach<C extends { key: string; data?: true }>(cols: C[]): C[] {
  const written = new Set(cols.filter((c) => !c.data).map((c) => c.key)), seen = new Set<string>();
  return cols.filter((c) => { if ((c.data && written.has(c.key)) || (c.data && seen.has(c.key))) return false; seen.add(c.key); return true; });
}

/** the language the page is read in ("$lang"): "en", "ja" */
export const language = (): string => lang();
/** a static source in more than one language: the reader's, else the English */
export const byLang = (of: Readonly<Record<string, unknown>>): unknown => of[langOf(Object.keys(of).filter((l) => l !== "en")).lang];

/** the items of a list that are rows (maps): what `as` makes rows of. A word, a number or nothing in the list is no
 * row, and made one it would be a blank point or node */
export const rowsOf = (v: unknown[]): unknown[] => v.filter((x) => x != null && typeof x === "object");   // a row that is a list is a row too: its fields are read by their place, $item.0

/** A map as rows (a list prop's each with `entries: true`): one row an entry, { key, value }, in the map's own
 *  order, so counts kept as a map ("n_by_metric": { "wind": 12, "hail": 3 }) can feed a widget that takes rows. A
 *  name every object has is no entry. Anything but a map has none. */
export function entries(v: unknown): { key: string; value: unknown }[] {
  if (v == null || typeof v !== "object" || Array.isArray(v)) return [];
  return Object.keys(v).filter((k) => !(k in {})).map((key) => ({ key, value: (v as Record<string, unknown>)[key] }));
}
export const records = (v: unknown, shape: Shape): Record<string, unknown>[] => list(v).map((x) => record(x, shape)).filter((x): x is Record<string, unknown> => x !== undefined);

// ---------------------------------------------------------------------------------------------------------------
// state: in the address, or in the page
// ---------------------------------------------------------------------------------------------------------------

const ITEM = /^[\w.-]{1,80}$/;
/** A state's value from the address's words for it. A missing or bad value is the default, never an error. */
export function readState(def: StateDef, raw: string | null): StateValue {
  if (raw == null) return def.default;
  switch (def.type) {
    case "text": return raw;
    case "number": { const n = raw.trim() === "" ? NaN : Number(raw); return Number.isFinite(n) ? n : def.default; }
    case "flag": return raw === "1" || raw === "true" ? true : raw === "0" || raw === "false" ? false : def.default;
    case "one-of": return def.options?.includes(raw) ? raw : def.default;
    case "set": {
      const got = [...new Set(raw.split(",").map((x) => x.trim()).filter((x) => ITEM.test(x) && (!def.options || def.options.includes(x))))];
      return orderSet(def, got);
    }
  }
}
const orderSet = (def: StateDef, v: string[]): string[] => (def.options ? def.options.filter((o) => v.includes(o)) : [...v].sort());
/** A state's words for the address; null for its default, so a page at rest has a clean address. */
export function writeState(def: StateDef, v: StateValue): string | null {
  const d = def.default;
  switch (def.type) {
    case "text": { const s = text(v); return s === d ? null : s; }
    case "number": { const n = num(v, num(d)); return n === d ? null : String(n); }
    case "flag": { const b = truthy(v); return b === d ? null : b ? "1" : "0"; }
    case "one-of": { const s = text(v); return s === d || !def.options?.includes(s) ? null : s; }
    case "set": { const s = orderSet(def, list(v).map(text).filter((x) => ITEM.test(x))); return same(s, d) ? null : s.join(","); }
  }
}
/** a value made to fit a state's type (what `set` gives it) */
function fit(def: StateDef, v: unknown): StateValue {
  switch (def.type) {
    case "text": return text(v);
    case "number": return num(v, num(def.default));
    case "flag": return truthy(v);
    case "one-of": return def.options?.includes(text(v)) ? text(v) : def.default;
    case "set": return orderSet(def, [...new Set(list(v).map(text).filter((x) => ITEM.test(x) && (!def.options || def.options.includes(x))))]);
  }
}
/** a set with `v` put in when it is out and taken out when it is in */
export const toggled = (set: unknown, v: unknown): string[] => { const s = list(set).map(text), x = text(v); return s.includes(x) ? s.filter((y) => y !== x) : [...s, x]; };

/** The address the page is at, as the page table writes one: no slash at its end. */
export const herePath = (): string => { const p = here().pathname; return p.length > 1 ? p.replace(/\/+$/, "") : "/"; };

/** A page says its own head once it has its data: its name and description from the data, or "gone" where
 *  there is no such page (an id nothing has, a source that answered 404), which makes the tab Not here and tells a
 *  search engine not to list it. Nothing (null) while the data is on its way: the page table's entry stands. The
 *  page's own word is kept by lib/seo for its address, so whoever sets the head next (the app's router does, on
 *  every move) says the same. */
export function usePageHead(head: Said | null) {
  const key = head === null ? "" : head === "gone" ? "gone" : `${head.name ?? ""}\u0000${head.description ?? ""}\u0000${head.index === false ? "no" : ""}\u0000${head.tab ?? ""}`;
  useEffect(() => {
    const path = herePath();
    sayHead(path, head);
    applyHead(describe(path, here().search));
    return () => sayHead(path, null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the head, by what it says
  }, [key]);
}

/** A change of state that is a step a reader can go back from, whatever it changes. A text state changed
 *  replaces the step, since a filter is typed a letter at a time; a column head pressed changes a text state too
 *  (the order), and that is a step. Whatever sets state inside `f` adds one. */
let stepping = false;
export function asStep<T>(f: () => T): T { const was = stepping; stepping = true; try { return f(); } finally { stepping = was; } }

/** Whether a value says something: words that are not blank, any number, true or false, a list with an item, a
 *  record with a field. Nothing, blank words, an empty list and an empty record say nothing. */
export const said = (v: unknown): boolean => v != null && (typeof v === "string" ? v.trim() !== "" : Array.isArray(v) ? v.length > 0 : typeof v === "object" ? Object.keys(v).length > 0 : true);
/** `first(a, b, ...)`: the first of them that says something, or nothing */
export const first = (...vs: unknown[]): unknown => vs.find(said) ?? null;
/** words are said whole or not at all: every value in them is there */
export const allSaid = (vs: readonly unknown[]): boolean => vs.every(said);
/** some of these values says something: a cell of words with values in it says its own "none" where none does */
export const anySaid = (vs: readonly unknown[]): boolean => vs.some(said);
/** a cell's value that says nothing: missing, null, or words that are blank; 0 and false say something */
export const isNone = (v: unknown): boolean => !said(v);
/** the fields of these names in these records, a record at a time: what a first-of-several source tries for a name */
export const keyed = (recs: readonly unknown[], keys: readonly string[]): unknown[] => recs.flatMap((r) => keys.map((k) => get(r, [k])));
/** A source that is the first of several: each entry gives what it would say (nothing, where a value of its words is
 *  missing), and the first that is words or a number, and none of `not`, is it. Words are given trimmed. */
export function firstSaid(entries: readonly (() => readonly unknown[])[], not: readonly unknown[] = []): unknown {
  const no = new Set(not.map((x) => text(x).trim()).filter((x) => x !== ""));
  for (const e of entries) for (const v of e()) {
    if (typeof v !== "string" && typeof v !== "number") continue;
    const s = String(v).trim();
    if (s !== "" && !no.has(s)) return typeof v === "string" ? s : v;
  }
  return null;
}
/** The rows of a list as records. Rows that are records already are given as they are. Rows that are lists
 *  are records by the names of their places (`cols`, a track's track_columns). A list no names can be given to is no
 *  rows: a place is never read by guessing which position it is. */
export function namedRows(rows: unknown, cols: unknown): Record<string, unknown>[] {
  const l = Array.isArray(rows) ? rows : [];
  const rec = (x: unknown): x is Record<string, unknown> => x != null && typeof x === "object" && !Array.isArray(x);
  if (l.length && l.every(rec)) return l;
  const names = Array.isArray(cols) && cols.length && cols.every((c) => typeof c === "string" && c !== "" && !(c in {})) ? (cols as string[]) : null;
  if (!names || !l.length || !l.every(Array.isArray)) return [];
  return (l as unknown[][]).map((r) => Object.fromEntries(names.map((c, i) => [c, r[i]])));
}

/** whether a field's name is one an entry is for: the name itself, or a pattern in which * is any run of characters */
export function named(pattern: string, key: string): boolean {
  if (!pattern.includes("*")) return pattern === key;
  const parts = pattern.split("*");
  if (!key.startsWith(parts[0]!) || !key.endsWith(parts.at(-1)!) || key.length < parts[0]!.length + parts.at(-1)!.length) return false;
  let at = parts[0]!.length;
  for (const p of parts.slice(1, -1)) { const i = key.indexOf(p, at); if (i < 0 || i + p.length > key.length - parts.at(-1)!.length) return false; at = i + p.length; }
  return true;
}
/** one field as an entry of `keys` reads it */
export interface Field { key: string; value: unknown; record: Record<string, unknown> }
export interface FieldRow { key: string; label: string; value: unknown; text: string; rows?: FieldRow[] }
export interface FieldForms {
  keys: readonly { key: readonly string[]; label?: string; text?: (item: Field) => string; when?: (item: Field) => boolean; zero?: boolean }[];
  rest?: boolean; hide?: unknown; labels?: Readonly<Record<string, string>>; limit?: number;
  /** the records inside the record, each as a row with its own fields as `rows`, in place of its plain fields */
  nested?: boolean;
}
/** A record's fields as rows: { key, label, value, text }. Several records are laid over each other, a
 *  later one's field over an earlier one's. Without `rest`, the fields the entries name, in the order written (a
 *  pattern gives the fields it is for in the record's order); with it, every field in the record's own order. The
 *  first entry that is for a field and whose `when` is so says it; with none, the value is said by what it is. A
 *  field with nothing in it, one hidden, one whose words come out blank, and a 0 where the entry says `zero: false`,
 *  is no row. */
export function fields(recs: readonly unknown[], o: FieldForms): FieldRow[] {
  const all: Record<string, unknown> = {};
  for (const r of recs) for (const e of entries(r)) all[e.key] = e.value;
  const hide = new Set(list(o.hide).map((x) => text(x)));
  const row = (key: string): FieldRow | null => {
    const value = all[key];
    if (hide.has(key) || !said(value)) return null;
    const item: Field = { key, value, record: all };
    const e = o.keys.find((k) => k.key.some((p) => named(p, key)) && (!k.when || k.when(item)));
    if (!e && !o.rest) return null;
    if (e?.zero === false && typeof value !== "boolean" && num(value, NaN) === 0) return null;
    const t = (e?.text ? e.text(item) : fmt.auto(value)).trim();
    return t === "" ? null : { key, label: e?.label ?? o.labels?.[key] ?? key, value, text: t };
  };
  // the records inside it: one row a record, its own fields said by what each is; one with none is no row
  if (o.nested) {
    const inside = Object.keys(all).filter((k) => !hide.has(k) && all[k] != null && typeof all[k] === "object")
      .map((key) => ({ key, label: o.labels?.[key] ?? key, value: all[key], text: "", rows: fields([all[key]], { keys: [], rest: true, labels: o.labels }) })).filter((r) => r.rows.length > 0);
    return o.limit != null ? inside.slice(0, Math.max(0, Math.floor(o.limit))) : inside;
  }
  const own = Object.keys(all);
  const order = o.rest ? own : [...new Set(o.keys.flatMap((k) => k.key.flatMap((p) => (p.includes("*") ? own.filter((x) => named(p, x)) : [p]))))];
  const rows = order.map(row).filter((x): x is FieldRow => x !== null);
  return o.limit != null ? rows.slice(0, Math.max(0, Math.floor(o.limit))) : rows;
}
/** One series per numeric field of a list of rows, as a Plot takes them. x is the first of `x` a row has
 *  (a row with none is left out); y the field's number in that row, and null where it has none, which a Plot draws as
 *  a gap. A field is a series when two rows or more have a number for it; the fields of `x`, and those `not` names,
 *  are none. `only` gives just those fields, in that order. */
export function seriesOf(rows: unknown, o: { x: readonly string[]; not?: readonly string[]; only?: readonly string[]; labels?: Readonly<Record<string, string>>; limit?: number }): { key: string; name: string; points: { x: unknown; y: number | null }[] }[] {
  const recs = list(rows).filter((r): r is Record<string, unknown> => r != null && typeof r === "object" && !Array.isArray(r));
  const timed = recs.map((r) => ({ r, x: o.x.map((k) => get(r, [k])).find((v) => typeof v === "number" ? Number.isFinite(v) : typeof v === "string" && v.trim() !== "") })).filter((t) => t.x !== undefined);
  const y = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  const seen = [...new Set(timed.flatMap((t) => Object.keys(t.r).filter((k) => !(k in {}))))];
  const want = (o.only ?? seen).filter((f) => seen.includes(f) && !o.x.includes(f) && !(o.not ?? []).some((p) => named(p, f)) && timed.filter((t) => y(t.r[f]) !== null).length >= 2);
  const kept = o.limit != null ? want.slice(0, Math.max(0, Math.floor(o.limit))) : want;
  const words = (f: string) => { const w = f.replace(/_/g, " ").trim(); return w.charAt(0).toUpperCase() + w.slice(1); };
  return kept.map((f) => ({ key: f, name: o.labels?.[f] ?? words(f), points: timed.map((t) => ({ x: t.x, y: y(t.r[f]) })) }));
}

/** Rows grouped into series by a field, as a Plot takes them: a series for each value of `by`, in the
 *  order the values first come (or `only`'s), a point for each row. A row with no x or no value of `by` is left out; one
 *  with no y is a gap in a line and no dot in a scatter. */
export function seriesBy(rows: unknown, o: { by: string; x: readonly string[]; y: string; label?: string; id?: string; as: "points" | "line"; only?: readonly string[]; labels?: Readonly<Record<string, string>>; limit?: number }): { key: string; name: string; kind: "points" | "line"; points: { x: unknown; y: number | null; label?: string; id?: string }[] }[] {
  const said = (v: unknown) => text(v).trim(), num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  const groups = new Map<string, { x: unknown; y: number | null; label?: string; id?: string }[]>();
  for (const r of list(rows)) {
    const key = said(get(r, [o.by])), x = o.x.map((k) => get(r, [k])).find((v) => (typeof v === "number" ? Number.isFinite(v) : typeof v === "string" && v.trim() !== "")), y = num(get(r, [o.y]));
    if (!key || x === undefined || (y === null && o.as === "points")) continue;
    const label = o.label ? said(get(r, [o.label])) : "", id = o.id ? said(get(r, [o.id])) : "";
    groups.set(key, [...(groups.get(key) ?? []), { x, y, ...(label ? { label } : {}), ...(id ? { id } : {}) }]);
  }
  const keys = (o.only ?? [...groups.keys()]).filter((k) => groups.has(k)), names = o.labels ?? {};
  return (o.limit != null ? keys.slice(0, Math.max(0, Math.floor(o.limit))) : keys).map((k) => ({ key: k, name: Object.prototype.hasOwnProperty.call(names, k) ? names[k]! : k, kind: o.as, points: groups.get(k)! }));
}

/** The first of these that says something: a field, and the ones shown in its place where it is empty. */
export const firstOf = (...vs: unknown[]): unknown => vs.find((v) => text(v).trim() !== "") ?? vs[0];

/** The page's state: each value from the address or the page, and `set`, which assigns some of them at once. Address
 *  state is one change of the address for the whole assignment: a new history entry, so Back undoes it, unless a
 *  state it changes is text (a filter being typed), which replaces the entry instead of adding one a keystroke. */
export function usePageState<S extends Record<string, StateValue>>(defs: { readonly [K in keyof S]: StateDef }): [S, (next: Partial<Record<keyof S, unknown>>) => void] {
  const search = useSearch();
  const names = Object.keys(defs) as (keyof S & string)[];
  const [local, setLocal] = useState<Record<string, StateValue>>(() => Object.fromEntries(names.filter((n) => defs[n].in === "local").map((n) => [n, defs[n].default])));
  const state = Object.fromEntries(names.map((n) => [n, defs[n].in === "local" ? local[n]! : readState(defs[n], search.get(defs[n].param))])) as S;
  const set = (next: Partial<Record<keyof S, unknown>>) => {
    const query: Record<string, string | null> = {}, here: Record<string, StateValue> = {};
    let typed = false, moved = false;
    for (const n of names) {
      if (!(n in next)) continue;
      const def = defs[n], v = fit(def, next[n]);
      if (def.in === "local") { here[n] = v; continue; }
      if (same(v, state[n])) continue;
      query[def.param] = writeState(def, v); moved = true;
      if (def.type === "text") typed = true;
    }
    if (Object.keys(here).length) setLocal((l) => ({ ...l, ...here }));
    if (moved) navigate(withQuery(query), { replace: typed && !stepping, scroll: false });
  };
  return [state, set];
}

/** The line under a list shown some at a time (components/Table's Paging): `shown` of `total`, `step` more a press. */
export function pagedLine(total: number, shown: number, step: number, onShown: (n: number) => void): Paged<unknown> {
  const n = Math.max(0, Math.min(total, Math.floor(shown))), page = Math.max(1, Math.floor(step));
  return { shown: new Array<unknown>(n), left: total - n, total, page, more: () => onShown(Math.min(total, n + page)), all: () => onShown(total) };
}
