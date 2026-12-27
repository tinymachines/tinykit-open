// K327, the shapes that had no widget: Empty, Note, Timeline, HowTo and Gallery, new components placed by a page file
// with data alone. What needs no browser:
//
//   1. each compiles from a page file to its component, with no event and no function among its props;
//   2. each draws what it says: an empty state's way on only with words, a tone said in a word and a glyph, a timeline
//      newest first with the undated last, numbered steps, a gallery's squares named and a picture with no address
//      left out;
//   3. the batch's styles: every hover guarded, nothing that moves;
//   4. an app with no page files is untouched: nothing the kit draws at run time reads the registry.
// The browser's half.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeGen } from "../bin/pagelang/gen";
import { Empty } from "../src/components/Empty";
import { Gallery } from "../src/components/Gallery";
import { HowTo } from "../src/components/HowTo";
import { Note } from "../src/components/Note";
import { Timeline } from "../src/components/Timeline";
import { REGISTRY } from "../src/registry/index";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const BATCH = ["Empty", "Note", "Timeline", "HowTo", "Gallery"];

group("item 1: each of the five compiles from a page file", () => {
  test("the registry has them, with no event and no function", () => {
    for (const n of BATCH) { expect(REGISTRY.has(n)).toBe(true); expect(Object.keys(REGISTRY.get(n)!.events)).toEqual([]); expect(REGISTRY.get(n)!.left).toEqual([]); }
    expect(REGISTRY.get("Note")!.children).toEqual({ as: "text", required: true });
  });
  test("each to its component, from data", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k327-")); temps.push(dir);
    mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
    writeFileSync(join(dir, "src/data/shown.ts"), "export const SHOWN = {};\n");
    writeFileSync(join(dir, "src/pages/show.page.yaml"), [
      "page:\n  path: /show\n  title: T\n  description: D\ndata:\n  shown: { static: shown, export: SHOWN }\nlayout:",
      "  - when: count($data.shown.outages) == 0\n    do:\n      - { widget: Empty, title: Nothing yet, line: Soon., href: /all, link: Everything }",
      "  - { widget: Note, tone: warn, title: Careful, text: \"Hot: {$data.shown.temp} C\" }",
      "  - { widget: Timeline, label: Log, items: $data.shown.log }",
      "  - { widget: HowTo, label: Fit it, steps: $data.shown.steps }",
      "  - { widget: Gallery, label: Pictures, pictures: $data.shown.pictures, shape: 4/3 }",
    ].join("\n") + "\n");
    writeGen(dir);
    const src = readFileSync(join(dir, "src/gen/pages/Show.tsx"), "utf8");
    for (const n of BATCH) expect(src).toContain(`import { ${n} } from "@tinymachines/kit/components/${n}";`);
    expect(src).toContain('href={"/all"}');
    expect(src).toMatch(/<Note tone=\{"warn"\} title=\{R\.words\("pg\.show\.[0-9a-f]+", "Careful"\)\}>/);
    expect(src).toContain('{"when":"text","said":"text?","title":"text","line":"text?","tag":"text?","tone":"text?"}');
    expect(src).toContain('{"title":"text","text":"text?","picture":"own?","alt":"text?"}');      // a step's picture: this site's, or none
    expect(src).toContain('{"src":"own","alt":"text","caption":"text?"}');
    expect(src).toContain('shape={"4/3"}');
  });
});

group("item 2: each draws what it says", () => {
  test("an empty state: its way on only with words for it", () => {
    expect(renderToString(h(Empty, { title: "None", line: "Soon.", href: "/all", link: "Everything" }))).toMatch(/<a class="btn quiet" href="\/all">Everything<\/a>/);
    expect(renderToString(h(Empty, { title: "None", href: "/all" }))).not.toContain("<a");
  });
  test("a callout says its tone in a word and a glyph, as a note", () => {
    for (const [tone, word, glyph] of [["info", "Note", "i"], ["warn", "Warning", "!"], ["alert", "Alert", "×"]] as const) {
      const html = renderToString(h(Note, { tone }, "Words"));
      expect(html).toContain(`role="note"`);
      expect(html).toContain(`<b class="callout-tone">${word}</b>`);
      expect(html).toContain(`aria-hidden="true">${glyph}</span>`);
    }
  });
  test("a timeline newest first, the undated last in their order, a tone the kit lacks grey", () => {
    const html = renderToString(h(Timeline, { items: [
      { when: "2026-12-10", title: "A" }, { when: "later", title: "X" }, { when: "2026-12-16T09:00:00Z", title: "B", said: "16 Dec" }, { when: "never", title: "Y" }, { when: "2026-12-14", title: "C", tag: "done", tone: "bogus" as never },
    ] }));
    expect([...html.matchAll(/<b class="tl-title">(\w)<\/b>/g)].map((m) => m[1]).join("")).toBe("BCAXY");
    expect(html).toContain('<time class="tl-when" dateTime="2026-12-16T09:00:00Z">16 Dec</time>');
    expect(html).toContain('<time class="tl-when">later</time>');
    expect(html).toContain("tag tone grey small");
  });
  test("a how-to numbers its steps; a gallery names its squares and leaves out a picture with no address", () => {
    const how = renderToString(h(HowTo, { steps: [{ title: "One" }, { title: "Two", picture: "/a.png", alt: "A" }] }));
    expect([...how.matchAll(/class="howto-n" aria-hidden="true">(\d)/g)].map((m) => m[1]).join(",")).toBe("1,2");
    expect(how).toContain('alt="A" loading="lazy"');
    const gal = renderToString(h(Gallery, { label: "P", pictures: [{ src: "/a.png", alt: "A", caption: "The A" }, { src: "", alt: "Gone" }, { src: "/b.png", alt: "B" }] }));
    expect(gal.match(/class="gal-thumb"/g)?.length).toBe(2);
    expect(gal).toContain('aria-label="Open the picture: The A"');
    expect(gal).toContain('aria-label="Open the picture: B"');
    expect(gal).not.toContain("<dialog");                                                       // nothing open until a press
  });
});

test("item 3: the batch's styles guard every hover and nothing moves", () => {
  const css = readFileSync(join(import.meta.dir, "..", "src/styles/base.css"), "utf8");
  const block = css.slice(css.indexOf("/* v0.3.327, the shapes with no widget"));
  for (const l of block.split("\n").filter((x) => x.includes(":hover"))) expect(l).toContain("@media (hover: hover)");
  expect(block).not.toMatch(/transition|animation/);
});

test("item 4: nothing under src/ but the registry imports the registry", () => {
  const hits: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "registry") walk(p); } else if (/\.(ts|tsx)$/.test(f) && /registry/.test(readFileSync(p, "utf8").match(/from\s+"[^"]*"/g)?.join(" ") ?? "")) hits.push(p); } };
  walk(join(import.meta.dir, "..", "src"));
  expect(hits).toEqual([]);
});
