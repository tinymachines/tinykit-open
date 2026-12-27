// What each address is called, for search engines, link previews and the share panel. One table for both sides: the
// app reads it here to set the tab's title and description as the reader moves; the build writes it out as /seo.json
// (seoJson), where kit-cdn reads it when it makes a short link to a page, and kit check and kit deploy write the
// sitemap from it. Nothing serves a head per address yet: a crawler that asks for the app's own address gets the one
// head in index.html, whatever the address. That is the sharing engine's to deliver. The table is the app's
// (defineApp: pages); addresses it cannot describe go through the app's own `describe` first (a data view, a shared
// page), then fall back to Not here.
import { app } from "../app";

/** Which share picture an address gets; the account service draws each kind it knows. */
export type Card = string;

export interface PageInfo {
  path: string;
  title: string;
  description: string;
  /** search engines may list it; private and per-device pages say noindex */
  index: boolean;
  card: Card;
  /** a short line for the share picture, under the title */
  kicker?: string;
  /** The page's data, for the agent page. A page is in one of
   *  two tiers. A standard page's words are its copy files' and its data is `reads`, at the state `state` opens it
   *  in; a page with a `writeup` is an exhibit, whose agent page is that writeup. `reads` is every address on the
   *  app's own host the page asks for when opened at its default state (a static file, "/data/apps.json", or an API
   *  route, "/api/v1/checker"), query included, exactly as it asks; "POST " before one that is posted. The kit's
   *  own frame (sign-in, the account, the app pad, the manifest, built files) is not listed. Left out: the page
   *  reads nothing. `kit check` holds the list to what the page asks for (app.yaml `data: strict`). */
  reads?: string[];
  /** What the page may ask besides, by its data: a read with a condition of its own, an order sent only
   *  where the data says the key sorts, an address that carries a value from data. Each form it may take is listed; a
   *  `*` stands for one part of the path or one value of the query that only the data says. `kit check` allows these
   *  and does not hold the page to making them. */
  may?: string[];
  /** For a page whose path has a parameter: addresses of it that `kit check` opens, each with what the
   *  page asks for there. Without one the steps that open every page cannot open it, and say so. */
  samples?: { path: string; reads?: string[]; may?: string[]; feeds?: (string | { path: string; says: string })[] }[];
  /** The feeds the page listens on: websockets on the app's own host, each a path ("/api/v1/ws"), or a
   *  path with the one word the page may send down it, its keep-alive ({ path: "/api/v1/ws", says: "ping" }).
   *  `kit check` holds the page to opening each, to its staying open, and to the page sending nothing else. */
  feeds?: (string | { path: string; says: string })[];
  /** the default state, as the query the page opens with ("?n=7"); left out, the address alone */
  state?: string;
  /** the exhibit tier: the address of the page's writeup as Markdown on the app's own host
   *  ("/api/v1/exhibits/qed-qcd/writeup.md"); a page with one declares no reads */
  writeup?: string;
  /** Not read: `kit check` records the words each page shows and `kit deploy` publishes them as
   * /words.json, so an app declares nothing. What it was:
   * The page's words for its agent page (the sharing engine's E3): keys in the copy files, a group ending
   *  in a dot ("home.", "kit.zoo.") or one key ("kit.chip.opensIn"), whose words the agent page shows in the page's
   *  language. `kit check` opens the page at its default state and fails when it shows a word from a key outside
   *  them, or one names a key it never shows (`KIT_WORDS=1 kit check` writes what each page shows to out/words.json),
   *  so the agent page's words are the page's own. The kit's words under a prefix go out with the app's (/copy/). */
  words?: string[];
  /** The route a page's state is worked out by on the app's own host: the page's query is passed to
   *  it, and a card or an agent page prints only from its JSON answer, never from the address. A route that refuses
   *  the query gives the default state (`state`). `kit check` holds it to answer at the default state. */
  compute?: string;
  /** the page's own card template, `sharing/<name>.svg` (E3); left out, the app's (`sharing.card`) when it has one */
  template?: string;
  /** the page's agent section, `sharing/<name>.html` (E3): an HTML fragment with the card's placeholders, filled
   *  from the page's reads or compute route at the default state; the agent page shows it after the words */
  agent?: string;
  /** The agent page's head from the page's default data: its title and blurb (the <title>, the description
   *  and the preview tags a search or link-preview crawler reads), each words with the card's placeholders, such as
   *  `{ title: "{{data:compute#/name}}", blurb: "{{data:compute#/said}}" }`. In English only (the app's back end's
   *  words); in another language, and wherever one does not fill, the page's own title and description.
   * `said`, what a link preview says (og:description) where it is not
   *  the blurb; `canonical`, the page's address for the view the data names ("/dex/tor?last=30"); `index`, "true" or
   *  "false" (a view that should not be listed); `view`, the address its card is drawn at, where that is not the
   *  canonical ("/theme?t=..."). Each is a path on the app's own host; these three hold in every language. */
  head?: { title?: string; blurb?: string; said?: string; canonical?: string; index?: string; view?: string };
  /** The page's structured data for search engines: `sharing/<name>.json`, a JSON object or a list of them,
   *  each with its @type, filled from the page's data with the card's placeholders (each value as JSON string text) and
   *  {{json:compute#/x}}, which puts in the value there as it is (an object, a list). The agent page shows it after the
   *  site's own (WebSite) and before where the page sits (BreadcrumbList), which the kit gives every page. */
  ld?: string;
  /** For a pattern's path, whose last part is a name ("/capsules/:id": one more part of letters, digits, _
   *  and -), the part kit check asks its compute route at ("abc"); the route gets the address's part for ":id". */
  sample?: string;
}

export interface Head {
  title: string;          // the tab's title, " · <app>" included
  name: string;           // the page's own name, for the share text
  description: string;
  canonical: string;      // absolute
  index: boolean;
  card: Card;
  /** the share picture, a path on this site (the account service's card, or the logo) */
  image: string;
  status: 200 | 404;
}

export const tail = (t: string) => {
  if (t === app().name) return t;
  // the app's own form, where it is one that says the page's name; else the kit's
  const form = app().tab;
  return typeof form === "string" && form.includes("{name}") ? form.split("{name}").join(t).split("{app}").join(app().name) : `${t} · ${app().name}`;
};
export const q = (o: Record<string, string>) => new URLSearchParams(o).toString();

/** The share picture for an address: the account service's card when it draws them, else the app's own picture
 * (sharePicture), else the logo. */
export function picture(p: string, extra: Record<string, string> = {}): string {
  return app().cards ? `/api/v1/card?${q({ p, ...extra })}` : app().sharePicture ?? app().logo;
}

/** The head for a page in the table, with its canonical and picture. */
export function headOf(page: PageInfo, extra: Record<string, string> = {}): Head {
  const p = page.path;
  return {
    title: tail(page.title), name: page.title, description: page.description,
    canonical: `${app().site}${p === "/" ? "/" : p}`, index: page.index && !Object.keys(extra).length, card: page.card,
    image: picture(p, extra), status: 200,
  };
}

/** The table's entry for a path, if any. */
export const pageAt = (p: string) => app().pages.find((x) => x.path === p);

/** Everything the head says about one address. `search` is location.search (with or without "?"). */
/** A vignette link the engine has answered is the page it stands for, head and all: lib/vignette.ts says which, and
 *  sets this when it loads (this file stays free of the browser, for an app's Node-side config). */
let standsFor: ((path: string) => { path: string; search: string } | null) | null = null;
export function setStandsFor(f: typeof standsFor) { standsFor = f; }

/** The head of a path that a table entry with a parameter describes ("/things/:id"): lib/pagehead.ts sets this when it
 *  loads, and every page `kit gen` compiles loads it (through lib/pagerun), so an app with such a page has it with
 * nothing to wire (an app that forgot `withPageHeads` showed "Not here" in the tab, and nothing said so). */
let byPattern: ((pages: readonly PageInfo[], path: string) => Head | null) | null = null;
export function setPatternHead(f: typeof byPattern) { byPattern = f; }

/** What a page says of itself once it has its data (v0.3.273; the app language's parameter pages, lib/pagerun
 *  usePageHead): its name and description from the data, in place of the table entry's with the parameter in them
 *  ("Earthquake", not "The eq roster"); or that there is no such page, for an id nothing has or a source that answered
 *  404, which is then Not here and not for a search engine, as any address the app lacks is. It is kept by the
 *  address it was said for, so it never describes another. */
export type Said = { name?: string; description?: string;
  /** false: the page is there and is not one for a search engine to list (a kind held back) */
  index?: boolean;
  /** the tab's whole title, in the page's own form; without it the tab is the name, a dot and the app */
  tab?: string } | "gone";
let said: { path: string; head: Said } | null = null;
export function sayHead(path: string, head: Said | null) { const p = path.length > 1 ? path.replace(/\/+$/, "") : "/"; said = head ? { path: p, head } : said?.path === p ? null : said; }

const notHere = (p: string): Head => ({
  title: tail("Not here"), name: "Not here", description: `There is no page at ${p} on ${app().name}. Start from the home page: ${app().notHere ?? app().tagline}`, canonical: `${app().site}${p}`,
  index: false, card: "plain", image: picture("/"), status: 404,
});

export function describe(path: string, search = ""): Head {
  const p0 = path.length > 1 ? path.replace(/\/+$/, "") : "/";
  if (said && said.path === p0) {
    if (said.head === "gone") return notHere(p0);
    const base = described(path, search), { name, description, index, tab } = said.head;
    return { ...base, ...(name ? { name, title: tail(name) } : {}), ...(tab ? { title: tab } : {}), ...(description ? { description } : {}), ...(index === false ? { index: false } : {}) };
  }
  return described(path, search);
}
function described(path: string, search = ""): Head {
  const v = standsFor?.(path);
  if (v) return described(v.path, v.search);
  const s = new URLSearchParams(search);
  const p = path.length > 1 ? path.replace(/\/+$/, "") : "/";
  const own = app().describe?.(p, s);
  if (own) return own;
  const page = pageAt(p);
  if (page) {
    // a shared theme carries its payload into the picture
    const extra: Record<string, string> = {};
    if (p === "/theme" && s.get("t")) extra.t = s.get("t")!;
    return headOf(page, extra);
  }
  const pattern = byPattern?.(app().pages, p);
  if (pattern) return pattern;
  if (p === "/open") return { ...headOf(app().pages[0]), index: false };
  return notHere(p);
}

/** What the build writes to /seo.json, for kit-cdn's short links and the sitemap, and for the engine each page's data
 *  (pages[].reads, state, writeup) and what every page reads (reads). An app adds what its server needs. */
export function seoJson(extra: Record<string, unknown> = {}) {
  return { site: app().site, name: app().name, pages: app().pages, ...(app().reads ? { reads: app().reads } : {}), ...(app().sharing ? { sharing: app().sharing } : {}), ...extra };
}
