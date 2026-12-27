// What an app app's move from its old site needed. A page's data in the reader's language, with English and a line
// that says so where there is none ($lang, lang:); a language an address asked for that stays for the visit; headings
// with an address in every language; a line break in a table's cell; a sheet's values that are words; and a pressed
// link that leaves an address the server answers to the browser.
import { afterAll, afterEach, describe as group, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { PageFault } from "../bin/pagelang/fault";
import { compile, writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { defineApp, type AppConfig } from "../src/app";
import { LangLine } from "../src/components/LangLine";
import { defineCopy, lang, langOf, pickLang, t } from "../src/lib/copy";
import { headIds, kitSlug, letterSlug } from "../src/lib/headids";
import { byLang } from "../src/lib/pagerun";
import { served } from "../src/lib/router";
import { dataMarked, safeMarked } from "../src/lib/safemd";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
function gen(yaml: string, data = ""): { src: string; words: Record<string, string>; pages: string } {
  const dir = mkdtempSync(join(tmpdir(), "kit-k333-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
  writeFileSync(join(dir, "src/pages/x.page.yaml"), yaml);
  if (data) writeFileSync(join(dir, "src/data/games.ts"), data);
  writeGen(dir);
  return { src: readFileSync(join(dir, "src/gen/pages/X.tsx"), "utf8"), words: JSON.parse(readFileSync(join(dir, "src/gen/words.json"), "utf8")) as Record<string, string>, pages: readFileSync(join(dir, "src/gen/pages.ts"), "utf8") };
}
const fault = (yaml: string): string => { try { readPage(yaml, "src/pages/x.page.yaml", "x"); return ""; } catch (e) { if (e instanceof PageFault) return e.what; throw e; } };
const HEAD = "page:\n  path: /x\n  title: Games\n  description: The games.\n";
const prose = (p: string) => `${HEAD}layout:\n  - prose: ${JSON.stringify(p)}\n`;

const g = globalThis as { location?: unknown; history?: unknown; sessionStorage?: unknown };
const before = { location: g.location, history: g.history, sessionStorage: g.sessionStorage };
/** a tab: an address, and storage of its own */
function tab(search: string, kept: Record<string, string> = {}) {
  const store = new Map(Object.entries(kept));
  g.location = undefined; lang();   // no page: a visit before this one is forgotten
  g.location = { pathname: "/x", search, hash: "" };
  g.history = { state: null, replaceState: (_s: unknown, _t: string, to: string) => { g.location = { pathname: "/x", search: to.includes("?") ? to.slice(to.indexOf("?")) : "", hash: "" }; } };
  g.sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  return { store, go: (s: string) => { g.location = { pathname: "/y", search: s, hash: "" }; } };
}
afterEach(() => { pickLang(""); g.location = undefined; lang(); Object.assign(g, before); });
const app = (outside?: RegExp) => defineApp({ name: "X", site: "https://x.test", prefix: "x", tagline: "", pages: [], doors: [], ...(outside ? { outside } : {}) } as unknown as AppConfig);

group("a language an address asks for stays for the visit", () => {
  defineCopy("ja", { app: { hi: "こんにちは" } }, { name: "日本語" }); defineCopy("es", { app: { hi: "Hola" } }, { name: "Español" }); defineCopy("en", { app: { hi: "Hello" } });
  test("after a link, and after a reload in the same tab; another address's language takes its place", () => {
    const { store, go } = tab("?hl=ja");
    expect([lang(), t("app.hi")]).toEqual(["ja", "こんにちは"]);
    go(""); expect(lang()).toBe("ja");
    go("?q=1"); expect(lang()).toBe("ja");
    tab("", Object.fromEntries(store)); expect(lang()).toBe("ja");   // a reload: only the storage is left
    go("?hl=es"); expect(lang()).toBe("es");
    go("?hl=en"); lang(); go(""); expect(lang()).toBe("en");
  });
  test("a language the app has not got is passed over, and takes the place of what was kept; another tab has its own", () => {
    const { go } = tab("?hl=ja"); lang();
    go("?hl=fr"); expect(lang()).toBe("en");
    go(""); expect(lang()).toBe("en");
    tab(""); expect(lang()).toBe("en");
  });
  test("what the reader picks wins, over the address too, and takes hl out of it", () => {
    const { store } = tab("?hl=ja&q=1"); expect(lang()).toBe("ja");
    pickLang("es");
    expect([lang(), (g.location as { search: string }).search, store.size]).toEqual(["es", "?q=1", 0]);
  });
  test("asked for before the app's words are in, as the frame does, it is not lost", () => {
    const { go } = tab("?hl=de"); expect(lang()).toBe("en");
    defineCopy("de", { app: { hi: "Hallo" } });
    expect(lang()).toBe("de"); go(""); expect(lang()).toBe("de");
  });
  test("with no storage it lasts while the page is open", () => {
    tab("?hl=ja"); g.sessionStorage = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
    expect(lang()).toBe("ja"); (g.location as { search: string }).search = ""; expect(lang()).toBe("ja");
  });
});

group("data in the reader's language", () => {
  const STATIC = `${HEAD}data:\n  games: { static: games, export: GAMES, pointer: /list, lang: { ja: GAMES_JA } }\nlayout:\n  - prose: "{$data.games.0.name}"\n`;
  test("langOf: the reader's, their primary language, else English, said to have fallen", () => {
    tab("?hl=ja"); expect([langOf(["ja"]), langOf(["es"])]).toEqual([{ lang: "ja", fell: false }, { lang: "en", fell: true }]);
    expect(byLang({ en: 1, ja: 2 })).toBe(2);
    tab(""); expect([langOf(["ja"]), byLang({ en: 1, ja: 2 })]).toEqual([{ lang: "en", fell: false }, 1]);
  });
  test("the line says it in the reader's language, and nothing where nothing fell", () => {
    tab("?hl=ja"); expect(renderToString(createElement(LangLine, { fell: true }))).toContain("まだ日本語になっていない");
    expect(renderToString(createElement(LangLine, { fell: false }))).toBe("");
  });
  test("a static source: each language's export, read as the page is drawn, with the pointer of the source", () => {
    const { src } = gen(STATIC, "export const GAMES = {};\nexport const GAMES_JA = {};\n");
    expect(src).toContain(`import { GAMES as data_games, GAMES_JA as data_games_ja } from "../../data/games";`);
    expect(src).toContain(`  const DATA = { games: R.byLang({ en: R.pointer(data_games, "/list"), "ja": R.pointer(data_games_ja, "/list") }) };`);
    expect(src).toContain(`<LangLine fell={langOf(["ja"]).fell} />`);
  });
  test("a language's export that is not there is a fault with its name", () => {
    expect(() => gen(STATIC, "export const GAMES = {};\n")).toThrow(`names the export "GAMES_JA" of src/data/games.ts`);
  });
  test("an api source: $lang in its path or its query, asked in the language given; the English declared, the others allowed", () => {
    const { src, pages } = gen(`${HEAD}data:\n  games: { api: "/api/v1/{$lang}/games", lang: [ja, es] }\nlayout:\n  - prose: "{$data.games.name}"\n`);
    expect(src).toContain(`A.useApiIn((lang) => A.apiAddress(["/api/v1/", [lang], "/games"]), ["ja","es"], { map: true });`);
    expect(src).toContain(`<LangLine fell={!!api_games.fell} />`);
    expect(pages).toContain(`reads: ["/api/v1/en/games"]`); expect(pages.replace(/, /g, ",")).toContain(`may: ["/api/v1/es/games","/api/v1/ja/games"]`);
    expect(gen(`${HEAD}data:\n  games: { api: /api/v1/games, query: { hl: $lang }, lang: [ja] }\nlayout:\n  - prose: "{$data.games.name}"\n`).src).toContain(`A.apiAddress(["/api/v1/games"], { hl: lang }), ["ja"], { map: true, names: ["hl"] })`);
  });
  test("$lang anywhere else is the language in use; a table's link takes it", () => {
    const { src } = gen(`${HEAD}data:\n  games: { static: games, export: GAMES }\nlayout:\n  - when: $lang == 'ja'\n    do:\n      - prose: Only there.\n  - widget: Table\n    rows: $data.games\n    key: id\n    cols:\n      - { head: Game, field: name, link: "https://example.org/{$lang}/games/{$item.id}" }\n`, "export const GAMES = [];\n");
    expect(src).toContain(`{R.eq(R.language(), "ja") ? (`);
    expect(src).toContain(`encodeURIComponent(R.text(R.language()))`);
  });
  test("faults", () => {
    const api = (x: string) => `${HEAD}data:\n  games: { ${x} }\nlayout: []\n`;
    expect(fault(api(`api: "/api/{$lang}/g"`))).toContain(`goes with "lang"`);
    expect(fault(api(`api: /api/g, lang: [ja]`))).toContain(`"lang" goes with $lang`);
    expect(fault(api(`api: "/api/{$lang}/g", lang: [en]`))).toContain(`English, the source itself, is not named`);
    expect(fault(api(`static: games, export: GAMES, lang: { JA: X }`))).toContain("in lower case");
    expect(fault(api(`static: games, export: GAMES, lang: ja`))).toContain(`"lang" is the same data in other languages`);
    expect(fault(prose("{$lang.x}"))).toContain("read whole");
  });
  test("a page without any of it is written as before", () => {
    expect(gen(prose("Hello there.")).src).not.toMatch(/langOf|LangLine|useApiIn/);
  });
});

group("a sheet's values", () => {
  test("words are the page's own, with values in them too; a number stays a number; a bare number in words has no key", () => {
    const { src, words } = gen(`${HEAD}data:\n  games: { static: games, export: GAMES }\nlayout:\n  - widget: Facts\n    rows:\n      - { k: Boards, v: side by side, b: "{$data.games.n|number} frames" }\n      - { k: Count, v: 42, b: "2019" }\n      - { k: Made, v: $data.games.made }\n`, "export const GAMES = {};\n");
    expect(Object.values(words)).toContain("side by side"); expect(Object.values(words)).toContain("{0} frames"); expect(Object.values(words)).not.toContain("2019");
    expect(src).toMatch(/v: R\.words\("pg\.x\.\w+", "side by side"\), b: R\.words\(/);
    expect(src).toContain(`v: 42, b: "2019"`); expect(src).toContain(`v: R.value(R.get(DATA.games, ["made"]))`);
  });
});

group("headings", () => {
  const ids = (...hs: string[]) => headIds(hs.map((text) => ({ level: 2, text })));
  test("the kit's own ids stand; the other rule's stand beside them", () => {
    expect(ids("6502's bus", "Why", "Why", "Plain words")).toEqual([{ id: "6502s-bus", also: "6502-s-bus" }, { id: "why" }, { id: "why-1", also: "why-2" }, { id: "plain-words" }]);
  });
  test("Japanese has an address; one written on the heading is the only one", () => {
    expect(ids("タイルの話", "4 番のマッパー")).toEqual([{ id: "タイルの話" }, { id: "4", also: "4-番のマッパー" }]);
    expect(headIds([{ level: 2, text: "Tiles", said: "tiles" }, { level: 2, text: "Tiles" }])).toEqual([{ id: "tiles" }, { id: "tiles-1" }]);
  });
  test("no id twice; a heading of marks alone has none; h5 and h6 have the letters' rule", () => {
    expect(ids("Why", "Why", "Why").flatMap((x) => [x.id, x.also ?? ""]).filter(Boolean)).toEqual(["why", "why-1", "why-2", "why-3"]);
    expect(ids("???")).toEqual([{ id: "" }]);
    expect(headIds([{ level: 5, text: "Deep one" }])).toEqual([{ id: "deep-one" }]);
    expect([kitSlug("A `b` c_d"), letterSlug("A `b` c_d")]).toEqual(["a-b-cd", "a-b-c-d"]);
  });
  test("an id on a heading in prose is words, not a value; anywhere else a brace is a value still", () => {
    expect(Object.values(gen(prose("## Tiles {#tiles}\n\nWords.")).words)).toContain("## Tiles {{#tiles}}\n\nWords.");
    expect(fault(prose("See {#tiles} there"))).toContain(`"#" is not part of an expression`);
    expect(fault(`${HEAD}layout:\n  - section: { title: "Tiles {#tiles}", blocks: [] }\n`)).toContain(`"#" is not part of an expression`);
  });
});

group("a line break in a table's cell", () => {
  const T = (cell: string) => `| a |\n|---|\n| ${cell} |\n`;
  test("br alone, in a cell alone, in what a reader typed and in what data holds", () => {
    for (const m of [safeMarked, dataMarked()]) {
      for (const b of ["<br>", "<br/>", "<BR />"]) expect(m.parse(T(`one${b}**two**${b}`)) as string).toContain("<td>one<br><strong>two</strong><br></td>");
      expect(m.parse(T("**a<br>b**")) as string).toContain("<strong>a<br>b</strong>");
      expect(m.parse("one<br>two") as string).toContain("one&lt;br&gt;two");
      expect(m.parse(T(`<br onclick="x()">`)) as string).toContain("&lt;br onclick");
      expect(m.parse(T("<b>x</b>")) as string).toContain("&lt;b&gt;x&lt;/b&gt;");
    }
  });
});

group("an address the server answers", () => {
  test("a pressed link leaves it to the browser: by the config's outside, its query and place aside", () => {
    app(/^\/(archive\/|swarm$)/g);
    expect([served("/swarm"), served("/swarm?x=1#y"), served("/swarm"), served("/archive/a"), served("/lessons"), served("/x?to=/archive/a")]).toEqual([true, true, true, true, false, false]);
    app(); expect(served("/swarm")).toBe(false);
  });
});

test("compile reads no app: a page with lang alone is held to the page file", () => {
  expect(compile([{ name: "x", file: "src/pages/x.page.yaml", text: `${HEAD}data:\n  g: { static: games, export: G, lang: { ja: { static: games-ja, export: G } } }\nlayout:\n  - prose: "{$data.g}"\n` }]).files.get("src/gen/pages/X.tsx")).toContain(`import { G as data_g_ja } from "../../data/games-ja";`);
});
