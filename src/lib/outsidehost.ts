// An outside link's host and address. A link's address is written by the page file; the one narrow addition is an
// address the API gives, which a page file may make a link only by naming the hosts it may point to. This file is
// what holds a listed host to a plain name (the reader, bin/pagelang/read.ts) and a value to an https address of
// exactly a listed host (the page, lib/pagerun `outside`). It imports nothing, so both sides read the same rule.

/** A host a page file may list for an outside link: a name written in plain lower-case letters, digits and hyphens,
 *  with a dot in it, and nothing else. No wildcard, no scheme, no port, no path, no trailing dot, no address in
 *  numbers, and no label in punycode (xn--), which is how a look-alike of another name is written. */
export const OUTSIDE_HOST = /^(?=.{4,253}$)(?!.*(^|\.)xn--)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/** how many hosts one outside link may list */
export const OUTSIDE_MOST = 20;

/** The address a value is, where it is one a page file's outside link may point to, else null. It is one
 *  only when all of this is so:
 *    - it is words written the plain way: "https://", lower case, then a host, then nothing, or a "/", "?" or "#";
 *      every character of it a printable ASCII one that is no blank and no backslash (an address from an API is
 *      written so; other letters are sent percent-encoded), and no more than 2,048 characters;
 *    - the host, as written, is exactly one of `hosts`: not one that starts or ends with a listed one, not one with
 *      a dot after it, not one in other letters that look the same;
 *    - the browser's own reading of it agrees: https, that host, and no user, password or port.
 *    - the host is a plain name (OUTSIDE_HOST), whoever listed it: a page file's list is held to that when the page
 *      is read, and this holds a list given by hand-written code to it as well.
 *  Nothing is put right on the way (no trimming, no lower-casing), so what is held is what is linked. */
export function outsideAddress(v: unknown, hosts: readonly string[]): { href: string; host: string } | null {
  if (typeof v !== "string" || v.length > 2048) return null;
  for (let i = 0; i < v.length; i++) { const c = v.charCodeAt(i); if (c < 0x21 || c > 0x7e || c === 0x5c) return null; }
  const m = /^https:\/\/([a-z0-9.-]+)(?=[/?#]|$)/.exec(v);
  // (a list, not words: "includes" of words would find a host that is only a part of them)
  if (!m || !Array.isArray(hosts) || !hosts.includes(m[1]!) || !OUTSIDE_HOST.test(m[1]!)) return null;
  const href = readsAs(v, m[1]!);
  return href === null ? null : { href, host: m[1]! };
}
/** The second guard, apart from how the value is written: the browser's own reading of it. The address as the
 *  browser will follow it, where that is an https one of exactly this host with no user, password or port; else null.
 *  The written form above already refuses all of these; this is asked as well, so that neither stands alone between
 *  a value and a link (and each has tests of its own). */
export function readsAs(v: string, host: string): string | null {
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== host || u.username !== "" || u.password !== "" || u.port !== "") return null;
  return u.href;
}
