// Each page's own head and a plain reading, as files (app.yaml nginx.heads): what an app's head service gave every
// reader, carried by the build so no reader waits on a service. For each fixed page of the table the build writes
// dist/_heads/<path>/index.html: the app's index.html with what is between its <!--kit:head--> marks replaced by the
// page's title, description, canonical, robots line, preview tags (its card on the CDN) and structured data (the
// site, and where the page sits under the home page), and a plain reading in #root (its title, description, the words
// it showed when kit check passed, and the links of the table), which the app replaces when its script runs. The
// app's NGINX (the template's heads) serves it at the page's address to a person and to any agent not on the box's
// list; a crawler on the list still gets kit-cdn's agent page, with the page's data. A pattern's address
// ("/capsules/:id") has no file and gets index.html.
//
// One function with no file reads of its own, so a test under bun can hold it (test/heads.test.ts).

export const MARKS = /<!--kit:head-->[\s\S]*?<!--\/kit:head-->/;
export const ROOT = '<div id="root"></div>';
export const ROBOTS_INDEX = "index, follow, max-image-preview:large, max-snippet:-1";

export interface HeadPage { path: string; title?: string; description?: string; kicker?: string; index?: boolean }
export interface HeadSite {
  /** https://host, no slash at the end */
  site: string;
  name: string;
  pages: HeadPage[];
  /** the app's English words (src/copy/en.json's, as published) */
  words: Record<string, unknown>;
  /** the keys each page showed when kit check passed (/words.json), when published */
  shown: Record<string, string[]>;
  /** the CDN's origin, whose card route draws each page's card */
  cdn: string | null;
  /** the app's logo's address, when it has one */
  logo?: string;
  /** the app's own words to a search engine (src/app.config.ts `website`): the WebSite's name and
   *  description and its publisher's logo (a path), where the app says them */
  website?: { name?: string; description?: string; logo?: string };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const VAR = /\{[a-zA-Z_][a-zA-Z0-9_]*\}/;
const fixed = (p: string) => /^\/[A-Za-z0-9/_.-]*$/.test(p) && !p.includes("//");

/** the page's own words in English, as kit-cdn's page_words: the copy's app.pages.<path>.* over the table's */
function own(s: HeadSite, p: HeadPage): { title: string; blurb: string } {
  const w = (k: string) => (typeof s.words[`app.pages.${p.path}.${k}`] === "string" && s.words[`app.pages.${p.path}.${k}`]) as string | false;
  return { title: p.path === "/" ? s.name : w("title") || p.title || s.name, blurb: w("description") || p.description || "" };
}

function word(k: string, v: string): string {
  const last = k.split(".").pop()!;
  if (["title", "heading", "head"].includes(last)) return `<h2>${esc(v)}</h2>`;
  if (["kicker", "eyebrow"].includes(last)) return `<p><small>${esc(v)}</small></p>`;
  return `<p>${esc(v)}</p>`;
}

const ld = (x: unknown) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, "\\u003c")}</script>`;

/** The head and the reading of one page, as kit-cdn's agent page has them, in English. */
export function headOf(s: HeadSite, p: HeadPage): { head: string; reading: string } {
  const { title: t, blurb } = own(s, p);
  const title = t === s.name ? t : `${t} · ${s.name}`;
  const canonical = `${s.site}${p.path === "/" ? "/" : p.path.replace(/\/+$/, "")}`;
  const card = !s.cdn ? null : `${s.cdn}/api/v1/card?url=${encodeURIComponent(p.path === "/" ? `${s.site}/` : canonical)}&lang=en`;
  const alt = `${title}: ${blurb}`.slice(0, 400);
  const home = `${s.site}/`;
  const web = s.website ?? {};
  const said = typeof s.words["app.website.description"] === "string" && s.words["app.website.description"] ? s.words["app.website.description"] : web.description;
  const site: Record<string, unknown> = { "@context": "https://schema.org", "@type": "WebSite", name: web.name ?? s.name, url: home, description: said ?? own(s, s.pages.find((x) => x.path === "/") ?? { path: "/" }).blurb };
  const logo = web.logo ? `${s.site}${web.logo}` : s.logo;
  if (logo) site.publisher = { "@type": "Organization", name: s.name, url: home, logo };
  const lds = [site];
  if (p.path !== "/") lds.push({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: s.name, item: home }, { "@type": "ListItem", position: 2, name: t, item: canonical }] });
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(blurb)}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta name="robots" content="${p.index === false ? "noindex, follow" : ROBOTS_INDEX}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(s.name)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${esc(t)}" />`,
    `<meta property="og:description" content="${esc(blurb)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    ...(card === null ? [] : [
    `<meta property="og:image" content="${esc(card)}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(alt)}" />`,
    ]),
    `<meta name="twitter:card" content="${card === null ? "summary" : "summary_large_image"}" />`,
    `<meta name="twitter:title" content="${esc(t)}" />`,
    `<meta name="twitter:description" content="${esc(blurb)}" />`,
    ...(card === null ? [] : [`<meta name="twitter:image" content="${esc(card)}" />`]),
    `<meta name="twitter:image:alt" content="${esc(alt)}" />`,
    ...lds.map(ld),
  ].join("\n    ");
  const shown = (s.shown[p.path] ?? []).map((k) => [k, s.words[k]] as const).filter((x): x is readonly [string, string] => typeof x[1] === "string" && !!x[1].trim() && !VAR.test(x[1]));
  const links = s.pages.filter((x) => x.index && fixed(x.path) && x.path !== p.path)
    .map((x) => `<li><a href="${esc(x.path)}">${esc(own(s, x).title)}</a></li>`).join("");
  const reading = `<article class="kit-reading"><h1>${esc(t)}</h1><p>${esc(blurb)}</p>${shown.map(([k, v]) => word(k, v)).join("")}`
    + `<nav aria-label="${esc(s.name)}"><ul>${links}</ul></nav></article>`;
  return { head, reading };
}

/** Every fixed page's file, by its path under dist/_heads/ ("index.html", "zoo/index.html"), or what is wrong with the
 *  app's index.html for it. */
export function headFiles(shell: string, s: HeadSite): { files: Record<string, string>; wrong: string | null } {
  if (!MARKS.test(shell)) return { files: {}, wrong: "index.html has no <!--kit:head--> ... <!--/kit:head--> around its title and preview tags" };
  if (!shell.includes(ROOT)) return { files: {}, wrong: `index.html has no empty ${ROOT} for the reading` };
  const files: Record<string, string> = {};
  for (const p of s.pages) {
    if (!fixed(p.path)) continue;
    const { head, reading } = headOf(s, p);
    const at = p.path === "/" ? "index.html" : `${p.path.replace(/^\/+|\/+$/g, "")}/index.html`;
    files[at] = shell.replace(MARKS, () => `<!--kit:head-->\n    ${head}\n    <!--/kit:head-->`).replace(ROOT, () => `<div id="root">${reading}</div>`);
  }
  return { files, wrong: null };
}
