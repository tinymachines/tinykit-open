// K325, the app language's tap-to-open batch: Press, Tray, Items and Item, Facts, Cards and PictureCard, PillsOne,
// Fetched, and the tiles as two entries (Tiles, TilesMany). What needs no browser:
//
//   1. each compiles from a page file to its component, with the props its entry gives and no function among them;
//   2. tap a row, read more in a drawer: an Item's press gives its id, a Tray drawn under an each closes by setting
//      state, a Tray always has its close button and a name;
//   3. the components draw what they say: rows that open are buttons or links, a missing fact is empty and not 0, a
//      sheet with a second value is a table of three, a toggle is heard as one, the two tiles' shapes;
//   4. what a page file cannot say: a Tray with no label or no close, an Item in a Cards, a picture from another host;
//   5. an app with no page files is untouched: nothing the kit draws at run time reads the registry.
// The browser's half.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { Facts } from "../src/components/Facts";
import { Item, Items } from "../src/components/Item";
import { Press } from "../src/components/Press";
import { TilesMany, TilesOne } from "../src/components/Tiles";
import { REGISTRY } from "../src/registry/index";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (layout: string, state = "") => `page:\n  path: /show\n  title: T\n  description: D\ndata:\n  shown: { static: shown, export: SHOWN }\n${state}layout:\n${layout}`;
const fault = (layout: string, state = ""): string => { try { readPage(page(layout, state), "src/pages/show.page.yaml", "show"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(layout: string, state = ""): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k325-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
  writeFileSync(join(dir, "src/data/shown.ts"), "export const SHOWN = {};\n");
  writeFileSync(join(dir, "src/pages/show.page.yaml"), page(layout, state));
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Show.tsx"), "utf8");
}
const BATCH = ["Press", "Tray", "Items", "Item", "Facts", "Cards", "PictureCard", "PillsOne", "Fetched", "Tiles", "TilesMany"];
const STATE = "state:\n  open: { type: text }\n  more: { type: flag, in: local }\n  pick: { type: one-of, options: [a, b] }\n  some: { type: set, options: [x, y] }\n";
const DRAWER = [
  "  - widget: Items",
  "    label: Rooms",
  "    children:",
  "      - each: $data.shown.rooms",
  "        do:",
  "          - { widget: Item, id: $item.id, title: $item.name, meta: $item.meta, current: \"{$item.id == $state.open}\", on: { press: { set: { open: $event } } } }",
  "  - each: $data.shown.rooms",
  "    where: $item.id == $state.open",
  "    do:",
  "      - widget: Tray",
  "        label: $item.name",
  "        on: { close: { set: { open: \"\" } } }",
  "        children:",
  "          - { widget: Facts, label: Its facts, rows: $item.facts }",
].join("\n") + "\n";

group("item 1: each of the eleven compiles from a page file", () => {
  test("the registry has them, and no prop of theirs is a function", () => {
    for (const n of BATCH) expect(REGISTRY.has(n)).toBe(true);
    for (const n of BATCH) for (const [k, s] of Object.entries(REGISTRY.get(n)!.props)) expect([k, JSON.stringify(s.type)]).not.toContain("fn");
    expect(Object.keys(REGISTRY.get("Press")!.events)).toEqual(["press"]);
    expect(Object.keys(REGISTRY.get("Tray")!.events)).toEqual(["close"]);
    expect(REGISTRY.get("Item")!.events.press!.gives).toBe("text");                            // the row's id
    expect(REGISTRY.get("Tray")!.fixed).toEqual({ close: true });                              // always a close button
    expect(REGISTRY.get("Items")!.children!.only).toEqual(["Item"]);
    expect(REGISTRY.get("Cards")!.children!.only).toEqual(["PictureCard"]);
    expect(REGISTRY.get("Fetched")!.left).toEqual(["failed"]);                                 // an Error: data cannot say it
  });
  test("each to its component, from data", () => {
    const src = app(DRAWER + [
      "  - { widget: Facts, label: Two pumps, a: Old, b: New, rows: $data.shown.pumps }",
      "  - { widget: Press, label: More, pressed: $state.more, on: { press: { set: { more: \"{not $state.more}\" } } } }",
      "  - widget: Cards",
      "    children:",
      "      - each: $data.shown.cards",
      "        do:",
      "          - { widget: PictureCard, title: $item.title, picture: $item.picture, href: $item.href, shape: 4/3 }",
      "  - { widget: PillsOne, label: Pick, items: $data.shown.measures, value: $state.pick, on: { change: { set: { pick: $event } } } }",
      "  - { widget: Tiles, label: One, options: $data.shown.sizes, value: $state.pick, on: { pick: { set: { pick: $event } } } }",
      "  - { widget: TilesMany, label: Some, options: $data.shown.extras, value: $state.some, on: { pick: { set: { some: { toggle: $event } } } } }",
      "  - { widget: Fetched, at: $data.shown.read }",
    ].join("\n") + "\n", STATE);
    expect(src).toContain('import { Item, Items } from "@tinymachines/kit/components/Item";');
    expect(src).toContain('import { TilesMany, TilesOne } from "@tinymachines/kit/components/Tiles";');
    expect(src).toContain('onPress={(event: string) => set({ open: R.text(event) })}');
    expect(src).toContain('current={R.eq(R.get(item, ["id"]), state.open)}');
    expect(src).toContain('<Tray label={R.text(R.get(item, ["name"]))} close={true} onClose={() => set({ open: "" })}>');
    expect(src).toContain('"v":"value?","b":"value?","unit":"text?","href":"own?"');            // a fact's link is the site's own
    expect(src).toContain('onPress={() => set({ more: !R.truthy(state.more) })}');
    expect(src).toContain('picture={R.ownAddr(R.get(item, ["picture"]))}');                    // a picture from data: this site's, or none
    expect(src).toContain('onPick={(event: string) => set({ some: R.toggled(state.some, event) })}');
    expect(src).toContain('<Fetched at={R.text(R.get(DATA.shown, ["read"]))} />');
  });
});

group("item 2 and 3: the components draw what they say", () => {
  test("a row that opens is one button or one link; a row to read is neither", () => {
    let got = "";
    const html = renderToString(h(Items, { label: "Rooms" }, h(Item, { id: "k", title: "Kitchen", meta: "21 C", onPress: (id: string) => { got = id; } }), h(Item, { title: "Porch", href: "/rooms/porch" }), h(Item, { title: "Loft" })));
    expect(html).toContain('<ul class="items" aria-label="Rooms"');
    expect(html).toMatch(/<li class="item opens" data-id="k"><button type="button" class="item-row">/);
    expect(html).toMatch(/<li class="item opens"><a class="item-row" href="\/rooms\/porch">/);
    expect(html).toMatch(/<li class="item"><div class="item-row">/);
    expect(html.match(/item-go/g)?.length).toBe(2);
    expect(got).toBe("");
  });
  test("a fact that is missing is empty, not 0; a second value makes a table of three", () => {
    const one = renderToString(h(Facts, { label: "Pump", rows: [{ k: "Flow", v: 42, unit: "l/min" }, { k: "Made", v: null }, { k: "Zero", v: 0 }] }));
    expect(one).toContain("<dt>Flow</dt><dd>42 l/min</dd>");
    expect(one).toContain("<dt>Made</dt><dd></dd>");
    expect(one).toContain("<dt>Zero</dt><dd>0</dd>");
    expect(one).not.toContain("<table");
    const two = renderToString(h(Facts, { a: "Old", b: "New", rows: [{ k: "Flow", v: 42, b: 55, unit: "l/min", href: "/pumps" }] }));
    expect(two).toContain('<th scope="col">Old</th><th scope="col">New</th>');
    // a value's link is alone in its cell, so it is a standalone link, 44 px tall (the link rule, docs/buttons.md)
    expect(two).toContain('<th scope="row">Flow</th><td><a class="standalone" href="/pumps">42 l/min</a></td><td><a class="standalone" href="/pumps">55 l/min</a></td>');
  });
  test("a press is heard as a toggle only when it is one; the tiles take one or several", () => {
    expect(renderToString(h(Press, { label: "More", onPress: () => {} }))).not.toContain("aria-pressed");
    expect(renderToString(h(Press, { label: "More", onPress: () => {}, pressed: true, tone: "main" }))).toMatch(/class="btn press" data-k="press" aria-pressed="true"/);
    const opts = [{ value: "a", label: "A" }, { value: "b", label: "B" }];
    expect(renderToString(h(TilesOne, { label: "One", options: opts, value: "b", onPick: () => {} })).match(/aria-pressed="true"/g)?.length).toBe(1);
    const many = renderToString(h(TilesMany, { label: "Some", options: opts, value: ["a", "b"], onPick: () => {} }));
    expect(many).toContain('class="tiles many"');
    expect(many.match(/aria-pressed="true"/g)?.length).toBe(2);
  });
});

test("the batch's styles guard every hover, as a phone keeps the last tap hovered", () => {
  const css = readFileSync(join(import.meta.dir, "..", "src/styles/base.css"), "utf8");
  const block = css.slice(css.indexOf("/* v0.3.325, the app language's tap-to-open batch"));
  const hovers = block.split("\n").filter((l) => l.includes(":hover"));
  expect(hovers.length).toBeGreaterThan(0);
  for (const l of hovers) expect(l).toContain("@media (hover: hover)");
});

group("item 4: what a page file cannot say", () => {
  test("a Tray needs its name and its close; it has no way to leave out its close button", () => {
    expect(fault("  - widget: Tray\n    on: { close: { set: { open: \"\" } } }\n    children: [{ prose: Hi }]\n", STATE)).toContain('Tray needs "label"');
    expect(fault("  - widget: Tray\n    label: Hi\n    children: [{ prose: Hi }]\n", STATE)).toContain('Tray needs "on: { close: { set: ... } }"');
    expect(fault("  - widget: Tray\n    label: Hi\n    close: false\n    on: { close: { set: { open: \"\" } } }\n    children: [{ prose: Hi }]\n", STATE)).toContain('"close" is not a prop of Tray');
  });
  test("a container holds only its own; a picture from another host is refused; a press needs its set", () => {
    expect(fault("  - widget: Cards\n    children: [{ widget: Item, title: Hi }]\n")).toContain("Cards holds only PictureCard");
    expect(fault("  - widget: Items\n    children: [{ prose: Hi }]\n")).toContain("Items holds only Item");
    expect(fault("  - { widget: PictureCard, title: Hi, picture: \"//elsewhere.example/a.png\" }\n")).not.toBe("no fault: it read");
    expect(fault("  - { widget: Press, label: Hi }\n")).toContain('Press needs "on: { press: { set: ... } }"');
    expect(fault("  - { widget: Tiles, label: Hi, options: [], value: $state.some, on: { pick: { set: { some: $event } } } }\n", STATE)).not.toBe("no fault: it read");
  });
});

group("item 5: an app with no page files is untouched", () => {
  test("nothing under src/ but the registry imports the registry", () => {
    const hits: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "registry") walk(p); } else if (/\.(ts|tsx)$/.test(f) && /registry/.test(readFileSync(p, "utf8").match(/from\s+"[^"]*"/g)?.join(" ") ?? "")) hits.push(p); } };
    walk(join(import.meta.dir, "..", "src"));
    expect(hits).toEqual([]);
  });
});
