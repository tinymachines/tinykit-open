// K326, panels the reader arranges in a page file. No new state type: the layout is kept by components/KeptPanels as
// an app preference, desk.<keep>, and the page's state says only whether the reader is arranging. What needs no
// browser:
//
//   1. a page file's Panels compiles to KeptPanels with its Panels, the arranging an expression of state;
//   2. what a page file cannot say: a keep bound or badly named, a Panel outside a Panels, panels made by an each,
//      two panels with one id, two Panels sharing a keep anywhere in the app;
//   3. the kept layout: the order written until the reader arranges, a stored layout fitted to the panels there are,
//      a stored value that is no layout refused, one preference for a keep however often it is drawn;
//   4. an app with no page files is untouched: nothing the kit draws at run time reads the registry.
// The browser's half.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { compile, writeGen } from "../bin/pagelang/gen";
import { KEEP as READ_KEEP, readPage } from "../bin/pagelang/read";
import { KeptPanels, Panel } from "../src/components/KeptPanels";
import { KEEP, keptLayout } from "../src/lib/desk";
import { REGISTRY } from "../src/registry/index";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (layout: string, path = "/desk") => `page:\n  path: ${path}\n  title: T\n  description: D\nstate:\n  mode: { type: one-of, options: [read, arrange], in: local }\nlayout:\n${layout}`;
const fault = (layout: string): string => { try { readPage(page(layout), "src/pages/desk.page.yaml", "desk"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
const DESK = (keep = "desk") => [
  "  - widget: Panels",
  `    keep: ${keep}`,
  "    arrange: \"{$state.mode == 'arrange'}\"",
  "    cols: 4",
  "    children:",
  "      - { widget: Panel, id: rain, title: Rain, w: 2, children: [{ prose: Wet }] }",
  "      - { widget: Panel, id: river, title: River, children: [{ prose: High }] }",
].join("\n") + "\n";

group("item 1: a Panels compiles to KeptPanels", () => {
  test("the registry has Panels and Panel, with no event and nothing a page file cannot write", () => {
    expect(REGISTRY.get("Panels")!.export).toBe("KeptPanels");
    expect(REGISTRY.get("Panels")!.children!.only).toEqual(["Panel"]);
    expect(Object.keys(REGISTRY.get("Panels")!.events)).toEqual([]);
    expect(REGISTRY.get("Panels")!.props.keep!.bind).toBeUndefined();                        // written, never bound
    expect(READ_KEEP.source).toBe(KEEP.source);                                                // the compiler and the widget agree on a keep name
  });
  test("to KeptPanels and its Panels", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k326-")); temps.push(dir);
    mkdirSync(join(dir, "src/pages"), { recursive: true });
    writeFileSync(join(dir, "src/pages/desk.page.yaml"), page(DESK()));
    writeGen(dir);
    const src = readFileSync(join(dir, "src/gen/pages/Desk.tsx"), "utf8");
    expect(src).toContain('import { KeptPanels, Panel } from "@tinymachines/kit/components/KeptPanels";');
    expect(src).toContain('<KeptPanels keep={"desk"} arrange={R.eq(state.mode, "arrange")} cols={4}>');
    expect(src).toMatch(/<Panel id=\{"rain"\} title=\{R\.words\("pg\.desk\.[0-9a-f]+", "Rain"\)\} w=\{2\}>/);
  });
});

group("item 2: what a page file cannot say", () => {
  test("a keep is written whole and well named", () => {
    expect(fault(DESK("Desk One"))).toContain(`"keep" is the name its layout is kept under`);
    expect(fault(DESK("$state.mode"))).not.toBe("no fault: it read");
    expect(fault(DESK("1desk"))).toContain(`"keep" is the name`);
  });
  test("panels are written out, one id each, and a Panel stands only in a Panels", () => {
    expect(fault("  - { widget: Panel, id: rain, title: Rain, children: [{ prose: Wet }] }\n")).toContain("a Panel stands only straight inside a Panels");
    expect(fault("  - section:\n      - widget: Panels\n        keep: d\n        children:\n          - { widget: Panel, id: a, title: A, children: [{ widget: Panel, id: b, title: B, children: [{ prose: x }] }] }\n")).toContain("a Panel stands only straight inside a Panels");
    expect(fault("  - widget: Panels\n    keep: d\n    children:\n      - when: \"$state.mode == 'read'\"\n        do:\n          - { widget: Panel, id: a, title: A, children: [{ prose: x }] }\n")).toContain("written out, one by one");
    expect(fault("  - widget: Panels\n    keep: d\n    children:\n      - { widget: Panel, id: a, title: A, children: [{ prose: x }] }\n      - { widget: Panel, id: a, title: B, children: [{ prose: y }] }\n")).toContain("two Panels in this Panels have the id a");
    expect(fault("  - widget: Panels\n    keep: d\n    children:\n      - { widget: Panel, id: \"{$state.mode}\", title: A, children: [{ prose: x }] }\n")).not.toBe("no fault: it read");
  });
  test("two Panels in one app never share a keep", () => {
    const err = (() => { try { compile([{ name: "a", file: "src/pages/a.page.yaml", text: page(DESK("desk"), "/a") }, { name: "b", file: "src/pages/b.page.yaml", text: page(DESK("desk"), "/b") }]); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault"; })();
    expect(err).toContain('two Panels keep their layout as "desk"');
    expect(() => compile([{ name: "a", file: "src/pages/a.page.yaml", text: page(DESK("desk-a"), "/a") }, { name: "b", file: "src/pages/b.page.yaml", text: page(DESK("desk-b"), "/b") }])).not.toThrow();
  });
});

group("item 3: the kept layout", () => {
  const draw = (keep: string, arrange = false) => renderToString(h(KeptPanels, { keep, arrange, cols: 4 },
    h(Panel, { id: "rain", title: "Rain", w: 2 }, "wet"), h(Panel, { id: "river", title: "River" }, "high"), h(Panel, { id: "notes", title: "Notes", h: 2 }, "kept")));
  const order = (html: string) => [...html.matchAll(/data-id="([a-z]+)"/g)].map((m) => m[1]).join(",");
  test("the order and sizes written, until the reader arranges", () => {
    const html = draw("test-start");
    expect(order(html)).toBe("rain,river,notes");
    expect(html).toContain("--w:2");
    expect(html).not.toContain('class="handle"');
    expect(draw("test-start", true)).toContain('class="handle"');
  });
  test("a stored layout, fitted to the panels there are; a value that is no layout refused", () => {
    const p = keptLayout("test-kept");
    p.set([{ id: "notes", w: 1, h: 1 }, { id: "gone", w: 3, h: 1 }, { id: "rain", w: 1, h: 1 }]);
    expect(order(draw("test-kept"))).toBe("notes,rain,river");                                   // gone is dropped, river joins at the end
    expect(() => p.set([{ id: "x", w: 0, h: 1 }])).toThrow();
    expect(() => p.set("rain,river" as never)).toThrow();
    expect(keptLayout("test-kept")).toBe(p);                                                     // one preference a keep
    expect(() => keptLayout("Not A Name")).toThrow();
    p.reset();
  });
});

test("item 4: nothing under src/ but the registry imports the registry", () => {
  const hits: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "registry") walk(p); } else if (/\.(ts|tsx)$/.test(f) && /registry/.test(readFileSync(p, "utf8").match(/from\s+"[^"]*"/g)?.join(" ") ?? "")) hits.push(p); } };
  walk(join(import.meta.dir, "..", "src"));
  expect(hits).toEqual([]);
});
