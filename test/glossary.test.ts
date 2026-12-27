// The glossary helper's words (lib/glossary.ts): the file read and checked, a spelling scrubbed, and the matcher:
// whole words, the longest phrase, hyphens and plurals, capitals, other languages, and its cost.
import { describe, expect, test } from "bun:test";
import { compile, idOf, languagesOf, pick, readGlossary, scrub, type Glossary } from "../src/lib/glossary.ts";

const read = (data: unknown): Glossary => { const r = readGlossary(data); expect(r.problems).toEqual([]); return r.glossary!; };
const LAB = read({ terms: [
  { term: "LoRA", also: ["low-rank adapter", "adapter"], def: "A small pair of matrices trained beside a frozen weight.", link: "/glossary#lora" },
  { term: "rank", def: "How many directions an adapter may change." },
  { term: "frozen weight", def: "A weight that is not trained." },
  { term: "OTHER", def: "One of the five decisions of the wide test.", where: "docs/FACTORS.md" },
  { term: "GPU", def: "A graphics card." },
  { term: "Qwen3-0.6B", def: "The small model." },
  { term: "q, v", def: "The query and value matrices." },
  { term: "bias", def: "A number added after the weights.", plural: false },
  { term: "café", def: "Where the work is talked over." },
  { term: "model's head", def: "The last layer." },
] });
const found = (text: string, g = LAB, lang = "en") => compile(g, lang).find(text).map((h) => `${text.slice(h.start, h.end)}=${h.id}`);

describe("a spelling scrubbed", () => {
  test("accents off, capitals down, quotes straight, hyphens and dashes as spaces, hidden characters out, spaces single", () => {
    expect(scrub("  Low\u2011Rank   ADAPTER ")).toBe("low rank adapter");
    expect(scrub("Café")).toBe("cafe");
    expect(scrub("cafe\u0301")).toBe("cafe");
    expect(scrub("model\u2019s")).toBe("model's");
    expect(scrub("ad\u00adap\u200bter")).toBe("adapter");
    expect(scrub("snake_case\u2014and\u2013dashes")).toBe("snake case and dashes");
    expect(scrub("ＡＢ")).toBe("ab");   // full-width letters are the letters
    expect(idOf("Low-rank adapter")).toBe("low-rank-adapter");
    expect(idOf("q, v")).toBe("q-v");
  });
});

describe("the file", () => {
  test("is a list of terms, each a name and a definition; what else a term says is ignored", () => {
    expect(LAB.terms).toHaveLength(10);
    expect(LAB.terms[0]).toEqual({ id: "lora", term: "LoRA", also: ["low-rank adapter", "adapter"], def: "A small pair of matrices trained beside a frozen weight.", link: "/glossary#lora", plural: true });
    expect(LAB.terms[3]).toEqual({ id: "other", term: "OTHER", also: [], def: "One of the five decisions of the wide test.", plural: true });
    expect(LAB.format).toBe("text");
    expect(read([{ term: "a word", def: "b" }]).terms.map((t) => t.id)).toEqual(["a-word"]);   // a bare list is one too
    expect(read({ format: "markdown", about: "The lab's words.", terms: [{ term: "a", def: "b", id: "first" }] })).toEqual({ about: "The lab's words.", format: "markdown", terms: [{ id: "first", term: "a", also: [], def: "b", plural: true }] });
  });
  const cases: [string, unknown, string[]][] = [
    ["no list of terms", { words: [] }, [""]],
    ["a term that is not keys and values", { terms: ["LoRA"] }, ["terms[0]"]],
    ["a term with no name", { terms: [{ def: "x" }] }, ["terms[0].term"]],
    ["a term with no definition", { terms: [{ term: "x" }] }, ["terms[0].def"]],
    ["an empty definition", { terms: [{ term: "x", def: " " }] }, ["terms[0].def"]],
    ["spellings that are not a list of words", { terms: [{ term: "x", def: "y", also: "z" }] }, ["terms[0].also"]],
    ["a link that is not an address", { terms: [{ term: "x", def: "y", link: 3 }] }, ["terms[0].link"]],
    ["a plural that is not yes or no", { terms: [{ term: "x", def: "y", plural: "no" }] }, ["terms[0].plural"]],
    ["an id with a space", { terms: [{ term: "x", def: "y", id: "a b" }] }, ["terms[0].id"]],
    ["a language that is no code", { terms: [{ term: { english: "x" }, def: "y" }] }, ["terms[0].term.english"]],
    ["a definition missing in a language named", { terms: [{ term: "x", def: { en: "y", es: "" } }] }, ["terms[0].def.es"]],
    ["a format there is not", { format: "html", terms: [{ term: "x", def: "y" }] }, ["format"]],
    ["two terms of one name", { terms: [{ term: "Rank", def: "a" }, { term: "rank", def: "b" }] }, ["terms[1].term"]],
    ["two terms of one id", { terms: [{ term: "a", def: "a", id: "x" }, { term: "b", def: "b", id: "x" }] }, ["terms[1].id"]],
    ["a spelling that is another term's", { terms: [{ term: "LoRA", also: ["adapter"], def: "a" }, { term: "Adapter", def: "b" }] }, ["terms[1]"]],
    ["a spelling that is another term's once scrubbed", { terms: [{ term: "low-rank", def: "a" }, { term: "Low Rank", def: "b", id: "lr2" }] }, ["terms[1]"]],
    ["a spelling that is another term's in one language only", { terms: [{ term: { en: "frozen", es: "fijo" }, def: "a" }, { term: { en: "fixed", es: "fijo" }, def: "b" }] }, ["terms[1]"]],
  ];
  for (const [what, data, keys] of cases) test(what, () => {
    const r = readGlossary(data);
    expect(r.problems.map((p) => p.key)).toEqual(keys);
    for (const p of r.problems) expect(p.message.startsWith(p.key ? `${p.key}: ` : "A glossary")).toBe(true);
    expect(r.glossary).toBeNull();
  });
  test("a spelling that is another term's is said with both", () => {
    expect(readGlossary({ terms: [{ term: "LoRA", also: ["adapter"], def: "a" }, { term: "Adapter", def: "b" }] }).problems[0]!.message).toBe('terms[1]: "Adapter" is a spelling of terms[0] ("LoRA") too.');
  });
});

describe("finding terms in a text", () => {
  test("whole words only", () => {
    expect(found("The rank is 8.")).toEqual(["rank=rank"]);
    expect(found("A ranking, a frank word, rankle.")).toEqual([]);
    expect(found("rank")).toEqual(["rank=rank"]);
    expect(found("(rank) rank, rank; \"rank\" rank.")).toHaveLength(5);
  });
  test("the longest phrase wins, and a word is one term's only", () => {
    expect(found("A low-rank adapter beside each frozen weight.")).toEqual(["low-rank adapter=lora", "frozen weight=frozen-weight"]);
    expect(found("The adapter has rank 8.")).toEqual(["adapter=lora", "rank=rank"]);
    expect(found("low rank, and then an adapter")).toEqual(["rank=rank", "adapter=lora"]);
    // of spellings that begin with the same word, the longest that is there
    const g = read({ terms: [{ term: "frozen", def: "a" }, { term: "frozen weight", def: "b" }, { term: "frozen weight decay", def: "c" }] });
    expect(found("frozen, a frozen weight, and frozen weight decay; frozen weights decay", g)).toEqual(["frozen=frozen", "frozen weight=frozen-weight", "frozen weight decay=frozen-weight-decay", "frozen weights=frozen-weight"]);
  });
  test("a phrase's words may be parted by spaces or a hyphen, written or not, and by nothing else", () => {
    for (const t of ["low-rank adapter", "low rank adapter", "Low\u2011Rank\nAdapter", "low  rank\u00a0adapter", "low-rank-adapter"]) expect(found(t)).toEqual([`${t}=lora`]);
    expect(found("too low. Rank adapter")).toEqual(["Rank=rank", "adapter=lora"]);
    expect(found("low, rank adapter")).toEqual(["rank=rank", "adapter=lora"]);
    // a term written with a mark between its words is found with it, and not without
    expect(found("on q, v at rank 8")).toEqual(["q, v=q-v", "rank=rank"]);
    expect(found("on q,v and q v")).toEqual(["q,v=q-v"]);
    expect(found("Qwen3-0.6B and qwen3 0.6b, not Qwen3 or 0.6B alone.")).toEqual(["Qwen3-0.6B=qwen3-0-6b", "qwen3 0.6b=qwen3-0-6b"]);
  });
  test("case, accents and curly quotes do not matter", () => {
    expect(found("LORA, lora and Lora")).toEqual(["LORA=lora", "lora=lora", "Lora=lora"]);
    expect(found("At the cafe, the CAFÉ, the cafe\u0301")).toEqual(["cafe=cafe", "CAFÉ=cafe", "cafe\u0301=cafe"]);
    expect(found("the model\u2019s head and the model's head")).toEqual(["model\u2019s head=model-s-head", "model's head=model-s-head"]);
  });
  test("a plural where it is safe, and a possessive; not where the term says no, and not a plural there is not", () => {
    expect(found("Two adapters, their ranks, the frozen weights.")).toEqual(["adapters=lora", "ranks=rank", "frozen weights=frozen-weight"]);
    expect(found("The adapter's rank; LoRA\u2019s cost.")).toEqual(["adapter's=lora", "rank=rank", "LoRA\u2019s=lora"]);
    expect(found("bias, biases")).toEqual(["bias=bias"]);
    const g = read({ terms: [{ term: "matrix", def: "a" }, { term: "entry", def: "b" }, { term: "box", def: "c" }, { term: "as", def: "d" }, { term: "pass", def: "e" }] });
    expect(found("matrices, entries, boxes, a pass, passes", g)).toEqual(["entries=entry", "boxes=box", "pass=pass", "passes=pass"]);
    // a word of two letters has no plural looked for
    const short = read({ terms: [{ term: "id", def: "a" }, { term: "op", def: "b" }] });
    expect(found("an id, two ids, an op, ops", short)).toEqual(["id=id", "op=op"]);
    expect(found("ass, as", g)).toEqual(["as=as"]);
    // a word that ends in ss is no plural, and a name that ends in a figure has none
    const odd = read({ terms: [{ term: "bos", def: "a" }, { term: "E12", def: "b" }] });
    expect(found("a bos, the boss, an E12, two E12s", odd)).toEqual(["bos=bos", "E12=e12"]);
    // only a phrase's last word
    expect(found("frozens weight", LAB)).toEqual([]);
  });
  test("a spelling written all in capitals is found only in capitals, with a small s for more than one", () => {
    expect(found("OTHER is not the other; Other neither.")).toEqual(["OTHER=other"]);
    expect(found("One GPU, two GPUs, a gpu, GPUS.")).toEqual(["GPU=gpu", "GPUs=gpu"]);
    expect(found("The GPU's fan.")).toEqual(["GPU's=gpu"]);
  });
  test("where a term is found is where it is in the text as written", () => {
    const text = "  A  low\u2011rank adapter.", [h] = compile(LAB).find(text);
    expect([h!.start, h!.end, text.slice(h!.start, h!.end)]).toEqual([5, 21, "low\u2011rank adapter"]);
    expect(compile(LAB).find("")).toEqual([]);
    expect(compile(read({ terms: [] })).find("anything at all")).toEqual([]);
  });
});

describe("other languages", () => {
  const G = read({ terms: [
    { term: { en: "frozen", es: "congelado" }, also: { en: ["held"], es: ["fijo", "congelada"] }, def: { en: "Not trained.", es: "No se entrena." } },
    { term: "LoRA", def: { en: "A small adapter.", ja: "小さなアダプター。" } },
    { term: { en: "weight", ja: "重み" }, def: { en: "A number the model learns.", ja: "モデルが学習する数値。" } },
  ] });
  test("a value by language: its own, its base's, the English, the first there is", () => {
    expect(pick({ en: "a", es: "b" }, "es")).toBe("b");
    expect(pick({ en: "a", es: "b" }, "es-MX")).toBe("b");
    expect(pick({ en: "a", es: "b" }, "ja")).toBe("a");
    expect(pick({ es: "b", ja: "c" }, "fr")).toBe("b");
    expect(pick("a", "es")).toBe("a");
    expect(languagesOf(G).sort()).toEqual(["en", "es", "ja"]);
    expect(languagesOf(LAB)).toEqual(["en"]);
  });
  test("a page in a language is read with that language's spellings and definitions, and the English names too", () => {
    const es = compile(G, "es");
    expect(es.find("El peso congelado, la capa congelada, lo fijo y lo frozen.").map((h) => h.id)).toEqual(["frozen", "frozen", "frozen", "frozen"]);
    expect(es.entry("frozen")).toEqual({ id: "frozen", term: "congelado", def: "No se entrena." });
    expect(es.entry("lora")).toEqual({ id: "lora", term: "LoRA", def: "A small adapter." });   // no Spanish: the English
    expect(compile(G, "en").find("fijo y congelado")).toEqual([]);
    expect(compile(G, "en").entries.map((e) => e.term)).toEqual(["frozen", "LoRA", "weight"]);
  });
  test("a spelling in a script that parts no words is found wherever it is written", () => {
    const ja = compile(G, "ja"), text = "モデルの重みはLoRAで学習します。";
    expect(ja.find(text).map((h) => `${text.slice(h.start, h.end)}=${h.id}`)).toEqual(["重み=weight", "LoRA=lora"]);
    expect(ja.entry("weight")).toEqual({ id: "weight", term: "重み", def: "モデルが学習する数値。" });
    expect(compile(G, "en").find(text).map((h) => h.id)).toEqual(["lora"]);
  });
});

describe("its cost", () => {
  test("a long page is read in one pass: 20,000 words against 500 terms, well inside a tenth of a second a thousand words", () => {
    const names = Array.from({ length: 500 }, (_, i) => `term${i} of the lab`), g = read({ terms: names.map((term, i) => ({ term, also: [`alias${i}`], def: "x" })) });
    const filler = ["the", "work", "went", "on", "with", "a", "term7", "of", "the", "lab", "and", "alias33", "then", "of", "the", "day"];
    const text = Array.from({ length: 20000 }, (_, i) => filler[i % filler.length]).join(" ");
    const m = compile(g), t0 = performance.now(), hits = m.find(text), ms = performance.now() - t0;
    expect(hits.length).toBe(2 * 1250);
    expect(hits.slice(0, 2).map((h) => h.id)).toEqual(["term7-of-the-lab", "term33-of-the-lab"]);
    expect(ms).toBeLessThan(2000);
  });
});
