// The one rule for an address that a value from data has a part in. Before it, nine places of a page file linked or
// loaded whatever host the data named: a link written "https://{$item.h}/x", a value straight after a written host
// ("https://example.com{$item.tail}/x", where a tail of ".evil.example" or of the ideographic full stop U+3002 makes
// the host example.com.evil.example), the link formatter, a Band's href, a map point's href, Markdown from data.
//
// The rule. A value from data may stand only:
//   - in the path, the query or the fragment of an address whose scheme and whole host the page file wrote, after a
//     "/", "?" or "#" the page file wrote as well (so never where the host is, and never straight after it);
//   - or in an address of this site, a path the page file began;
//   - or, whole, where it is a path of this site and nothing else;
//   - or through the outside rule, with the hosts it may point to listed (lib/outsidehost).
// Anything else is words, and a picture is not asked.
//
// What can be seen when a page file is read is refused then (bin/pagelang/read.ts, `writtenStart`); the rest is held
// when the page is drawn (lib/pagerun `ownAddr`, lib/safemd). This file imports nothing: both sides read the same rule.

/** A character no address a page builds may hold: a control character, a blank, a backslash (a browser reads one as
 *  a slash, so "/\host" is another site's), or one of the full stops a browser reads as a dot in a host's name. */
function odd(s: string): boolean {
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c <= 0x20 || c === 0x7f || c === 0x5c || c === 0x3002 || c === 0xff0e || c === 0xff61 || c === 0x2024) return true; }
  return false;
}

/** Where an address a page file writes begins, from what stands before its first value:
 *    "own"      a path of this site ("/dex/"), or a place in the page ("#");
 *    "outside"  an http or https address whose whole host is written, with the "/", "?" or "#" after it written too
 *               ("https://earthquake.usgs.gov/x/");
 *    "mail"     a mailto whose address is written whole, a value only in what follows its "?";
 *    null       anything else: the value would stand where the host is, or straight after it, or be the address's
 *               scheme. Such a template is refused when the page file is read. */
export function writtenStart(fixed: string): "own" | "outside" | "mail" | null {
  if (odd(fixed.replace(/ /g, "%20"))) return null;
  if (/^\/(?!\/)/.test(fixed) || fixed.startsWith("#")) return "own";
  if (/^https?:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d{1,5})?[/?#]/.test(fixed)) return "outside";
  if (/^mailto:[^\s?#@]+@[^\s?#@]+\?/.test(fixed)) return "mail";
  return null;
}

/** An address that is wholly a value from data: itself where it is a path of this site or a place in the page, and
 *  nothing else; else undefined. Another site's address from data is a link only through the outside rule. */
export function ownAddress(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const h = v.trim();
  if (h === "" || odd(h)) return undefined;
  return (h.startsWith("/") && !h.startsWith("//")) || h.startsWith("#") ? h : undefined;
}

/** What a link to another site is given: "noopener noreferrer", so the other site is told nothing of this
 *  page and gets no hold on its window. Undefined for an address of this site. */
export const relFor = (href: string | null | undefined): string | undefined => (typeof href === "string" && /^https?:/i.test(href.trim()) ? "noopener noreferrer" : undefined);
/** The host of an address that leaves this site (an http or https one, as the browser reads it), else null: what a
 *  link is marked with, so it is drawn and said as leaving. */
export function outsideHost(href: string | null | undefined): string | null {
  if (typeof href !== "string" || !/^https?:\/\//i.test(href.trim())) return null;
  try { return new URL(href.trim()).hostname || null; } catch { return null; }
}
