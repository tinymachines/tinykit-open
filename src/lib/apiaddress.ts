// An api source's address, and what may be asked (lib/pageapi.ts says the rest). This file imports nothing, so the
// compiler (bin/pagelang) uses it too, for the address a page reads at its default state.
//
// The address is made from the page file's own words and from values, each value written as ONE part of the path
// (encodeURIComponent), so a value adds no part, no query, no scheme and no host of its own. A value that is empty,
// "." or ".." would change which path is asked (a browser drops a part for ".."), so then nothing is asked at all.

export const RETRY_DEFAULT_S = 10, RETRY_MAX_S = 300;

/** a value as words: nothing for null, a list's items with commas */
const text = (v: unknown): string => (v == null ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) ? v.map(text).join(", ") : "");
const num = (v: unknown, fallback: number): number => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN; return Number.isFinite(n) ? n : fallback; };

/** One part of a path from a value, or null where the value cannot be one: nothing, or a part a browser reads as
 *  "this folder" or "the one above" (written out or percent-encoded, which a browser reads the same way). */
export function pathPart(v: unknown): string | null {
  const s = text(v);
  if (s === "" || /^(\.|%2e){1,2}$/i.test(s)) return null;
  return encodeURIComponent(s);
}

/** An address on this app's own host as it is put together: the words of it (strings) and values ([value]) */
export type OwnPath = readonly (string | readonly [unknown])[];

/** The address of an api source: the page file's own words (strings) and values ([value]), then the query. Null where
 *  a value cannot be a part of the path, so nothing is asked. A query value that is empty is left out; a list (a set of
 * the page's state) is its items with commas, as the page's own address has them. */
export function apiAddress(parts: readonly (string | readonly [unknown])[], query: Readonly<Record<string, unknown>> = {}): string | null {
  let path = "";
  for (const p of parts) {
    if (typeof p === "string") { path += p; continue; }
    const part = pathPart(p[0]);
    if (part === null) return null;
    path += part;
  }
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) { const s = Array.isArray(v) ? v.map(text).filter((x) => x !== "").join(",") : text(v); if (s !== "") q.append(k, s); }
  const qs = q.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Whether an address is one a page may read: a path on this host, as the browser will read it. */
export function mayRead(address: string, origin: string): boolean {
  // eslint-disable-next-line no-control-regex -- the control characters are the point
  if (!address.startsWith("/") || address.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(address)) return false;
  try { return new URL(address, origin).origin === new URL(origin).origin; } catch { return false; }
}

/** The order a page may ask for, from what its state says ("-mag": mag, high to low): nothing where it is not a key,
 *  and nothing where the server names the keys it sorts by and this is not one of them (v0.3.272: an order typed into
 *  the address was sent whatever it was, and a head then showed an order the server never made). */
export function sortSent(sort: unknown, sortable?: unknown): string {
  const s = text(sort);
  if (!/^-?[A-Za-z0-9_.]{1,60}$/.test(s)) return "";
  if (sortable !== undefined && !(Array.isArray(sortable) ? sortable : sortable == null ? [] : [sortable]).map(text).includes(s.replace(/^-/, ""))) return "";
  return s;
}

/** a paged source's own part of the query: limit and offset, or page and per, and the order where there is one.
 *  `order` is how the order is sent: "signed" as sort=-mag, "desc" as sort=mag&desc=true (and desc=false
 *  for low to high, said every time: a server's own default for it is not the page's to guess). */
export function pagedQuery(as: "offset" | "page", per: number, page: unknown, sort: unknown, order: "signed" | "desc" = "signed", sortable?: unknown): Record<string, string | number> {
  const size = Math.max(1, Math.floor(per)), at = Math.max(1, Math.floor(num(page, 1)));
  const q: Record<string, string | number> = as === "offset" ? { limit: size, offset: (at - 1) * size } : { page: at, per: size };
  const s = sortSent(sort, sortable);
  if (s && order === "desc") { q.sort = s.replace(/^-/, ""); q.desc = s.startsWith("-") ? "true" : "false"; }
  else if (s) q.sort = s;
  return q;
}

/** Seconds to wait from a Retry-After header: a count of seconds or an HTTP date; held to 1 .. RETRY_MAX_S. */
export function retryAfter(header: string | null, now: number = Date.now()): number {
  const h = (header ?? "").trim();
  let s = RETRY_DEFAULT_S;
  if (/^\d+$/.test(h)) s = Number(h);
  else if (h) { const t = Date.parse(h); if (Number.isFinite(t)) s = Math.ceil((t - now) / 1000); }
  return Math.min(RETRY_MAX_S, Math.max(1, s));
}
