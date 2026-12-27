// The head of a page whose path has a parameter (the app language v0, docs/app-language.md; QA-4: such a page's tab
// said "Not here" and its robots said noindex, because the kit's page table is asked by the exact path). A path that
// matches a table entry with a parameter ("/things/:id") is described by that entry: its title and description with
// each "{id}" filled from the address, said in the reader's language where the app's copy has the entry's own keys
// (app.pages.<path>.title, as any page's), its canonical the address itself. An address the app's own `describe`
// answers is still the app's; one that matches no entry falls through to the table, as before.
//
// Nothing has to be wired. This file tells lib/seo's describe how when it loads (setPatternHead, at the end), and
// every page `kit gen` compiles loads it, through lib/pagerun. Before, an app wrapped its config where it called
// defineApp (`defineApp(withPageHeads(APP))`), and one that forgot showed "Not here" with nothing said.
// `withPageHeads` is kept for the apps that call it: it asks the same thing once more, which changes nothing.
//
// This file is imported where the app is defined, before defineApp has run, so it imports nothing that reads the
// app's config as it loads (lib/copy does: its language pref is made then, under the app's own storage prefix). The
// words in the reader's language come from lib/pagerun, which gives this file its translator once the app is running.
import { headOf, setPatternHead, type Head, type PageInfo } from "./seo";
import { fill } from "./slots";

/** the entry's own words in the reader's language: English until lib/pagerun says how (setHeadWords) */
let inLanguage: (key: string, english: string) => string = (_key, english) => english;
export function setHeadWords(f: (key: string, english: string) => string) { inLanguage = f; }

/** the values of a pattern's ":name" parts in a path, or null where the path is not the pattern's */
export function paramsOf(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split("/"), got = path.split("/");
  if (want.length !== got.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!, g = got[i]!;
    if (w.startsWith(":")) { if (!g) return null; try { out[w.slice(1)] = decodeURIComponent(g); } catch { return null; } }
    else if (w !== g) return null;
  }
  return out;
}

/** The head for a path that a table entry with a parameter describes; null for any other path. */
export function patternHead(pages: readonly PageInfo[], path: string): Head | null {
  // a path the table has by its own name is that entry's ("/things/new" beside "/things/:id"), as the routes have it
  if (pages.some((x) => x.path === path)) return null;
  for (const page of pages) {
    if (!page.path.includes("/:")) continue;
    const params = paramsOf(page.path, path);
    if (!params) continue;
    const said = (k: "title" | "description", english: string) => fill(inLanguage(`app.pages.${page.path}.${k}`, english), params);
    return headOf({ ...page, path, title: said("title", page.title), description: said("description", page.description) });
  }
  return null;
}

setPatternHead(patternHead);

/** The app's config with the pages whose path has a parameter described from the table. Not needed
 *  (lib/seo's describe asks `patternHead` itself once this file has loaded); kept so an app that calls it still builds. */
export function withPageHeads<C extends { pages: PageInfo[]; describe?: (path: string, search: URLSearchParams) => Head | null }>(cfg: C): C {
  const own = cfg.describe;
  return { ...cfg, describe: (path: string, search: URLSearchParams) => own?.(path, search) ?? patternHead(cfg.pages, path) };
}
