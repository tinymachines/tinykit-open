// K282, what needs no browser.
//
//   1. a day that is not in the calendar is no date: "2020-02-30" was said as March 1, 2020;
//   2. a plot says how many readings a series has, not how many rows;
//   3. the magnitude badge in the registry, and the band a number is in;
//   4. the records inside a record, each a fold; a value as JSON in a block;
//   5. the app's own form for a tab, which the kit's Not here follows.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { defineApp } from "../src/app";
import { Code } from "../src/components/Code";
import { Fold } from "../src/components/Fold";
import * as R from "../src/lib/pagerun";
import { describe, sayHead } from "../src/lib/seo";
import { REGISTRY } from "../src/registry/index";
import type { FieldsSource } from "../src/types/page";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (data: string, layout: string) => `page:\n  path: /slot\n  title: T\n  description: D\ndata:\n  slot: { api: /api/v1/slot }\n${data}layout:\n${layout}`;
const fault = (data: string, layout: string): string => { try { readPage(page(data, layout), "src/pages/slot.page.yaml", "slot"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(data: string, layout: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k282-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/slot.page.yaml"), page(data, layout));
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Slot.tsx"), "utf8");
}

group("item 1: a day that is not in the calendar", () => {
  test("stays as it is written; a day that is, is said as a day", () => {
    expect(R.fmt.auto("2020-02-30")).toBe("2020-02-30");
    expect(R.fmt.auto("2020-02-29")).toBe("February 29, 2020");
    expect(R.fmt.auto("2021-02-29")).toBe("2021-02-29");                         // not a leap year
    expect(R.fmt.auto("1900-02-29")).toBe("1900-02-29");                         // nor 1900
    expect(R.fmt.auto("2000-02-29")).toBe("February 29, 2000");
    expect(R.fmt.auto("2021-04-31")).toBe("2021-04-31");
    expect(R.fmt.auto("2021-04-30")).toBe("April 30, 2021");
    expect(R.fmt.auto("2021-12-31")).toBe("December 31, 2021");
    for (const no of ["2021-00-10", "2021-13-01", "2021-01-00", "2021-01-32", "0000-00-00"]) expect(R.fmt.auto(no)).toBe(no);
    expect(R.fmt.auto("2021-04-31T10:00:00Z")).toBe("2021-04-31T10:00:00Z");
    expect(R.fmt.auto("2021-04-30T10:00:00Z")).toBe("April 30, 2021, 10:00 UTC");
    // the date and time formatters, and the days between: the same rule
    expect(R.fmt.date("2020-02-30")).toBe("2020-02-30");
    expect(R.fmt.date("2020-02-29")).toBe("Feb 29, 2020");
    expect(R.fmt.time("2021-04-31T10:00:00Z")).toBe("2021-04-31T10:00:00Z");
    expect(R.days("2020-02-28", "2020-02-30")).toBeNull();
    expect(R.days("2020-02-28", "2020-03-01")).toBe(2);
    expect(R.most(["2020-02-30", "2020-02-28"])).toBe("2020-02-28");             // the one that is a day
    // a moment given as a number of milliseconds is as it was
    expect(R.fmt.date(Date.UTC(2020, 1, 29))).toBe("Feb 29, 2020");
  });
});

group("item 3: the magnitude badge, and the band a number is in", () => {
  test("band: by where each of the upper three starts", () => {
    const band = (v: unknown) => R.fmt.band(v, 4, 6, 7);
    expect([0, 3.99, 4, 5.9, 6, 6.99, 7, 9.5].map(band)).toEqual(["low", "low", "medium", "medium", "high", "high", "critical", "critical"]);
    expect(band(-1)).toBe("low");
    expect(band("6.5")).toBe("high");                                            // a plain decimal written as words
    for (const none of [null, undefined, "", "big", "0x10", "1e3", NaN, Infinity, true, [7], {}]) expect(band(none)).toBe("unscored");
    // EF ratings, 0 to 5
    expect([0, 1, 2, 3, 4, 5].map((v) => R.fmt.band(v, 2, 3, 4))).toEqual(["low", "low", "medium", "high", "critical", "critical"]);
  });
  test("what a page file may write, and what the compiler writes", () => {
    const mag = REGISTRY.get("Mag")!;
    expect(mag.props.band!.type).toEqual({ oneOf: ["low", "medium", "high", "critical", "unscored"], fallback: "unscored" });
    const src = app("", "  - widget: Mag\n    value: \"{$data.slot.magnitude|round:1}\"\n    band: \"{$data.slot.magnitude|band:4:6:7}\"\n    small: true\n");
    expect(src).toContain(`<Mag value={R.value(R.fmt.round(R.get(DATA.slot, ["magnitude"]), 1))} band={R.oneOf(R.fmt.band(R.get(DATA.slot, ["magnitude"]), 4, 6, 7), ["low","medium","high","critical","unscored"] as const, "unscored")} small={true} />`);
    expect(fault("", "  - { widget: Mag, value: 7, band: critical }\n")).toBe("no fault: it read");
    expect(fault("", "  - { widget: Mag, value: 7, band: huge }\n")).toContain("\"band\" is one of low, medium, high, critical, unscored");
    expect(fault("", "  - { widget: Mag, value: 7, band: \"{$data.slot.magnitude|band:4:6}\" }\n")).toContain("band takes 3 arguments, not 2");
    expect(fault("", "  - { widget: Mag, value: 7, band: \"{$data.slot.magnitude|band:4:6:7|upper}\" }\n")).toContain("\"band\" is one of low, medium, high, critical, unscored: a value reaches it whole");
    expect(fault("", "  - { widget: Mag, band: low }\n")).toContain("Mag needs \"value\"");
    // the band formatter gives five words: a prop that takes other words is not reached by it
    expect(fault("", "  - widget: Tag\n    tone: \"{$data.slot.magnitude|band:4:6:7}\"\n    text: x\n")).toContain("\"tone\" is one of blue, ochre, teal, grey, deep, tint, and \"band\" gives low, medium, high, critical, unscored as well");
  });
});

group("item 4: the records inside a record, and a value as JSON", () => {
  test("nested: each record inside is a row with its own fields; a record with none, and what is no record, is no row", () => {
    const rec = { name: "Denali", depth_km: 4.2, ga_crosswalk: { ga_id: 77, matched: true, at: "2002-11-03T22:12:41Z" }, track_units: { wind: "kt", pressure: "mb" }, empty: {}, list: [{ a: 1 }], words: "x", nothing: null, deep: { inner: { a: 1 }, plain: 2 } };
    const folds = R.fields([rec], { keys: [], nested: true, labels: { ga_crosswalk: "Crosswalk", ga_id: "GA id" } });
    expect(folds.map((f) => `${f.label}: ${f.rows!.map((r) => `${r.label}=${r.text}`).join(", ")}`)).toEqual(["Crosswalk: GA id=77, matched=yes, at=November 3, 2002, 22:12 UTC", "track_units: wind=kt, pressure=mb", "deep: plain=2"]);
    expect(folds.every((f) => f.text === "")).toBe(true);
    expect(R.fields([rec], { keys: [], nested: true, hide: ["track_units", "deep"] }).map((f) => f.key)).toEqual(["ga_crosswalk"]);
    expect(R.fields([rec], { keys: [], nested: true, limit: 1 }).map((f) => f.key)).toEqual(["ga_crosswalk"]);
    // several records laid over each other, as the plain fields are
    expect(R.fields([{ a: { x: 1 } }, { a: { y: 2 }, b: { z: 3 } }], { keys: [], nested: true }).map((f) => `${f.key}:${f.rows!.map((r) => r.key).join()}`)).toEqual(["a:y", "b:z"]);
    expect(R.fields([null, "words"], { keys: [], nested: true })).toEqual([]);
    // names every object has are no fields, inside as outside
    expect(R.fields([JSON.parse(`{"ok": {"__proto__": {"x": 1}, "constructor": 2, "fine": 3}}`)], { keys: [], nested: true })[0]!.rows!.map((r) => r.key)).toEqual(["fine"]);
  });
  test("what a page file may write: nested, a Fold, a block of code, json", () => {
    const d = readPage(page("  inside: { fields: [$data.slot.summary, $data.slot.dossier], nested: true, hide: [sources], labels: { ga_crosswalk: Crosswalk } }\n", "  - prose: \"{count($data.inside)}\"\n"), "src/pages/slot.page.yaml", "slot").data.inside as FieldsSource;
    expect(d).toMatchObject({ kind: "fields", nested: true, rest: false, keys: [], hide: ["sources"] });
    expect(fault("  inside: { fields: $data.slot, nested: yes please }\n", "  - prose: x\n")).toContain("\"nested\" is true or false");
    expect(fault("  inside: { fields: $data.slot, nested: true, keys: [a] }\n", "  - prose: x\n")).toContain("\"nested\" is true or false: true gives the records inside the record, each with its own fields as rows, for a fold a record. It goes without \"keys\"");
    const src = app("  inside: { fields: $data.slot.dossier, nested: true }\n", "  - each: $data.inside\n    key: key\n    do:\n      - widget: Fold\n        label: \"{$item.label}\"\n        children:\n          - widget: Table\n            rows: $item.rows\n            key: key\n            cols:\n              - { head: Field, field: label }\n              - { head: Value, field: text }\n  - widget: Fold\n    label: The slot as JSON\n    open: true\n    children:\n      - widget: Code\n        label: JSON\n        text: \"{$data.slot|json}\"\n").replace(/"pg\.slot\.[0-9a-f]+"/g, '"KEY"');
    expect(src).toContain(`DATA.inside = R.fields([R.get(DATA.slot, ["dossier"])], { keys: [], nested: true });`);
    expect(src).toContain(`<Fold label={R.text(R.get(item, ["label"]))}>`);
    expect(src).toContain(`<Fold label={R.words("KEY", "The slot as JSON")} open={true}>`);
    expect(src).toContain(`<Code label={R.words("KEY", "JSON")}>{R.fmt.json(DATA.slot)}</Code>`);
    expect(fault("", "  - { widget: Fold, label: Empty }\n")).toContain("Fold needs \"children\"");
    expect(fault("", "  - { widget: Code, label: Empty }\n")).toContain("Code needs \"text\"");
    expect(fault("", "  - widget: Code\n    text: \"{$data.slot|json:2}\"\n")).toContain("json takes 0 arguments, not 1");
  });
  test("json: a value set out on lines, as words; cut where it is too long, and saying so", () => {
    expect(R.fmt.json({ a: 1, b: ["x", null], c: { d: true } })).toBe(`{\n  "a": 1,\n  "b": [\n    "x",\n    null\n  ],\n  "c": {\n    "d": true\n  }\n}`);
    expect(R.fmt.json("words")).toBe(`"words"`);
    expect(R.fmt.json(null)).toBe("null");
    expect(R.fmt.json(undefined)).toBe("");
    const loop: Record<string, unknown> = {}; loop.self = loop;
    expect(R.fmt.json(loop)).toBe("");                                           // what cannot be written is nothing, not a throw
    const big = R.fmt.json({ text: "x".repeat(R.JSON_MOST + 500) });
    expect(big.length).toBeLessThan(R.JSON_MOST + 120);
    expect(big.endsWith(`(cut here: 200,000 of ${(R.JSON_MOST + 500 + 16).toLocaleString("en-US")} characters are shown)`)).toBe(true);
    // in a block of code it is words: markup in a value is shown, not obeyed
    const html = renderToString(createElement(Code, { label: "JSON", children: R.fmt.json({ name: "<img src=x onerror=alert(1)>" }) }));
    expect(html).toContain(`<pre class="code" aria-label="JSON">`);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img");
  });
  test("a fold is the browser's own details: closed unless said, its name the line to press", () => {
    const closed = renderToString(createElement(Fold, { label: "Crosswalk", children: "inside" }));
    expect(closed).toBe(`<details class="fold"><summary>Crosswalk</summary><div class="fold-body">inside</div></details>`);
    expect(renderToString(createElement(Fold, { label: "Open", open: true, children: "inside" }))).toContain(`<details class="fold" open="">`);
    expect(renderToString(createElement(Fold, { label: "<b>x</b>", children: "y" }))).toContain("<summary>&lt;b&gt;x&lt;/b&gt;</summary>");
  });
});

group("item 5: the app's own form for a tab", () => {
  const conf = (tab?: string) => ({ name: "Tremor", title: "Tremor", tagline: "t", site: "https://k282.invalid", logo: "/logo.svg", doors: [], ...(tab !== undefined ? { tab } : {}),
    pages: [{ path: "/", title: "Tremor", description: "Home.", index: true, card: "plain" }, { path: "/dex", title: "The dex", description: "D", index: true, card: "plain" }, { path: "/dex/:kind", title: "The {kind} roster", description: "D", index: true, card: "plain" }] }) as unknown as Parameters<typeof defineApp>[0];
  test("every page's tab, the kit's own Not here among them; a page's own tab still wins; the home page's is the app's name", () => {
    defineApp(conf("{name} | {app}"));
    expect(describe("/dex").title).toBe("The dex | Tremor");
    expect(describe("/dex/eq").title).toBe("The eq roster | Tremor");
    expect(describe("/nowhere").title).toBe("Not here | Tremor");
    expect(describe("/").title).toBe("Tremor");
    sayHead("/dex/eq", "gone");
    expect(describe("/dex/eq").title).toBe("Not here | Tremor");
    sayHead("/dex/eq", { name: "Earthquake" });
    expect(describe("/dex/eq").title).toBe("Earthquake | Tremor");
    sayHead("/dex/eq", { name: "Earthquake", tab: "Earthquake, held back - Tremor" });
    expect(describe("/dex/eq").title).toBe("Earthquake, held back - Tremor");
    sayHead("/dex/eq", null);
    // the app's name may stand anywhere in the form, or not at all
    defineApp(conf("{app}: {name}"));
    expect(describe("/dex").title).toBe("Tremor: The dex");
    defineApp(conf("{name}"));
    expect(describe("/dex").title).toBe("The dex");
  });
  test("left out, or a form that does not say the page's name: the kit's", () => {
    defineApp(conf());
    expect(describe("/dex").title).toBe("The dex · Tremor");
    expect(describe("/nowhere").title).toBe("Not here · Tremor");
    for (const bad of ["Tremor", "{app}", "", "{title} - {app}"]) { defineApp(conf(bad)); expect(describe("/dex").title).toBe("The dex · Tremor"); }
  });
});
