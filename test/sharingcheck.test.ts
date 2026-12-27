// The sharing engine's E3 in kit check (bin/sharingcheck.ts): each page's words recorded as it shows them, with
// nothing declared and nothing to fail; a template's placeholders resolve at the default state in every language or
// fail; a compute route that does not answer its default state fails; the declarations are held to their shapes.
import { describe, expect, test } from "bun:test";
import { computeAt, MAX_ROWS, placeholders, pointer, recordWords, sharingDeclProblems, sharingStep, templateProblems, wordsLines, type SharedPage } from "../bin/sharingcheck";

const FRAME = ["kit.menu.open", "kit.footer.build", "app.pages./zoo.title"];
const opened = (path: string, words: string[]) => ({ path, seen: [], failed: [], rendered: true, why: "", words: [...FRAME, ...words] });

describe("each page's words, recorded as shown (v0.3.222: an app declares nothing)", () => {
  test("the keys each page asked for, in the order it asked, less the frame's (app.* and those on more than half the pages)", () => {
    const r = recordWords([opened("/", ["home.title", "home.lede", "home.title"]), opened("/zoo?n=1", ["kit.zoo.b", "kit.zoo.a"]), opened("/x", [])]);
    expect(r).toEqual({ "/": ["home.title", "home.lede"], "/zoo": ["kit.zoo.b", "kit.zoo.a"], "/x": [] });
  });
  test("a word that follows the data is recorded when the check saw it, and nothing can fail", () => {
    const a = recordWords([opened("/mesh", ["kit.mesh.title"]), opened("/", []), opened("/x", [])]);
    const b = recordWords([opened("/mesh", ["kit.mesh.title", "kit.mesh.fromTo"]), opened("/", []), opened("/x", [])]);
    expect([a["/mesh"], b["/mesh"]]).toEqual([["kit.mesh.title"], ["kit.mesh.title", "kit.mesh.fromTo"]]);
    expect(wordsLines(b, [{ path: "/mesh" }]).every((l) => !l.startsWith("FAIL"))).toBe(true);
  });
  test("a page that still declares words is told the declaration is not read", () => {
    expect(wordsLines({ "/": ["home.title"] }, [{ path: "/", words: ["home."] }])).toEqual([
      "note 1 page still declare words (/): since v0.3.222 the check records them, and the declaration is not read; take it out",
      "OK   1 page' words recorded as shown at the default state (1 keys), for the agent page"]);
  });
  test("the declarations' shapes", () => {
    expect(sharingDeclProblems([{ path: "/b", compute: "/api/v1/c?n=1" }, { path: "/c", template: "../x" }], { method: "drawn" })).toEqual([
      'the app\'s sharing is { method: "template" | "default", card?: name }, not {"method":"drawn"}',
      '/b: compute is a route on the app\'s own host with no query ("/api/v1/calc"), not "/api/v1/c?n=1"',
      '/c: template is a name in sharing/ ("card"), not "../x"',
    ]);
    expect(sharingDeclProblems([{ path: "/", compute: "/api/v1/calc", template: "calc", agent: "home" }], { method: "template" })).toEqual([]);
  });
});

describe("a template's placeholders, as kit-cdn fills them", () => {
  const page: SharedPage = { path: "/calc", reads: ["/data/apps.json", "POST /api/v1/save"], compute: "/api/v1/calc", state: "?n=7" };
  const langs = { en: { "card.tag": "Made here", "home.count": "{n} apps" }, es: { "card.tag": "Hecho aquí" }, ja: {} };
  const got = new Map<string, unknown>([["/data/apps.json", { apps: [{ name: "TinyKit" }] }], ["/api/v1/calc", { result: 42, list: [1] }]]);
  test("every kind resolves", () => {
    const t = "{{t:card.tag}} {{ page.title }} {{page.kicker}} {{page.blurb}} {{app.name}} {{app.host}} {{app.mark}} {{theme.ink}} {{data:/data/apps.json#/apps/0/name}} {{data:/api/v1/calc#/result}}";
    expect(placeholders(t)).toHaveLength(10);
    expect(templateProblems(t, { langs, page, got })).toEqual([]);
  });
  test("each kind of unresolved one fails, by name", () => {
    expect(templateProblems("{{t:nope}} {{t:home.count}} {{page.secret}} {{data:/data/other.json#/a}} {{data:/api/v1/save#/a}} {{data:/data/apps.json#/apps/3}} {{data:/api/v1/calc#/list}} {{oops", { langs, page, got })).toEqual([
      '{{t:nope}}: no word "nope" in the copy, or it is a plural set',
      '{{t:home.count}}: "home.count" needs values the template cannot give',
      "{{page.secret}} is no placeholder kit-cdn fills (t:key, page.title|kicker|blurb, app.name|host|mark, theme.ground|sheet|ink|brand, data:/address#/pointer, data:compute#/pointer, path:compute#/pointer, picture:compute#/pointer, {{#each data:...}}...{{/each}} with row#/pointer)",
      "{{data:/data/other.json#/a}}: /data/other.json is not a read or the compute route the page declares",
      "{{data:/api/v1/save#/a}}: /api/v1/save is not a read or the compute route the page declares",
      "{{data:/data/apps.json#/apps/3}}: #/apps/3 names nothing in /data/apps.json's answer at the default state",
      "{{data:/api/v1/calc#/list}}: #/list is not a word or a number",
      "a placeholder is not closed",
    ]);
  });
  test("a word Spanish lacks reads in English, as the app shows it", () => {
    expect(templateProblems("{{t:card.tag}}", { langs: { en: { "card.tag": "x" }, es: {} }, page, got })).toEqual([]);
  });
  test("pointer follows RFC 6901", () => {
    expect(pointer({ "a/b": { "m~n": [5, 6] } }, "/a~1b/m~0n/1")).toBe(6);
    expect(pointer({ a: 1 }, "/b")).toBeUndefined();
  });
});

describe("the step against a served app", () => {
  const files: Record<string, unknown> = {
    "/seo.json": { copy: { en: "/copy/en.json", es: "/copy/es.json" } },
    "/copy/en.json": { words: { "card.tag": "Made here", "calc.title": "Calc" } },
    "/copy/es.json": { words: { "card.tag": "Hecho aquí" } },
    "/data/apps.json": { apps: [{ name: "TinyKit" }] },
    "/api/v1/calc?n=7": { result: 42 },
  };
  const texts: Record<string, string> = { "/sharing/card.svg": "<svg>{{t:card.tag}} {{page.title}}</svg>", "/sharing/calc.html": "<p>{{data:/api/v1/calc#/result}}</p>" };
  const fake = (miss: string[] = []) => (async (u: string | URL | Request) => {
    const path = String(u).replace("http://app.test", "");
    if (miss.includes(path)) return new Response("no", { status: 404 });
    if (path in files) return Response.json(files[path]);
    if (path in texts) return new Response(texts[path]);
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  const pages: SharedPage[] = [{ path: "/", index: true, words: ["card."] }, { path: "/calc", index: true, words: ["calc."], compute: "/api/v1/calc", state: "?n=7", agent: "calc" }, { path: "/me", index: false }];
  const op = [opened("/", ["card.tag"]), opened("/calc?n=7", ["calc.title"]), opened("/me", [])];
  test("passes when everything resolves and the compute route answers", async () => {
    const r = await sharingStep("http://app.test", pages, { method: "template" }, op, fake());
    expect(r.ok).toBe(true);
    expect(r.words).toEqual({ "/": ["card.tag"], "/calc": ["calc.title"], "/me": [] });
    expect(r.lines.at(-1)).toBe("OK   4 templates and sections filled at their default state in 2 languages; 1 compute route answering their default state");
  });
  test("fails on a template not served, and on a compute route not answering its default state", async () => {
    const r = await sharingStep("http://app.test", pages, { method: "template" }, op, fake(["/sharing/card.svg", "/api/v1/calc?n=7"]));
    expect(r.ok).toBe(false);
    expect(r.lines.filter((l) => l.startsWith("FAIL"))).toEqual([
      "FAIL /: /sharing/card.svg answers 404, not the file",
      "FAIL /calc's compute route /api/v1/calc?n=7 answers 404 at its default state",
      "FAIL /calc: /sharing/card.svg answers 404, not the file",
      "FAIL /calc /sharing/calc.html: {{data:/api/v1/calc#/result}}: /api/v1/calc did not answer with JSON at the default state",
      "FAIL /me: /sharing/card.svg answers 404, not the file",
    ]);
  });
});

describe("v0.3.234: the page's own compute route by name, a part once an item, path data and the head (an app's dex)", () => {
  const page: SharedPage = { path: "/dex/a", compute: "/api/v1/dex/a/view", head: { title: "{{data:compute#/name}}" } };
  const view = { tracks: [{ d: "M1,1L2,2", at: "/a.png" }], photo: "/api/v1/photo.jpg", name: "Alphas", count: "3", land: "M1,1L2,2Z", bars: [{ x: 1, h: 2 }], tags: ["one"], rows: [] as unknown[] };
  const got = new Map<string, unknown>([["/api/v1/dex/a/view", view]]);
  const langs = { en: {} };
  test("every new form resolves at the default state", () => {
    const t = "{{picture:compute#/photo}} {{data:compute#/name}} {{path:compute#/land}} {{#each data:compute#/bars}}<rect x=\"{{row#/x}}\" height=\"{{ row#/h }}\"/>{{/each}}{{#each data:compute#/tags}}{{row}}{{/each}}{{#each data:compute#/rows}}{{row#/anything}}{{/each}}{{#each data:compute#/tracks}}{{path:row#/d}}{{picture:row#/at}}{{/each}}";
    expect(templateProblems(t, { langs, page, got })).toEqual([]);
  });
  test("each kind of wrong one fails, by name", () => {
    const p = (t: string, pg: SharedPage = page) => templateProblems(t, { langs, page: pg, got });
    expect(p("{{data:compute#/name}}", { path: "/x" })).toEqual(["{{data:compute#/name}}: data:compute on a page that names no compute route"]);
    expect(p("{{row#/x}}")).toEqual(["{{row#/x}} is outside an each"]);
    expect(p("{{path:row#/d}}")).toEqual(["{{path:row#/d}} is outside an each"]);
    expect(p("{{#each data:compute#/tracks}}{{path:row#/nope}}{{picture:row#/d}}{{/each}}")).toEqual(["{{path:row#/nope}}: names nothing in an item at the default state",
      '{{picture:row#/d}}: is not a picture\'s address on the app\'s own host ("/...")']);
    expect(p("{{#each data:compute#/bars}}{{row#/nope}}{{row#/x}}{{/each}}")).toEqual(["{{row#/nope}}: names nothing in an item at the default state"]);
    expect(p("{{#each data:compute#/name}}x{{/each}}")).toEqual(["{{#each data:compute#/name}}: is not a list at the default state"]);
    expect(p("{{#each t:x}}x{{/each}}")).toEqual(["{{#each t:x}} repeats over data:<address or compute>#/pointer only"]);
    expect(p("{{#each data:compute#/bars}}x")).toEqual(["an each is not closed, or is inside another"]);
    expect(p("{{#each data:compute#/bars}}{{#each data:compute#/tags}}{{/each}}{{/each}}")).toEqual(["an each is not closed, or is inside another"]);
    expect(p("{{path:compute#/name}}")).toEqual([`{{path:compute#/name}}: is not path data (path letters, numbers, spaces and commas, at most 300000)`]);
    expect(p("{{picture:compute#/name}}")).toEqual(['{{picture:compute#/name}}: is not a picture\'s address on the app\'s own host ("/...")']);
    expect(p("{{picture:compute#/bars}}")).toEqual(['{{picture:compute#/bars}}: is not a picture\'s address on the app\'s own host ("/...")']);
    expect(p("{{path:compute#/bars}}")).toEqual([`{{path:compute#/bars}}: is not path data (path letters, numbers, spaces and commas, at most 300000)`]);
    const long = new Map<string, unknown>([["/api/v1/dex/a/view", { ...view, bars: Array.from({ length: MAX_ROWS + 1 }, () => ({ x: 1, h: 1 })) }]]);
    expect(templateProblems("{{#each data:compute#/bars}}{{row#/x}}{{/each}}", { langs, page, got: long })).toEqual([`{{#each data:compute#/bars}}: has ${MAX_ROWS + 1} items at the default state, over ${MAX_ROWS}`]);
  });
  test("the head's shape, and the head filled in the step", async () => {
    expect(sharingDeclProblems([{ path: "/a", head: { title: "x", nope: "y" } }, { path: "/b", head: "x" }], undefined)).toEqual([
      '/a: head is { title?, blurb?, said?, canonical?, index?, view? }, each words with the card\'s placeholders, not {"title":"x","nope":"y"}',
      '/b: head is { title?, blurb?, said?, canonical?, index?, view? }, each words with the card\'s placeholders, not "x"']);
    const fake = (async (u: string | URL | Request) => {
      const path = String(u).replace("http://app.test", "");
      if (path === "/seo.json") return Response.json({ copy: { en: "/copy/en.json" } });
      if (path === "/copy/en.json") return Response.json({ words: {} });
      if (path === "/api/v1/dex/a/view") return Response.json(view);
      return new Response("no", { status: 404 });
    }) as typeof fetch;
    const ok = await sharingStep("http://app.test", [page], undefined, [opened("/dex/a", [])], fake);
    expect([ok.ok, ok.lines.at(-1)]).toEqual([true, "OK   1 template and section filled at their default state in 1 language; 1 compute route answering their default state"]);
    const bad = await sharingStep("http://app.test", [{ ...page, head: { blurb: "{{data:compute#/said}}" } }], undefined, [opened("/dex/a", [])], fake);
    expect(bad.lines.filter((l) => l.startsWith("FAIL"))).toEqual(["FAIL /dex/a head.blurb: {{data:compute#/said}}: #/said names nothing in /api/v1/dex/a/view's answer at the default state"]);
  });
  test("v0.3.235: a page's structured data (ld, where json: puts in a value as it is), and a pattern's compute route at its sample", async () => {
    expect(sharingDeclProblems([{ path: "/a", ld: "Bad Name" }, { path: "/c/:id", compute: "/api/v1/c/:id" }, { path: "/d/:id", compute: "/api/v1/d/:id", sample: "../x" },
      { path: "/e/:id", compute: "/api/v1/e/:id", sample: "e1" }, { path: "/f/:id" }], undefined)).toEqual([
      '/a: ld is a name in sharing/ ("dex", for sharing/dex.json), not "Bad Name"',
      '/c/:id: a pattern with a compute route names a sample part to check it at (sample: "abc"), letters, digits, _ and -',
      '/d/:id: a pattern with a compute route names a sample part to check it at (sample: "abc"), letters, digits, _ and -']);
    expect(computeAt({ path: "/e/:id", compute: "/api/v1/e/:id/view", sample: "e1" })).toBe("/api/v1/e/e1/view");
    expect(computeAt({ path: "/e", compute: "/api/v1/e" })).toBe("/api/v1/e");
    const p = (t: string, ld = false) => templateProblems(t, { langs, page, got, ld });
    expect(p('{"x": {{json:compute#/bars}}}', true)).toEqual([]);
    expect(p('{"x": {{json:compute#/nope}}}', true)).toEqual(["{{json:compute#/nope}}: #/nope names nothing in /api/v1/dex/a/view's answer at the default state"]);
    expect(p("<svg>{{json:compute#/bars}}</svg>")).toEqual(["{{json:compute#/bars}} is only for a page's structured data (ld)"]);
    const fake = (async (u: string | URL | Request) => {
      const path = String(u).replace("http://app.test", "");
      if (path === "/seo.json") return Response.json({ copy: { en: "/copy/en.json" } });
      if (path === "/copy/en.json") return Response.json({ words: {} });
      if (path === "/api/v1/things/t1") return Response.json({ name: "T1", where: { a: 1 } });
      if (path === "/sharing/thing.json") return new Response('{"@type": "Thing", "name": "{{data:compute#/name}}", "where": {{json:compute#/where}}}');
      return new Response("no", { status: 404 });
    }) as typeof fetch;
    const thing = { path: "/things/:id", compute: "/api/v1/things/:id", sample: "t1", ld: "thing", head: { title: "{{data:compute#/name}}", index: "true" } };
    const ok = await sharingStep("http://app.test", [thing], undefined, [], fake);
    expect([ok.ok, ok.lines.at(-1)]).toEqual([true, "OK   3 templates and sections filled at their default state in 1 language; 1 compute route answering their default state"]);
    const bad = await sharingStep("http://app.test", [{ ...thing, sample: "t2" }], undefined, [], fake);
    expect(bad.lines.filter((l) => l.startsWith("FAIL"))[0]).toBe("FAIL /things/:id's compute route /api/v1/things/t2 answers 404 at its default state");
  });
});
