// The one place an app tells the kit who it is. Every kit module reads `app()`: the name in the header
// and the share text, the site for canonical links, the storage prefix, the logo, the page table the
// head and the share panel describe addresses from, the Menu's doors, the shortcuts. An app calls
// defineApp() once, before anything else runs (its main.tsx, first line), with a plain object; the
// kit never reads an environment variable for any of this.
import type { AppServices } from "./services";
import type { Door } from "./lib/doors";
import type { Head, PageInfo } from "./lib/seo";
import type { Shortcut } from "./lib/shortcuts";
import type { Accent, Kind } from "./lib/kinds";
import type { Edge, Theme } from "./lib/theme-types";
import type { MenuLookConfig } from "./lib/menu";
import type { ReactNode } from "react";

export interface AppBuild { version: string; commit: string; date: string }

export interface AppConfig {
  /** the name as it is written: "an app" */
  name: string;
  /** one line under the name, for share pictures and the install dialog */
  tagline: string;
  /** the origin, no trailing slash: "https://myapp.example" */
  site: string;
  /** the storage and event prefix: "tc" writes keys like tc:theme. Default: the name. */
  prefix?: string;
  /** the mark in the header: a path under the site's root, square, drawn in the brand's navy */
  logo: string;
  /** where the account service answers; default "/api" */
  apiBase?: string;
  /** where a shared page gets its short links (lib/share.ts shortLinks): the kit's CDN unless said.
   *  false: pages are shared by their own address. An app whose site is not a real one yet (a name ending .invalid,
   *  .test, .example or localhost) asks nobody. */
  shortener?: string | false;
  /** the services a page may ask besides its own host (src/services.js): what an app says here stands in the
   *  place of what this copy of the kit has. `cdn` null is Share by the page's own address, no drawn card and no off
   *  switch read; a cdn or a line of the app's own is named under `origins:` in app.yaml too. */
  services?: AppServices;
  /** the custom scheme the installed app answers (manifest protocol_handlers): "web+myapp" */
  protocol?: string;
  /** the build, from the app's own vite defines */
  build: AppBuild;
  /** the theme a new reader sees: a built-in id (lib/theme.ts BUILT_IN, or one of `extra`) or "auto"; default
   *  "paper". `extra`: the app's own themes, offered beside the built-in ones; one that fails the contrast checks
   * (lib/theme.ts) is dropped with a console error, never shown. `light` and `dark`: the pair "auto" (Match
   * my device) and the Light and Dark buttons choose between; Paper and Night unless named (an app: "warm-paper" and
   *  "warm-night"). */
  theme?: { default?: string; extra?: Theme[]; light?: string; dark?: string;
    /** The text size a reader starts at, 0.8 to 2 in tenths (1 when left out): an app that sits
     *  a step under the kit's baseline says 0.9. The reader's own choice still wins, and the size control reads what
     *  the page is. */
    zoom?: number;
    /** Light and dark themes in named pairs; the Menu offers them as a row, and
     *  Light, Device and Dark choose within the pair picked. `light` and `dark` above name the default pair. */
    pairs?: { name: string; light: string; dark: string }[];
    /** The footer's edge on every theme that does not say its own: the kit's is a straight line in the
     * theme's Lines; an app keeps the wave with the duck bill's crest (`{ kind: "wave" }`). */
    edge?: Edge };
  /** What the app says of itself to a search engine (the sharing engine's agent page and the static heads):
   *  the schema.org WebSite's `name` (the app's name unless said) and `description` (app.yaml's `what` unless said; a
   *  translation names it app.website.description), and `logo`, its publisher's mark as a path on the app's own host,
   *  a PNG a search engine can show ("/logo.png"; the header's `logo` unless said). kit check fails a logo that is no
   *  file of the build. */
  website?: { name?: string; description?: string; logo?: string };
  /** the mark to show on a dark theme instead of `logo` (drawn for a dark header; shown with no plate behind it) */
  logoDark?: string;
  /** The app's kinds of thing (an event's kind), each a label, one glyph and a
   *  colour for light themes and one for dark, which components/KindBadge draws. lib/kinds.ts holds each colour to 3:1
   *  on the panels and the page of every theme of its darkness, and kit check fails one that is not; on a theme where
   *  one fails it is drawn in --ink2. A translation names the label as app.kinds.<id>. */
  kinds?: Record<string, Kind>;
  /** The stories' own pairs, each a ground, an ink and an accent (six-digit
   *  hex), the same in light and dark, which components/Band sets a feature's hero or card on. lib/kinds.ts holds the ink
   *  to 7:1 and the accent to 4.5:1 on the ground, and kit check fails one that is not; one that fails is drawn as the
   *  theme's ink block. */
  accents?: Record<string, Accent>;
  /** every address the app has, home first (lib/seo.ts): the tab's head, the share text, /seo.json */
  pages: PageInfo[];
  /** what every page asks for of the app's own host, beside its own reads (PageInfo.reads; the sharing engine's
   * chunk 5): a line under the header of every page that reads a route */
  reads?: string[];
  /** How the engine in kit-cdn draws the app's share pictures (the sharing engine's E3): "template" draws
   *  every page from the app's own card template, `sharing/<card>.svg` in the repo ("card" unless named), which the
   *  build publishes at /sharing/; a page may name its own (PageInfo.template). Left out: today's Default card. */
  sharing?: { method: "template" | "default"; card?: string };
  /** addresses the table cannot describe (a dex view, a shared page): asked first, null to fall through */
  describe?: (path: string, search: URLSearchParams) => Head | null;
  /** does the account service draw share pictures (/api/v1/card)? Off: the share panel uses sharePicture, else the logo. */
  cards?: boolean;
  /** the app's own share picture: a path on the site, 1200 by 630, for every
   *  page when the app draws no cards. Without it the logo is used, set on a card in the panels' colour, not stretched. */
  sharePicture?: string;
  /** the Menu's inventory (lib/doors.ts) */
  doors: Door[];
  /** addresses on this site that are not the app: a link to one is a full load */
  outside?: RegExp;
  /** the reader's shortcuts to choose from, and the ids on by default */
  shortcuts?: Shortcut[];
  defaultShortcuts?: string[];
  /** the installed app's background refresh of a named cache (lib/pwa.ts, sw): off when absent */
  refresh?: { tag: string; cache: string; noun: string; one: string; what: string };
  /** the page that opens files handed to the installed app, named on /app's feature list */
  filesPage?: string;
  /** where the app mounts pages/FilesPage (tinykit: "/files"). When set, files shared to the app from the phone's
   *  Share menu go into the person's files (lib/files.ts takeShared) instead of waiting in the share cache. */
  yourFiles?: string;
  /** the 404 page's last sentence, after "Start from the home page:"; default the tagline */
  notHere?: string;
  /** the form of a tab's title: words with {name}, a page's name, and {app}, the app's. Left out, the
   *  kit's: "{name} · {app}". It is the form of every page's tab, the kit's own Not here among them; a page file's
   *  `head.tab` is that page's whole tab and wins. The home page's tab, which is the app's name alone, is as it was. */
  tab?: string;
  /** pages outside the app that carry a share picture of their own: null for the rest */
  share?: (u: URL) => { name?: string; image: string } | null;
  /** the app's own words on its station card (lib/card): a kicker for the plate, the line it
   *  says of itself when the oriole lands, facts beside the three the kit fills (commits in 60 days, the last commit,
   *  the kit tag), its family. `kit check` and `kit deploy` write the card to /card.json after every build. */
  /** the app's words, one container a language (lib/copy): { en: enJson, es: esJson }, each
   *  nested keys to strings or plural sets. English is the source and the fallback, key by key; the reader picks among
   *  the languages given here (the Menu's language line shows when there are two or more). */
  copy?: Record<string, Record<string, unknown>>;
  card?: { kicker?: string; line?: string; facts?: { k: string; v: string; at?: string }[]; family?: { name: string; hue: string; hex: string; page?: string; mark?: string | null } };
  /** the header's Menu: what the reader has right now (keys the inventory's pages need), and pinned pages.
   *  (lib/menu, docs/menu.md): how it is drawn. `look` "flat" (the default: the header's buttons and the Menu as they
   *  always were) or "roller" (the same buttons on a thumbwheel's first face, with the text size, the glossary helper
   *  and the Macros row under it); `looks` the looks a reader may pick on the Widgets page; `roller` what differs from
   *  the kit's standard wheel (ROLLER_STANDARD). An app that says none of these draws exactly as before. */
  menu?: { useKeys?: () => Record<string, string>; usePinned?: () => { href: string; title: string }[] } & MenuLookConfig;
  /** the frame's slots: what an app puts in the kit's header and footer, each a component the kit renders
   *  in place (hooks may be used inside; the frame calls them on every render, in a fixed order). `header.after` goes
   *  beside the brand, before the Menu button (the thing in hand: a book and its stage); `badge` is a count on the
   *  Menu button (unread; 0 or undefined shows nothing); `footer` is no longer used (v0.3.57: the footer is who is
   *  signed in and the version, in every app, and nothing else); `pages` sets the
   *  frame per path: "quiet" keeps it but faded until it is hovered or focused (a page that is the work, such as a
   * writing surface), "none" leaves it out (header and footer both; the page brings its own way home), "still"
   *  puts the footer at the page's end, in the flow, instead of fixed to the screen (a front page that ends in the
   *  bar); the header stays as it is. */
  /** the glossary helper (docs/glossary.md): the app's glossary, a JSON file's address (`kit glossary`
   *  writes public/glossary.json from src/glossary.yaml) or an API route of the app's. With it the frame reads a
   *  page's text for the glossary's terms once the reader turns the helper on (components/GlossaryToggle, put where
   *  the app wants it). `root`: a selector for the element whose text is read (the page's <main> unless said);
   *  `hosts`: the outside hosts a term's link, and a link in a definition, may go to (none unless said); `markdown`:
   *  for a glossary written in Markdown (format: markdown), where the reader that makes a definition safe HTML is, a
   *  function that loads it: `() => import("@tinymachines/kit/lib/glossarymd")`, given in src/app.ts (a config file
   *  is plain data). It is loaded when a definition is first shown. */
  glossary?: string | { src: string; root?: string; hosts?: string[]; markdown?: () => Promise<{ glossaryMarkdown: (hosts?: readonly string[]) => (def: string) => string }> };
  /** a finger or pen touch that moved, scrolled, or stopped a flung list is not a click (lib/tapguard); on
   *  unless false */
  tapGuard?: boolean;
  /** pulling a page down at its top refreshes it (components/PullToRefresh); on unless false */
  pullToRefresh?: boolean;
  frame?: {
    /** `look`: the text size in the header itself, at a desk's width (on a phone the Menu's top lines carry
     * it). `mode`: the square Device, Dark, Light button beside the Menu, on by default. `apps`:
     *  the app pad's button, every app on the kit (lib/fleet), on by default where the build has a fleet. */
    header?: { after?: () => ReactNode; look?: boolean; mode?: boolean; apps?: boolean;
      /** `steady`: the header keeps one size whatever text size the reader picks. The text size is the
       *  page's zoom, and without this the header grows with it: a control in the header then moves under the thumb
       * as its own Larger button is pressed. With it the header is set against the zoom, and what
       *  the page hangs under it (--nav-h) follows. Off unless true: the header of every other app is as it was. */
      steady?: boolean;
      /** `corner`: the header's top right corner as the app wants it. It is given the kit's three buttons
       *  as they would be drawn (the app pad's, the theme mode's, the Menu's; one the app turned off or has none of
       *  is null) and gives what the corner shows: them in another order, with a control of its own beside them, or
       *  inside one of its own (a wheel that turns from the kit's buttons to the app's). Draw `menu` somewhere: the
       * Menu opens from it. Without `corner` the corner is the three buttons. It is the flat look's
       *  corner: where the Menu's look is the roller (menu.look, lib/menu), the kit's wheel is drawn instead. */
      corner?: (kit: { apps: ReactNode; mode: ReactNode; menu: ReactNode }) => ReactNode };
    badge?: () => number | undefined;
    /** @deprecated ignored: the footer is who is signed in and the version, nothing else */
    footer?: { left?: () => ReactNode; right?: () => ReactNode };
    pages?: Record<string, "quiet" | "none" | "still">;
    /** the mark in the footer, where the app or the kit names one (services.mark); on unless false */
    mark?: boolean;
  };
}

export type App = AppConfig & Required<Pick<AppConfig, "prefix" | "apiBase" | "cards">>;
let cfg: App | null = null;

export function defineApp(c: AppConfig): App {
  cfg = { prefix: c.name, apiBase: "/api", cards: false, ...c };
  return cfg;
}

/** The app's configuration. Throws when defineApp() has not run: a kit page outside an app is a bug. */
export function app(): App {
  if (!cfg) throw new Error("defineApp() has not been called: do it first in main.tsx");
  return cfg;
}

/** A storage or event key under the app's prefix: key("theme") is "tc:theme" on an app. */
export const key = (k: string) => `${app().prefix}:${k}`;
