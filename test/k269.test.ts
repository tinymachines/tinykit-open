// K269 (QA of the app language), what needs no browser:
//
//   3. a value in a prose link's address or in code is the value itself (a hyphen came out as "&;"), and a
//      hostile one is one part of the address and plain text (lib/valuemarks.ts, lib/safemd.ts, lib/pagerun.ts);
//   4. a page whose path has a parameter has its head with nothing wired (lib/seo.ts, lib/pagehead.ts);
//   5. a page file whose route lies over pages of the app's own is refused (bin/pagelang/gen.ts clashes).
//
// holds 3 and 4 in a browser, on a compiled page.
import { afterAll, describe as group, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineApp } from "../src/app";
import { clashes, compile, pageFiles, writeGen } from "../bin/pagelang/gen";
import * as R from "../src/lib/pagerun";
import { safeMarked } from "../src/lib/safemd";
import { describe } from "../src/lib/seo";
import { carry, inAddress, inPage } from "../src/lib/valuemarks";

const fixtures = join(import.meta.dir, "fixtures/pagelang");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const md = (s: string) => (safeMarked.parse(s, { async: false }) as string).trim();
/** what a browser reads a piece of HTML's character references as */
const read = (html: string) => html.replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

group("item 3: a value in a prose link's address and in code", () => {
  const id = "tornado-2011-04-27_a.b";
  test("an id with hyphens is itself in the address, in a title, in code and in a block of code", () => {
    const v = R.proseValue(id);
    expect(md(`See [the slot](/dex/tornado/${v}) here.`)).toBe(`<p>See <a href="/dex/tornado/${id}">the slot</a> here.</p>`);
    expect(md(`[x](/data/${v}.json "About ${v}")`)).toContain(`href="/data/${id}.json"`);
    expect(read(/title="([^"]*)"/.exec(md(`[x](/data/${v}.json "About ${v}")`))![1]!)).toBe(`About ${id}`);
    expect(read(md(`Its id is \`${v}\`.`))).toBe(`<p>Its id is <code>${id}</code>.</p>`);
    expect(read(md("```\nid: " + v + "\n```"))).toBe(`<pre><code>id: ${id}\n</code></pre>`);
    expect(md(`![a map](/maps/${v}.png)`)).toBe(`<p><img src="/maps/${id}.png" alt="a map"></p>`);
    // and in words, as before
    expect(read(md(`The slot ${v}, as words.`))).toBe(`<p>The slot ${id}, as words.</p>`);
    // no reference to a hyphen is ever what the reader is shown
    for (const out of [md(`[x](/dex/${v})`), md(`\`${v}\``)]) expect(out).not.toContain("&amp;#");
  });
  test("a value is one part of an address: no path, parameter, place, scheme or host of its own", () => {
    const href = (pattern: string, v: string) => /href="([^"]*)"/.exec(md(pattern.replace("{v}", R.proseValue(v))))?.[1] ?? "no link";
    expect(href("[x](/dex/{v})", "a/b")).toBe("/dex/a%2Fb");
    expect(href("[x](/dex/{v})", "../../account")).toBe("/dex/..%2F..%2Faccount");
    expect(href("[x](/dex/{v})", "a?admin=1#top")).toBe("/dex/a%3Fadmin%3D1%23top");
    expect(href("[x](/{v})", "/evil.example.invalid/x")).toBe("/%2Fevil.example.invalid%2Fx");   // "//host" would be another site
    expect(href("[x](/{v})", "\\evil.example.invalid")).toBe("/%5Cevil.example.invalid");          // a browser reads "\" as "/"
    expect(href("[x](/dex/{v})", "two words")).toBe("/dex/two%20words");                           // a space ended the address, and the link was shown as its source
    expect(href("[x](/dex/{v})", "50%")).toBe("/dex/50%25");
    // a value that is the whole address is no address the page may link to: a scheme is never a value's to give
    expect(href("[x]({v})", "javascript:alert(1)")).toBe("no link");
    expect(href("[x]({v})", "https://evil.example.invalid/")).toBe("no link");
    expect(href("[x]({v})", "//evil.example.invalid/")).toBe("no link");
    expect(md(`[the words](${R.proseValue("javascript:alert(1)")})`)).toBe("<p>the words</p>");
    // a picture is drawn from this site only, whatever a value says
    expect(md(`![alt](${R.proseValue("https://evil.example.invalid/p.png")})`)).toBe("<p>alt</p>");
    expect(md(`![alt](/${R.proseValue("/evil.example.invalid/p.png")})`)).toBe(`<p><img src="/%2Fevil.example.invalid%2Fp.png" alt="alt"></p>`);
  });
  test("a hostile value is text wherever it stands: no tag, no attribute, no end to the code, no Markdown of its own", () => {
    const hostile = "`\"><img src=x onerror=alert(1)> **bold** [x](javascript:alert(1)) </code><script>alert(2)</script>";
    const v = R.proseValue(hostile);
    for (const [pattern, tags] of [["Words: {v}", "p"], ["`{v}`", "p code"], ["```\n{v}\n```", "pre code"], ["[x](/dex/{v} \"{v}\")", "p a"], ["# {v}", "h1"], ["**{v}**", "p strong"], ["- {v}", "ul li"], ["| a |\n| - |\n| {v} |", "table thead tr th tbody tr td"]] as const) {
      const out = md(pattern.replaceAll("{v}", v));
      // the only tags are the pattern's own, and each attribute is one the renderer wrote
      expect([...out.matchAll(/<([a-z0-9]+)[\s>]/g)].map((m) => m[1]).join(" ")).toBe(tags);
      expect([...out.matchAll(/\s([a-z-]+)="/g)].map((m) => m[1]).filter((a) => a !== "href" && a !== "title")).toEqual([]);
      expect(out).not.toMatch(/<script|<img|onerror=|javascript:/i);
      if (!pattern.startsWith("[x]")) expect(read(out.replace(/<[^>]+>/g, "")).trim().replace(/^Words: /, "")).toContain(hostile);
    }
    // in the address it is percent codes, and the title holds it whole
    const link = md(`[x](/dex/${v} "${v}")`);
    expect(/href="([^"]*)"/.exec(link)![1]).toBe("/dex/%60%22%3E%3Cimg%20src%3Dx%20onerror%3Dalert%281%29%3E%20%2A%2Abold%2A%2A%20%5Bx%5D%28javascript%3Aalert%281%29%29%20%3C%2Fcode%3E%3Cscript%3Ealert%282%29%3C%2Fscript%3E");
    expect(read(/title="([^"]*)"/.exec(link)![1]!)).toBe(hostile);
  });
  test("line ends and runs of spaces are one space, and a value starts no block", () => {
    expect(read(md(R.proseValue("    four spaces\n\n# not a heading\n- not a list")))).toBe("<p> four spaces # not a heading - not a list</p>");
    expect(md(`${R.proseValue("1. x")}\n${R.proseValue("> y")}`)).toMatch(/^<p>[^<]*<\/p>$/);
  });
  test("a value cannot write a mark of its own with the private characters", () => {
    const smuggled = `a${String.fromCodePoint(0x10ff00 + 60)}script${String.fromCodePoint(0x10ff00 + 62)}${String.fromCodePoint(0x10ff00 + 47)}b`;
    expect(carry(smuggled)).toBe("a\uFFFDscript\uFFFD\uFFFDb");
    expect(md(`[x](/dex/${R.proseValue(smuggled)})`)).toBe(`<p><a href="/dex/a\uFFFDscript\uFFFD\uFFFDb">x</a></p>`);
  });
  test("each mark is carried, read back in a page, and held to a part of an address", () => {
    const marks = " !\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
    expect([...carry(marks)].every((c) => c.codePointAt(0)! >= 0x10ff20 && c.codePointAt(0)! <= 0x10ff7e)).toBe(true);
    expect(read(inPage(carry(marks)))).toBe(marks);
    expect(inAddress(carry(marks))).toBe("%20%21%22%23%24%25%26%27%28%29%2A%2B%2C-.%2F%3A%3B%3C%3D%3E%3F%40%5B%5C%5D%5E_%60%7B%7C%7D~");
    expect(carry("letters and 123 ünï 日本")).toBe(`letters${String.fromCodePoint(0x10ff20)}and${String.fromCodePoint(0x10ff20)}123${String.fromCodePoint(0x10ff20)}ünï${String.fromCodePoint(0x10ff20)}日本`);
  });
  test("Markdown a reader typed is as it was: code as typed, and an address with a reference in it", () => {
    expect(md("`&#45;` and `a-b`")).toBe("<p><code>&amp;#45;</code> and <code>a-b</code></p>");
    expect(md("[x](/a-b_c.d)")).toBe(`<p><a href="/a-b_c.d">x</a></p>`);
    expect(md("[x](javascript:alert(1))")).not.toContain("href");
  });
  test("the compiler writes proseValue for a value in prose, and draws the prose safe", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k269-")); temps.push(dir);
    cpSync(join(fixtures, "app"), dir, { recursive: true });
    writeFileSync(join(dir, "src/pages/filled.page.yaml"), "page:\n  path: /filled/:id\n  title: T\n  description: D\nlayout:\n  - prose: \"See [the slot](/dex/{$param.id}) or `{$param.id}`.\"\n");
    writeGen(dir);
    const line = readFileSync(join(dir, "src/gen/pages/Filled.tsx"), "utf8").split("\n").find((l) => l.includes("<Markdown "))!;
    expect(line).toContain("R.proseValue(");
    expect(line).not.toContain("R.proseSafe(");
    expect(line).toMatch(/\} safe \/>$/);
  });
});

group("item 4: a page whose path has a parameter has its head with nothing wired", () => {
  const PAGES = [
    { path: "/", title: "Home", description: "The home page.", index: true, card: "plain" as const },
    { path: "/things/:id", title: "Thing {id}", description: "What the thing {id} is.", index: true, card: "plain" as const },
    { path: "/things/new", title: "A new thing", description: "Make one.", index: false, card: "plain" as const },
  ];
  const plain = { name: "k269", title: "K269", tagline: "t", site: "https://k269.invalid", logo: "/logo.svg", pages: PAGES, doors: [] } as unknown as Parameters<typeof defineApp>[0];
  test("an app that calls defineApp with its config as it is: the tab is the entry's, with the parameter in it", () => {
    defineApp(plain);   // no withPageHeads: lib/pagerun, which every compiled page loads, has loaded lib/pagehead
    const h = describe("/things/e7");
    expect(h.name).toBe("Thing e7");
    expect(h.description).toBe("What the thing e7 is.");
    expect(h.status).toBe(200);
    expect(h.index).toBe(true);
    expect(h.canonical).toBe("https://k269.invalid/things/e7");
    // a path the table has by its own name is that entry's, and an address no entry has is still Not here
    expect(describe("/things/new").name).toBe("A new thing");
    expect(describe("/things/e7/more").name).toBe("Not here");
    expect(describe("/nothing").status).toBe(404);
  });
  test("the app's own describe is asked first, as before", () => {
    defineApp({ ...plain, describe: (path: string) => (path === "/things/mine" ? { ...describe("/"), name: "The app's own" } : null) } as Parameters<typeof defineApp>[0]);
    expect(describe("/things/mine").name).toBe("The app's own");
    expect(describe("/things/e7").name).toBe("Thing e7");
    defineApp(plain);
  });
});

group("item 5: a page file whose route lies over pages of the app's own", () => {
  const pages = compile(pageFiles(join(fixtures, "app"))).pages;   // /all, /things/:id, /inert/:who, /plain
  const mine = ["/all", "/things/:id", "/inert/:who", "/plain"];
  test("a path with a parameter over a page of the app's own is refused, and says which and what to do", () => {
    expect(clashes(pages, { paths: ["/", "/things/list", ...mine] })).toEqual([
      "src/pages/detail.page.yaml has the path /things/:id, which lies over a page of the app's own (/things/list in src/app.config.ts): the page file's route is asked first, so that page would never show. Give the page file a path no page of the app's own has the shape of (a fixed part of its own, as in /things/item/:id), or make that page a page file too: a page file with no parameter is asked before one with"]);
    const two = clashes(pages, { paths: ["/", "/things/list", "/things/map", "/inert/x", ...mine] });
    expect(two.length).toBe(2);
    expect(two[0]).toContain("lies over 2 pages of the app's own (/things/list, /things/map in src/app.config.ts)");
    expect(two[0]).toContain("so those pages would never show");
    expect(two[1]).toContain("src/pages/inert.page.yaml has the path /inert/:who, which lies over a page of the app's own (/inert/x in");
    // a page of the app's own whose path has a parameter of the same shape answers the same addresses
    expect(clashes(pages, { paths: ["/", "/things/:slug", ...mine] })[0]).toContain("which lies over a page of the app's own (/things/:slug in");
  });
  test("what does not lie under it is not refused: another length, another fixed part, another page file's path", () => {
    expect(clashes(pages, { paths: ["/", "/things", "/things/a/b", "/thing/x", "/zoo", "/zoo/widgets", ...mine] })).toEqual([]);
    expect(clashes(pages, { paths: mine })).toEqual([]);
    expect(clashes(pages, {})).toEqual([]);
  });
  test("kit gen says it for the example of the brief: /zoo/:id over /zoo/widgets and /zoo/links", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k269-")); temps.push(dir);
    cpSync(join(fixtures, "app"), dir, { recursive: true });
    writeFileSync(join(dir, "src/pages/zoo.page.yaml"), "page:\n  path: /zoo/:id\n  title: T\n  description: D\nlayout: []\n");
    const all = compile(pageFiles(dir)).pages;
    const said = clashes(all, { paths: ["/", "/zoo", "/zoo/widgets", "/zoo/links", "/zoo/:id", ...mine] });
    expect(said).toEqual([expect.stringContaining("src/pages/zoo.page.yaml has the path /zoo/:id, which lies over 2 pages of the app's own (/zoo/widgets, /zoo/links in src/app.config.ts)")]);
    expect(said[0]).toContain("as in /zoo/item/:id");
  });
  test("the command itself: kit gen ends in failure with the message, and kit gen --check fails on the same line", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k269-")); temps.push(dir);
    cpSync(join(fixtures, "app"), dir, { recursive: true });
    writeFileSync(join(dir, "src/app.config.ts"), `import { PAGES } from "./gen/pages";\nexport const APP = { site: "https://k269.invalid", doors: [{ id: "main" }], pages: [{ path: "/" }, { path: "/zoo" }, { path: "/zoo/widgets" }, { path: "/zoo/links" }, ...PAGES] };\n`);
    const run = (...args: string[]) => { const r = Bun.spawnSync(["bun", join(import.meta.dir, "../bin/kit.ts"), "gen", ...args], { cwd: dir, stdout: "pipe", stderr: "pipe" }); return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() }; };
    // as the fixture stands its page files lie over nothing
    const fine = run();
    expect(fine.out).not.toContain("lies over");
    expect(fine.code).toBe(0);
    writeFileSync(join(dir, "src/pages/zoo.page.yaml"), "page:\n  path: /zoo/:id\n  title: T\n  description: D\nlayout: []\n");
    const refused = run();
    expect(refused.code).toBe(1);
    expect(refused.out).toContain("kit gen: src/pages/zoo.page.yaml has the path /zoo/:id, which lies over 2 pages of the app's own (/zoo/widgets, /zoo/links in src/app.config.ts)");
    const checked = run("--check");
    expect(checked.code).toBe(1);
    expect(checked.out).toContain("FAIL src/pages/zoo.page.yaml has the path /zoo/:id, which lies over 2 pages of the app's own");
  });
});
