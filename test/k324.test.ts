// K324, the app language's first display batch (agents never used the tap-to-open pieces): PageWindow, Sparkline,
// Lines, Bars, HeatGrid, Meter and Progress, each placed by a page file with data, bindings and set-state events
// alone. What needs no browser:
//
//   1. each compiles from a page file to its component, with the props its entry gives;
//   2. a page in a window: its address held like any address a value has a part in, an empty one when it is no
//      address (drawn as nothing to open), Leave setting the page's state, the frame asked for only when shown;
//   3. what a page file cannot say of them: a function, a prop the entry lacks, a needed prop missing;
//   4. an app with no page files is untouched: nothing the kit draws at run time reads the registry.
// The browser's half.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { PageWindow } from "../src/components/PageWindow";
import { REGISTRY } from "../src/registry/index";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (layout: string, state = "") => `page:\n  path: /show\n  title: T\n  description: D\ndata:\n  shown: { static: shown, export: SHOWN }\n  rows: { api: /api/v1/rows }\n${state}layout:\n${layout}`;
const fault = (layout: string, state = ""): string => { try { readPage(page(layout, state), "src/pages/show.page.yaml", "show"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(layout: string, state = ""): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k324-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
  writeFileSync(join(dir, "src/data/shown.ts"), "export const SHOWN = {};\n");
  writeFileSync(join(dir, "src/pages/show.page.yaml"), page(layout, state));
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Show.tsx"), "utf8");
}
const BATCH = ["PageWindow", "Sparkline", "Lines", "Bars", "HeatGrid", "Meter", "Progress"];

group("item 1: each of the seven compiles from a page file", () => {
  test("the registry has them, with no function among their props and no event but Leave", () => {
    for (const n of BATCH) expect(REGISTRY.has(n)).toBe(true);
    expect(Object.keys(REGISTRY.get("PageWindow")!.events)).toEqual(["leave"]);
    for (const n of BATCH.slice(1)) expect(Object.keys(REGISTRY.get(n)!.events)).toEqual([]);
    expect(REGISTRY.get("Lines")!.left).toEqual(["fmt"]);                                       // a function: left out
    expect(REGISTRY.get("PageWindow")!.left).toEqual(["head"]);                                 // controls of the page's own
  });
  test("each to its component, from data", () => {
    const src = app([
      "  - { widget: Sparkline, label: Gauge, values: $data.shown.readings, ideal: 22, idealLabel: ideal }",
      "  - { widget: Lines, label: Temperature, steps: $data.shown.steps, series: $data.shown.lines, named: true }",
      "  - { widget: Bars, label: Readings, days: $data.shown.days }",
      "  - { widget: HeatGrid, name: Visits, cells: $data.shown.cells, cols: 7 }",
      "  - { widget: Meter, label: Level, value: $data.shown.level, tone: teal, marks: [{ at: 0.5, label: Half }] }",
      "  - { widget: Progress, label: Job, percent: \"{$data.shown.done * 100}\" }",
    ].join("\n") + "\n");
    expect(src).toContain('import { Sparkline } from "@tinymachines/kit/components/Sparkline";');
    expect(src).toContain('import { Lines } from "@tinymachines/kit/components/Charts";');
    expect(src).toContain('import { Bars } from "@tinymachines/kit/components/Bars";');
    expect(src).toContain('import { HeatGrid } from "@tinymachines/kit/components/HeatGrid";');
    expect(src).toContain('import { Meter, Progress } from "@tinymachines/kit/components/Meter";');
    expect(src).toContain('values={R.list(R.get(DATA.shown, ["readings"])).map((x) => R.num(x))}');
    expect(src).toContain('"values":{"list":"number~"}');                                       // a missing reading in a line is a gap
    expect(src).toContain('"v":"number~"');                                                      // and a day not read, an empty bar
    expect(src).toMatch(/tone=\{"teal"\}|tone=\{R\.oneOf/);
  });
});

group("item 2: a page in a window", () => {
  test("a literal address stays as written; one a value has a part in is held, and empty when it is no address", () => {
    expect(app("  - { widget: PageWindow, src: /lang/events, title: Events }\n")).toContain('<PageWindow src={"/lang/events"} title=');
    const picked = app("  - { widget: PageWindow, src: \"/lang/{$state.room}\", title: \"The {$state.room} page\", on: { leave: { set: { room: none } } } }\n",
      "state:\n  room: { type: one-of, options: [none, events, table] }\n");
    expect(picked).toContain('src={R.address(["/lang/", encodeURIComponent(R.text(state.room))].join("")) ?? ""}');
    expect(picked).toContain('onLeave={() => set({ room: "none" })}');
    expect(app("  - { widget: PageWindow, src: $data.shown.page, title: A page }\n")).toContain('src={R.ownAddr(R.get(DATA.shown, ["page"])) ?? ""}');
  });
  test("what a page file may not frame", () => {
    expect(fault("  - { widget: PageWindow, src: \"javascript:alert(1)\", title: X }\n")).toContain("is an address a reader may be sent to");
    expect(fault("  - { widget: PageWindow, src: \"//elsewhere.example/x\", title: X }\n")).toContain("is an address a reader may be sent to");
    // a value that is the whole address is from data: held to this site's own pages, never another host
    expect(app("  - { widget: PageWindow, src: \"{$data.shown.page}\", title: X }\n")).toContain('src={R.ownAddr(R.get(DATA.shown, ["page"])) ?? ""}');
    expect(fault("  - { widget: PageWindow, title: X }\n")).toContain("src");                   // it needs its address
    expect(fault("  - { widget: PageWindow, src: /x, title: X, head: Mine }\n")).toContain("head");
    expect(fault("  - { widget: PageWindow, src: /x, title: X, on: { open: { set: {} } } }\n")).toContain("open");
  });
  test("an empty address draws nothing to open: no frame address, no link", () => {
    const g = globalThis as { location?: unknown }, was = g.location;   // the window works out the frame's address from the page's own
    g.location = { href: "https://app.example/lang/display", origin: "https://app.example" };
    try {
    const html = renderToString(createElement(PageWindow, { src: "", title: "Nothing" }));
    expect(html).not.toContain("<iframe src=");
    expect(html).not.toMatch(/<a /);
    const own = renderToString(createElement(PageWindow, { src: "/lang/events", title: "Events", load: false }));
    expect(own).not.toMatch(/<iframe[^>]* src=/);                                                // not asked until load
    expect(own).toContain('loading="lazy"');                                                     // nor until it is shown
    expect(renderToString(createElement(PageWindow, { src: "/lang/events", title: "Events" }))).toMatch(/<iframe[^>]* src="\/lang\/events\?frame=none"/);
    } finally { g.location = was; }
  });
});

group("item 3: what a page file cannot say", () => {
  test("a function, a prop the entry lacks, a needed prop missing", () => {
    expect(fault("  - { widget: Lines, label: L, steps: [a, b], series: [], fmt: round }\n")).toContain("fmt");
    expect(fault("  - { widget: Sparkline, label: S }\n")).toContain("values");
    expect(fault("  - { widget: HeatGrid, name: H, cells: [1, 2] }\n")).toContain("cols");
    expect(fault("  - { widget: Meter, label: M, value: 1, tone: purple }\n")).toContain("brand, alert, teal");
    expect(fault("  - { widget: Bars, days: [], className: x }\n")).toContain("className");
  });
});

group("item 4: an app with no page files is untouched", () => {
  test("nothing under src/ but the registry itself reads the registry", () => {
    const root = join(import.meta.dir, "../src"), hits: string[] = [];
    const walk = (d: string): void => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "registry") walk(p); } else if (/\.(ts|tsx)$/.test(f) && /registry/.test(readFileSync(p, "utf8").match(/from "[^"]*"/g)?.join(" ") ?? "")) hits.push(p.slice(root.length + 1)); } };
    walk(root);
    expect(hits).toEqual([]);
  });
});
