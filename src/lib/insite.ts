// One answer to "is this address in this site?" (K1d: QA-4 of the app language). Seven places asked it the same way,
// "starts with one slash and not two", and that answer is wrong for two kinds of address a browser reads as another
// site's:
//   - one with a backslash: a browser reads a backslash in an address as a slash, so "/\host/x" and "/\\host/x" are
//     "//host/x", an address on the host named "host";
//   - one with a control character: a browser drops a tab or a line break from an address, so "/<tab>/host/x" is
//     "//host/x" too.
// Neither is an address of this site, and neither is an address a link may be made of at all: it reads as one place
// and goes to another. lib/safemd keeps the same rule in its own two lines (test/insite.test.ts holds the two together).
//
// Plain functions, so a test can hold each place that uses them: components/GeoMap (a point's link),
// components/Markdown (a link in the app's own Markdown), components/PageWindow (the page it frames), lib/card (a
// card's paths), lib/vignette (the page an answer opens) (where to go after signing in).

/** an address a browser would take somewhere other than it reads: it holds a backslash or a control character */
// eslint-disable-next-line no-control-regex -- the control characters are the point
export const oddAddress = (h: string): boolean => /[\\\u0000-\u001f\u007f]/.test(h);

/** an address in this site: it starts with one slash, not two, and nothing in it is read another way by a browser */
export const inSite = (h: string): boolean => h.startsWith("/") && !h.startsWith("//") && !oddAddress(h);

/** the address a link may be made of: itself, or nothing for one that is empty or `oddAddress` */
export const fairAddress = (h: string | null | undefined): string | undefined => (typeof h === "string" && h !== "" && !oddAddress(h) ? h : undefined);

/** Where a link in a page's own Markdown goes (components/Markdown): a page of this site, opened in place; another
 *  address, left to the browser; or null, for an address no link is made of. `mapper` is the page's own say. */
export function linkTo(href: string, mapper?: (href: string) => { page?: string; url?: string }): { page?: string; url?: string } | null {
  if (oddAddress(href)) return null;
  const to = mapper ? mapper(href) : inSite(href) ? { page: href } : { url: href };
  return oddAddress(to.page ?? "") || oddAddress(to.url ?? "") ? null : to;
}

/** What a page window frames (components/PageWindow): a page of this site, another site's, or nothing. */
export const windowOf = (src: string): "own" | "other" | "none" => (oddAddress(src) || !src ? "none" : inSite(src) ? "own" : "other");

/** Where to go after signing in: a path of this site that is not the account page, or nowhere. */
export const nextAfterSignIn = (next: string | null | undefined): string | null => (next && inSite(next) && !next.startsWith("/account") ? next : null);
