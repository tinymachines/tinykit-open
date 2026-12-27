// The app's own head, for the sharing engine's agent page (a listed crawler must lose nothing a person's page has). A
// crawler on the box's list reads kit-cdn's agent page in place of the app's shell, and until now that page had none
// of what the shell's head says of the app itself: its icons, its manifest and sitemap, its viewport and theme
// colour. A search result then shows no icon (a crawler takes it from the page it read). After every build the kit
// reads them from what the app already declares, and they go out in /seo.json as `head`, which kit-cdn prints in the
// agent page's head:
//   - the links and tags of the built index.html's head, by kind (LINK_RELS, META_NAMES): nothing else is carried;
//   - the sitemap robots.txt names on the app's own site, when index.html links none;
//   - the app's words for itself to a search engine (src/app.config.ts `website`: the schema.org WebSite's name and
//     description, and its publisher's logo, a PNG a search engine can show), where the app says them.
// Every address is a path on the app's own host; one that is not is left out and said. An app that publishes no `head`
// (one on a kit before this) gets the agent page it had.
//
// One function with no file reads of its own, so a test under bun can hold it.

/** the kinds of link carried: the app's icons, its manifest, its sitemap */
export const LINK_RELS = ["icon", "apple-touch-icon", "mask-icon", "manifest", "sitemap"];
/** the tags carried: how the page is laid out and coloured, and what an installed copy is called */
export const META_NAMES = ["viewport", "theme-color", "color-scheme", "apple-mobile-web-app-capable", "mobile-web-app-capable",
  "apple-mobile-web-app-status-bar-style", "apple-mobile-web-app-title", "format-detection"];
/** a path on the app's own host, with a short query: OWN_PATH */
export const OWN_PATH = /^\/(?!\/)[A-Za-z0-9/_.~%-]*(\?[A-Za-z0-9._~=&%+,:-]{0,300})?$/;
const ATTRS: Record<string, RegExp> = {
  type: /^[a-z]+\/[a-z0-9.+-]+$/, sizes: /^(any|\d{1,4}x\d{1,4}( \d{1,4}x\d{1,4}){0,5})$/i, media: /^[A-Za-z0-9 ():,.-]{1,120}$/, color: /^#[0-9a-fA-F]{3,8}$/,
};
export const MAX_LINKS = 16, MAX_META = 12, MAX_WORDS = 300;

export interface ShellLink { rel: string; href: string; type?: string; sizes?: string; media?: string; color?: string }
export interface ShellMeta { name: string; content: string; media?: string }
export interface Website { name?: string; description?: string; logo?: string }
export interface SeoHead { links: ShellLink[]; meta: ShellMeta[]; website?: Website }

const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/gi, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** a tag's attributes, lower-case names; a name without a value is "" */
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.replace(/^<\w+/, "").matchAll(/([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) out[m[1]!.toLowerCase()] = unesc(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}
/** an address as a path on the app's own host, or null: "/logo.svg", or the same at the app's own site */
function own(href: string, site: string): string | null {
  const h = site && href.startsWith(`${site}/`) ? href.slice(site.length) : href;
  return OWN_PATH.test(h) ? h : null;
}

/** What the app's head says of the app itself, and what was left out of it (each said in a line of the build). */
export function shellHead(index: string, robots: string | null, site: string, website?: unknown): { head: SeoHead; left: string[]; wrong: string | null } {
  const origin = site.replace(/\/+$/, "");
  const head = (/<head[^>]*>([\s\S]*?)<\/head>/i.exec(index)?.[1] ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  const links: ShellLink[] = [], meta: ShellMeta[] = [], left: string[] = [];
  for (const m of head.matchAll(/<(link|meta)\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (m[1]!.toLowerCase() === "link") {
      const rels = (a.rel ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const rel = LINK_RELS.find((r) => rels.includes(r));
      if (!rel) continue;
      const href = own(a.href ?? "", origin);
      if (!href) { left.push(`<link rel="${rel}"> to ${(a.href ?? "").slice(0, 60) || "nothing"}: not a path on the app's own host`); continue; }
      const l: ShellLink = { rel, href };
      for (const k of ["type", "sizes", "media", "color"] as const) if (a[k] !== undefined && ATTRS[k]!.test(a[k]!)) l[k] = a[k]!;
      if (!links.some((x) => JSON.stringify(x) === JSON.stringify(l))) links.push(l);
    } else {
      const name = (a.name ?? "").toLowerCase();
      if (!META_NAMES.includes(name) || typeof a.content !== "string" || !a.content.trim()) continue;
      const t: ShellMeta = { name, content: a.content.trim().slice(0, MAX_WORDS) };
      if (a.media !== undefined && ATTRS.media!.test(a.media)) t.media = a.media;
      if (!meta.some((x) => JSON.stringify(x) === JSON.stringify(t))) meta.push(t);
    }
  }
  // the sitemap the app names to crawlers (robots.txt), where its head links none
  if (!links.some((l) => l.rel === "sitemap")) for (const m of (robots ?? "").matchAll(/^sitemap:\s*(\S+)\s*$/gim)) {
    const href = own(m[1]!, origin);
    if (href) { links.push({ rel: "sitemap", href, type: "application/xml" }); break; }
    left.push(`robots.txt's sitemap ${m[1]!.slice(0, 60)}: not on the app's own site`);
  }
  if (links.length > MAX_LINKS) left.push(`${links.length - MAX_LINKS} links past the first ${MAX_LINKS}`);
  if (meta.length > MAX_META) left.push(`${meta.length - MAX_META} tags past the first ${MAX_META}`);
  const out: SeoHead = { links: links.slice(0, MAX_LINKS), meta: meta.slice(0, MAX_META) };
  if (website !== undefined) {
    if (!website || typeof website !== "object" || Array.isArray(website)) return { head: out, left, wrong: "website is not { name?, description?, logo? }" };
    const w = website as Record<string, unknown>, web: Website = {};
    for (const k of Object.keys(w)) if (!["name", "description", "logo"].includes(k)) return { head: out, left, wrong: `website.${k} is not one of name, description, logo` };
    for (const k of ["name", "description"] as const) {
      if (w[k] === undefined) continue;
      if (typeof w[k] !== "string" || !w[k].trim() || w[k].length > MAX_WORDS) return { head: out, left, wrong: `website.${k} is not words of at most ${MAX_WORDS} characters` };
      web[k] = w[k].trim();
    }
    if (w.logo !== undefined) {
      if (typeof w.logo !== "string" || !OWN_PATH.test(w.logo) || w.logo.includes("?")) return { head: out, left, wrong: "website.logo is not a path on the app's own host (\"/logo.png\")" };
      web.logo = w.logo;
    }
    if (Object.keys(web).length) out.website = web;
  }
  return { head: out, left, wrong: null };
}

/** one line of the build for what was written */
export function shellLine(h: SeoHead, left: string[]): string {
  const by = (r: string) => h.links.filter((l) => l.rel === r).length;
  const parts = [`${by("icon") + by("apple-touch-icon") + by("mask-icon")} icons`, by("manifest") ? "the manifest" : "no manifest", by("sitemap") ? "the sitemap" : "no sitemap",
    h.meta.length ? h.meta.map((m) => m.name).filter((n, i, a) => a.indexOf(n) === i).join(", ") : "no tags"];
  if (h.website) parts.push(`its own words to a search engine (${Object.keys(h.website).join(", ")})`);
  return `head: the app's own for the agent page, named in seo.json: ${parts.join("; ")}${left.length ? `; left out: ${left.join("; ")}` : ""}`;
}
