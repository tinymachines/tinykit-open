// K273, item 3 of the brief, what needs no browser: a parameter page says its own head once it has its data, is Not
// here (and not for a search engine) for an id nothing has or a source that answers 404, and names sample addresses
// that kit check opens, each with what the page asks for there. holds the head and Not here in a browser, under a
// shell that sets the head as an app's does.
import { afterAll, describe as group, expect, test } from "bun:test";
import ts from "typescript";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { pagePaths, pagesLine, samplesOf } from "../bin/pagepaths";
import { declProblems, standard } from "../bin/pagedata";
import { defineApp } from "../src/app";
import { notFound, type ApiRead } from "../src/lib/pageapi";
import "../src/lib/pagerun";
import { describe, sayHead } from "../src/lib/seo";

const kit = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (head: string, more = "", path = "/dex/:kind") => `page:\n  path: ${path}\n  title: "The {$param.kind} roster"\n  description: "Every slot of {$param.kind}."\n${head}data:\n  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n  about: { api: "/api/v1/dex/{$param.kind}/about" }\n  roster:\n    api: "/api/v1/dex/{$param.kind}"\n    paged: { per: 50, page: $state.page, sort: $state.sort, order: desc }\n    rows: /slots\nstate:\n  page: { type: number, default: 1 }\n  sort: { type: text, default: "-start_utc" }\n${more}layout:\n  - widget: Table\n    rows: $data.roster\n    key: slot_id\n    cols:\n      - { head: Name, field: name }\n`;
const HEADS = "  head:\n    title: \"{$data.kind.display_name}\"\n    description: \"Every {$data.kind.display_name} slot: {$data.kind.n_slots|number} of them.\"\n  lede: \"{$data.kind.holds}\"\n  found: $data.kind\n  samples: [/dex/eq, /dex/active_region]\n";
const reads = (head: string) => readPage(page(head), "src/pages/roster.page.yaml", "roster");
const fault = (head: string, path?: string): string => { try { readPage(page(head, "", path), "src/pages/roster.page.yaml", "roster"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(pages: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k273-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  for (const [n, t] of Object.entries(pages)) writeFileSync(join(dir, `src/pages/${n}.page.yaml`), t);
  writeGen(dir);
  return dir;
}

group("item 3: a parameter page's own head, Not here, and its sample addresses", () => {
  test("what a page file may say: head, lede, found, samples", () => {
    const h = reads(HEADS).page;
    expect(h.said?.title?.parts).toEqual([{ expr: { op: "path", root: "data", path: ["kind", "display_name"] }, formats: [] }]);
    expect(h.said?.description?.parts.length).toBe(5);
    expect(h.lede?.parts.length).toBe(1);
    expect(h.found).toEqual({ op: "path", root: "data", path: ["kind"] });
    expect(h.samples).toEqual(["/dex/eq", "/dex/active_region"]);
    // the title and the description themselves still carry a parameter and nothing else: they are the page table's
    expect(fault("").startsWith("no fault")).toBe(true);
    expect(fault("  head: Earthquake\n")).toContain("\"head\" is the page's name and description once its data is here");
    expect(fault("  head: {}\n")).toContain("\"head\" says a title, a description, or both");
    // (the key this line tried was "tab", which a head now has)
    expect(fault("  head: { title: X, og: Y }\n")).toContain("\"og\" is not something a page's head has. It has title, description");
    expect(fault("  head: { title: \"{$data.nope.name}\" }\n")).toContain("\"$data.nope\" names no source of this page");
    expect(fault("  head: { title: \"{$data.kind.url|link}\" }\n")).toContain("\"link\" makes a link, which only a place that draws");
    expect(fault("  found: $data.nope\n")).toContain("\"$data.nope\" names no source of this page");
    expect(fault("  found: $item.x\n")).toContain("\"$item\" is an item of a list");
  });
  test("sample addresses are addresses of the page itself", () => {
    for (const no of ["/dex", "/dex/eq/more", "/other/eq", "dex/eq", "/dex/", "/dex/..", "/dex/.", "https://other.example/dex/eq", "/dex/a b"]) expect(fault(`  samples: ["${no}"]\n`)).toContain(`"${no}" is not an address of this page: one is /dex/:kind with a value where each parameter is`);
    expect(fault("  samples: /dex/eq\n")).toContain("\"samples\" is a list of addresses of this page: [/dex/one]");
    expect(fault("  samples: []\n")).toContain("\"samples\" is a list of addresses of this page");
    expect(fault("  samples: [/dex/eq, /dex/eq]\n")).toContain("\"samples\" names each address once");
    const plain = (): string => { try { readPage("page:\n  path: /plain\n  title: T\n  description: D\n  samples: [/plain]\nlayout: []\n", "src/pages/p.page.yaml", "p"); } catch (e) { return e instanceof PageFault ? e.what : String(e); } return "no fault"; };
    expect(plain()).toContain("\"samples\" are addresses of a page whose path has a parameter, for kit check to open: /plain has none");
  });
  test("what the compiler writes: the head once every read it rests on has answered, Not here, and nothing drawn of the page then", () => {
    const dir = app({ roster: page(HEADS) });
    const src = readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8"), lines = src.split("\n").map((l) => l.trim());
    const at = (s: string) => lines.findIndex((l) => l.startsWith(s));
    expect(at("const ready = api_kinds.fresh;")).toBeGreaterThan(0);
    // Not here: the roster's own address carries the parameter, so its 404 is one; and the kinds answered with none of that name
    expect(at("const gone = A.notFound(api_roster) || (ready && !R.truthy(DATA.kind));")).toBeGreaterThan(at("const ready"));
    expect(lines[at("R.usePageHead(")]!.replace(/"pg\.roster\.[0-9a-f]+"/, '"KEY"')).toBe(`R.usePageHead(gone ? "gone" : ready ? { name: R.text(R.get(DATA.kind, ["display_name"])), description: R.allSaid([R.get(DATA.kind, ["display_name"]), R.get(DATA.kind, ["n_slots"])]) ? R.words("KEY", "Every {0} slot: {1} of them.", { 0: R.text(R.get(DATA.kind, ["display_name"])), 1: R.fmt.number(R.get(DATA.kind, ["n_slots"])) }) : "" } : null);`);   // Words with a value missing are not said
    expect(at("if (gone) return <NotHere path={R.herePath()} />;")).toBe(at("R.usePageHead(") + 1);
    expect(at("return (")).toBeGreaterThan(at("if (gone) return"));
    // the h1 and the line a reader sees are the data's once it is here, and the page table's words until then (and the
    // page table's words where the data has no value for them: a kind with no name left an empty h1)
    expect(src).toContain(`<h1>{ready && R.allSaid([R.get(DATA.kind, ["display_name"])]) ? R.text(R.get(DATA.kind, ["display_name"])) : R.words("app.pages./dex/:kind.title", "The {kind} roster", { kind: R.text(params["kind"]) })}</h1>`);
    expect(src).toContain(`<p className="lede">{ready && R.allSaid([R.get(DATA.kind, ["holds"])]) ? R.text(R.get(DATA.kind, ["holds"])) : R.words("app.pages./dex/:kind.description",`);
    expect(src).toContain(`import { NotHere } from "@tinymachines/kit/components/NotHere";`);
    // a page with none of these is written as it was: no head of its own, and still Not here for its own source's 404
    const bare = readFileSync(join(app({ roster: page("") }), "src/gen/pages/Roster.tsx"), "utf8");
    expect(bare).not.toContain("const ready");
    expect(bare).toContain("const gone = A.notFound(api_roster);");
    expect(bare).toContain(`R.usePageHead(gone ? "gone" : null);`);
    // a source with no parameter in its address is a failed read like any other, not a page that is not there
    const fixed = readFileSync(join(app({ kinds: "page:\n  path: /dex\n  title: T\n  description: D\ndata:\n  kinds: { api: /api/v1/dex/kinds }\nlayout:\n  - each: $data.kinds\n    do:\n      - prose: x\n" }), "src/gen/pages/Kinds.tsx"), "utf8");
    expect(fixed).not.toMatch(/notFound|usePageHead|NotHere/);
    const nm = join(kit, "node_modules");
    const program = ts.createProgram([join(dir, "src/gen/pages/Roster.tsx")], {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, skipLibCheck: true,
      noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true, resolveJsonModule: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      types: [], baseUrl: kit, noUncheckedSideEffectImports: false,
      paths: { "@tinymachines/kit/lib/*": ["src/lib/*.ts"], "@tinymachines/kit/components/*": ["src/components/*.tsx"], "@tinymachines/kit/pages/*": ["src/pages/*.tsx"], "@tinymachines/kit/types/*": ["src/types/*.ts"], "@tinymachines/kit/styles/*": ["src/styles/*"],
        "react": [join(nm, "@types/react/index.d.ts")], "react/jsx-runtime": [join(nm, "@types/react/jsx-runtime.d.ts")], "zustand": [join(nm, "zustand")], "zustand/*": [join(nm, "zustand/*")], "marked": [join(nm, "marked")] },
    });
    expect(ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith(dir)).map((d) => `${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)).toEqual([]);
  }, 90_000);
  test("a source that answered 404 is told apart from every other failure", () => {
    const read = (over: Partial<ApiRead>): ApiRead => ({ state: "failed", data: undefined, has: false, fresh: false, why: { code: "status", status: 404 }, empty: false, retryIn: 0, again: () => {}, ...over });
    expect(notFound(read({}))).toBe(true);
    for (const no of [{ why: { code: "status" as const, status: 500 } }, { why: { code: "status" as const, status: 403 } }, { why: { code: "network" as const } }, { why: { code: "address" as const } }, { state: "reading" as const, why: null }, { state: "answered" as const, why: null }]) expect(notFound(read(no))).toBe(false);
  });
  test("the head a page says of itself: its name and description from the data, or Not here, kept for its own address", () => {
    defineApp({ name: "k273", title: "K273", tagline: "The tagline.", site: "https://k273.invalid", logo: "/logo.svg", doors: [],
      pages: [{ path: "/", title: "Home", description: "Home.", index: true, card: "plain" }, { path: "/dex/:kind", title: "The {kind} roster", description: "Every slot of {kind}.", index: true, card: "plain" }] } as unknown as Parameters<typeof defineApp>[0]);
    // until the page says anything, the page table's entry with the parameter in it
    expect(describe("/dex/eq")).toMatchObject({ name: "The eq roster", title: "The eq roster · k273", description: "Every slot of eq.", index: true, status: 200, canonical: "https://k273.invalid/dex/eq" });
    sayHead("/dex/eq", { name: "Earthquake", description: "Every Earthquake slot: 22,219 of them." });
    expect(describe("/dex/eq")).toMatchObject({ name: "Earthquake", title: "Earthquake · k273", description: "Every Earthquake slot: 22,219 of them.", index: true, status: 200, canonical: "https://k273.invalid/dex/eq" });
    expect(describe("/dex/eq/")).toMatchObject({ name: "Earthquake" });   // the same address with a slash at its end
    // it is said for one address: another page of the same pattern is not described by it
    expect(describe("/dex/flare").name).toBe("The flare roster");
    expect(describe("/").name).toBe("Home");
    // a name alone keeps the table's description
    sayHead("/dex/eq", { name: "Earthquake" });
    expect(describe("/dex/eq")).toMatchObject({ name: "Earthquake", description: "Every slot of eq." });
    // there is no such page: Not here, not for a search engine, with the app's own words
    sayHead("/dex/nope", "gone");
    expect(describe("/dex/nope")).toMatchObject({ name: "Not here", title: "Not here · k273", index: false, status: 404, canonical: "https://k273.invalid/dex/nope" });
    expect(describe("/dex/nope").description).toBe("There is no page at /dex/nope on k273. Start from the home page: The tagline.");
    expect(describe("/dex/eq").name).toBe("The eq roster");   // one address at a time: the last said
    // taken back when the page goes: the table's entry again; taking back another address's word changes nothing
    sayHead("/dex/eq", null);
    expect(describe("/dex/nope").name).toBe("Not here");
    sayHead("/dex/nope", null);
    expect(describe("/dex/nope").name).toBe("The nope roster");
  });
  test("kit check opens a parameter page at the sample addresses it names, each with what the page asks for there", () => {
    const dir = app({ roster: page(HEADS) });
    const table = readFileSync(join(dir, "src/gen/pages.ts"), "utf8");
    expect(table).toContain(`samples: [{"path":"/dex/eq","reads":["/api/v1/dex/eq/about","/api/v1/dex/eq?desc=true&limit=50&offset=0&sort=start_utc","/api/v1/dex/kinds"]},{"path":"/dex/active_region","reads":["/api/v1/dex/active_region/about","/api/v1/dex/active_region?desc=true&limit=50&offset=0&sort=start_utc","/api/v1/dex/kinds"]}] },`.replace(`"/api/v1/dex/eq/about",`, "").replace(`"/api/v1/dex/active_region/about",`, ""));   // "about" is declared and no block reads it: never asked
    const entry = { path: "/dex/:kind", samples: [{ path: "/dex/eq", reads: ["/api/v1/dex/kinds"] }, { path: "/dex/active_region" }] };
    const pages = [{ path: "/" }, { path: "/dex" }, entry, { path: "/slot/:id" }];
    const p = pagePaths(pages);
    expect(p.paths).toEqual(["/", "/dex", "/dex/eq", "/dex/active_region"]);
    expect(p.skipped).toEqual(["/slot/:id"]);
    expect(pagesLine(p)).toBe("the steps that open every page open 4 pages: 2 with an address of their own in src/app.config.ts and 2 sample addresses of pages with a parameter (/dex/eq, /dex/active_region); not opened, 1 page whose address has a parameter: /slot/:id");
    // an app with no samples reads as it always did
    expect(pagesLine(pagePaths([{ path: "/" }, { path: "/dex" }]))).toBe("the steps that open every page open 2 pages, all with an address of their own in src/app.config.ts; none left out");
    // the data-strict step is given each sample as a page of its own, with its reads
    const declared = [...pages, ...pages.flatMap((x) => samplesOf(x))];
    expect(standard(declared as never).map((x) => x.path)).toEqual(["/", "/dex", "/dex/eq", "/dex/active_region"]);
    expect(declProblems(declared as never)).toEqual([]);
    // what is no sample is not opened: another host, a pattern, a page with no parameter's
    expect(samplesOf({ path: "/dex/:kind", samples: ["//other.example/x", "/dex/:kind", "/dex/*", 7, null, "/dex/ok"] }).map((x) => x.path)).toEqual(["/dex/ok"]);
    expect(samplesOf({ path: "/dex", samples: ["/dex/eq"] })).toEqual([]);
  });
});
