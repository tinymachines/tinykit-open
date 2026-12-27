// Every page's words in the copy files: the rule that finds a word written into a page (bin/inline.ts), the copy
// files as the build writes them out beside /seo.json (bin/copyout.ts), and the rule that every language holds every
// English key.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { inlineWords } from "../bin/inline";
import { flatWords, missingKeys, publishedCopy, recordedWords } from "../bin/copyout";

const found = (tsx: string) => inlineWords(tsx).map((w) => w.text);

describe("a word written into a page is found", () => {
  test("a literal sentence between tags fails, with its line", () => {
    const w = inlineWords(`export function P() {\n  return <article>\n    <p>The time here is kept for every app.</p>\n  </article>;\n}\n`);
    expect(w).toEqual([{ line: 3, text: "The time here is kept for every app." }]);
  });
  test("a quoted string or a plain template as a child", () => {
    expect(found(`const P = () => <p>{"Hello there"}{\`and here\`}</p>;`)).toEqual(["Hello there", "and here"]);
  });
  test("an attribute a reader sees or hears", () => {
    expect(found(`const P = () => <><img alt="A map of the sky" /><input placeholder="Search" /><button aria-label={"Close the panel"} title='Close' /></>;`))
      .toEqual(["A map of the sky", "Search", "Close the panel", "Close"]);
  });
  test("in any script", () => {
    expect(found(`const P = () => <p>こんにちは</p>;`)).toEqual(["こんにちは"]);
  });
  test("words kept in the file, one object a language", () => {
    const w = inlineWords(`const WORDS = {\n  en: { title: "Happy Zeta Day", n: (k: number) => \`\${k} days left\` },\n  es: { title: "Feliz día zeta" },\n  ja: { title: "ゼータの日" },\n};\n`);
    expect(w).toEqual([{ line: 1, text: "words kept here, one object a language (en, es, ja)" }]);
  });
});

describe("what is not a word written into a page", () => {
  test("words read from the copy files", () => {
    expect(found(`const P = () => { const t = useCopy(); return <p title={t("a.b")}>{t("home.title")}</p>; };`)).toEqual([]);
  });
  test("code, keyboard keys, samples and anything marked translate=\"no\"", () => {
    expect(found(`const P = () => <p><code>kit check</code><kbd>Ctrl</kbd><pre>bun run</pre><span translate="no">SysForge</span><b translate="no"><i>Lean</i></b></p>;`)).toEqual([]);
  });
  test("punctuation, digits, symbols and single letters", () => {
    expect(found(`const P = () => <p>· 42 % ζ x {"·"} {"3.14"}</p>;`)).toEqual([]);
  });
  test("a template built from values, class names and other attributes, quoted strings outside JSX", () => {
    expect(found(`const P = ({ n }: { n: number }) => <p className="lede note" data-k="home-note" href="/theme">{\`\${n}\`}</p>; const k = "Not a page word";`)).toEqual([]);
  });
  test("an object keyed by something other than languages, or by one language only", () => {
    expect(found(`const A = { en: { a: "One word" } }; const B = { home: { a: "Home here" }, theme: { a: "Theme there" } }; const C = { en: 1, es: 2 };`)).toEqual([]);
  });
});

describe("the copy files as the build writes them out", () => {
  const files = {
    en: { home: { title: "Home", pages: { one: "{n} page", other: "{n} pages" } } },
    es: { home: { title: "Inicio", pages: { one: "{n} página", other: "{n} páginas" } }, app: { tagline: "El kit" } },
    "en-plain": { home: { title: "Start" } },
  };
  const config = new Map([["app.tagline", "The kit"], ["home.title", "not this one: the copy file wins"]]);
  const pub = publishedCopy(files, config);
  test("one per language, flat, a plural set kept whole", () => {
    expect(Object.keys(pub)).toEqual(["en", "en-plain", "es"]);
    expect(pub.es).toEqual({ lang: "es", words: { "app.tagline": "El kit", "home.pages": { one: "{n} página", other: "{n} páginas" }, "home.title": "Inicio" } });
  });
  test("English carries the config's own words, under the copy file's", () => {
    expect(pub.en!.words).toEqual({ "app.tagline": "The kit", "home.pages": { one: "{n} page", other: "{n} pages" }, "home.title": "Home" });
    expect(pub["en-plain"]!.words).toEqual({ "home.title": "Start" });
  });
  test("the words keep the copy file's order, and the kit's go out only under a page's kit. prefixes (v0.3.220)", () => {
    const kit = { en: { kit: { zoo: { title: "Zoo", lede: "All of it" }, menu: { open: "Menu" } } }, es: { kit: { zoo: { title: "Zoológico" } } } };
    const p = publishedCopy({ en: { b: "B", a: "A" }, es: { b: "B" } }, new Map(), kit, ["home.", "kit.zoo."]);
    expect(Object.keys(p.en!.words)).toEqual(["b", "a", "kit.zoo.title", "kit.zoo.lede"]);
    expect(p.es!.words).toEqual({ b: "B", "kit.zoo.title": "Zoológico" });
    expect(Object.keys(publishedCopy({ en: { a: "A" } }, new Map(), kit, ["home."]).en!.words)).toEqual(["a"]);
  });
  test("flatWords leaves an object that is not a plural set nested", () => {
    expect(flatWords({ a: { other: "x", note: "y" } })).toEqual({ "a.other": "x", "a.note": "y" });
  });
});

describe("every language holds every English key (copy: strict)", () => {
  test("a language that lacks one is named, with the key; a variant is not held to it", () => {
    const pub = publishedCopy({ en: { a: "A", b: "B" }, es: { a: "A" }, ja: { a: "A", b: "B" }, "en-plain": {} }, new Map());
    expect(missingKeys(pub)).toEqual([{ lang: "es", missing: ["b"] }]);
  });
  test("the three languages of the kit's own words hold the same keys", () => {
    const dir = join(import.meta.dir, "../src/copy");
    const files = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => [f.replace(/\.json$/, ""), JSON.parse(readFileSync(join(dir, f), "utf8"))]));
    expect(Object.keys(files).filter((l) => !l.includes("-")).sort()).toEqual(["en", "es", "ja"]);
    expect(missingKeys(publishedCopy(files, new Map()))).toEqual([]);
  });
});

describe("the words kit check recorded, published by kit deploy (v0.3.222)", () => {
  const raw = JSON.stringify({ commit: "abc1234", pages: { "/": ["home.title", "kit.chip.opensIn"], "/zoo": ["kit.zoo.a"], bad: ["x"], "/y": "no" } });
  test("only for the commit being deployed", () => {
    expect(recordedWords(raw, "abc1234")).toEqual({ pages: { "/": ["home.title", "kit.chip.opensIn"], "/zoo": ["kit.zoo.a"] }, why: "" });
    expect(recordedWords(raw, "def5678")).toEqual({ pages: null, why: "out/words.json is of abc1234, not def5678" });
    expect(recordedWords(null, "abc1234").pages).toBeNull();
    expect(recordedWords("{", "abc1234").why).toBe("out/words.json does not parse");
  });
  test("the kit's words a page showed go out with the app's, one key each", () => {
    const kit = { en: { kit: { chip: { opensIn: "Opens in", other: "Not shown" } } } };
    expect(publishedCopy({ en: { home: { title: "Home" } } }, new Map(), kit, ["home.title", "kit.chip.opensIn"]).en!.words).toEqual({ "home.title": "Home", "kit.chip.opensIn": "Opens in" });
  });
});
