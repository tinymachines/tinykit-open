// The Menu's one definition and its looks (lib/menu): the standard wheel as shipped, an app's override, the looks an
// app offers and the one drawn for a reader, and the roller look drawn with react-dom/server (no window, no effects:
// the faces as the first paint has them).
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { defineApp } from "../src/app";
import { colsOf, looksOf, lookFor, menuDefinition, resolveRoller, ROLLER_STANDARD, type RollerLayout } from "../src/lib/menu";
import { menuLookPref } from "../src/lib/roller";
import { MenuRoller } from "../src/components/MenuRoller";

defineApp({ name: "menutest", title: "Menu test", tagline: "t", site: "https://menutest.invalid", prefix: "mt", logo: "/logo.svg",
  doors: [{ id: "here", title: "Here", hint: "h", pages: [{ href: "/", title: "Home", hint: "h" }] }] } as Parameters<typeof defineApp>[0]);

const ids = (l: RollerLayout) => l.rows.map((r) => r.id);

describe("the standard wheel, as shipped", () => {
  test("its rows in order: the header's buttons, the text size, the glossary helper, the Macros", () => {
    expect(ids(ROLLER_STANDARD)).toEqual(["buttons", "size", "help", "macros"]);
    expect(ROLLER_STANDARD.rows[0]!.cells).toEqual(["apps", "mode", "menu"]);
    expect(ROLLER_STANDARD.rows[1]!.cells).toEqual(["smaller", "percent", "larger"]);
    expect(ROLLER_STANDARD.rows[2]!.cells).toEqual(["explain", "count"]);
  });
  test("it is frozen, so no app's code can change another's wheel", () => {
    expect(Object.isFrozen(ROLLER_STANDARD.rows)).toBe(true);
    expect(Object.isFrozen(ROLLER_STANDARD.rows[3]!.cells[0])).toBe(true);
    expect(() => { (ROLLER_STANDARD.rows as unknown as unknown[]).push({}); }).toThrow();
  });
  test("an app that says nothing gets the standard, as a copy of its own", () => {
    const l = resolveRoller();
    expect(l).toEqual(ROLLER_STANDARD);
    expect(l.rows).not.toBe(ROLLER_STANDARD.rows);
    expect(colsOf(l)).toBe(3);
  });
});

describe("an app's override: only what differs", () => {
  test("a row's cells replaced, the rest kept in place", () => {
    const l = resolveRoller({ rows: { macros: [{ app: "hazel" }, { macro: "lab.next", set: "lab" }] } });
    expect(ids(l)).toEqual(["buttons", "size", "help", "macros"]);
    expect(l.rows[3]!.cells).toEqual([{ app: "hazel" }, { macro: "lab.next", set: "lab" }]);
    expect(l.rows[0]!.cells).toEqual(["apps", "mode", "menu"]);
  });
  test("a row left out, and a row of the app's own added after the standard's", () => {
    const l = resolveRoller({ rows: { help: false, tools: [{ macro: "capture" }] } });
    expect(ids(l)).toEqual(["buttons", "size", "macros", "tools"]);
  });
  test("the order changed; a row not named keeps its place after those named", () => {
    expect(ids(resolveRoller({ order: ["macros", "buttons"] }))).toEqual(["macros", "buttons", "size", "help"]);
  });
  test("a row of four cells widens the wheel to four", () => {
    expect(colsOf(resolveRoller({ rows: { macros: [{ app: "a" }, { app: "b" }, { app: "c" }, { app: "d" }] } }))).toBe(4);
  });
  test("what the kit cannot take stops the app's check, with the reason", () => {
    expect(() => resolveRoller({ rows: { size: ["bigger" as never] } })).toThrow(/"bigger" is not a cell the kit draws/);
    expect(() => resolveRoller({ rows: { macros: [{ app: "Not An Id" }] } })).toThrow(/not an app id/);
    expect(() => resolveRoller({ rows: { macros: [{ macro: "x", run: 1 } as never] } })).toThrow(/does not take/);
    expect(() => resolveRoller({ rows: { macros: [{ app: "a" }, { app: "b" }, { app: "c" }, { app: "d" }, { app: "e" }] } })).toThrow(/5 cells wide; 4 at most/);
    expect(() => resolveRoller({ rows: { buttons: false } })).toThrow(/no row has the "menu" cell/);
    expect(() => resolveRoller({ rows: { macros: [] } })).toThrow(/needs its cells/);
    expect(() => resolveRoller({ order: ["nowhere"] })).toThrow(/not a row/);
    expect(() => resolveRoller({ order: ["size", "size"] })).toThrow(/twice/);
    expect(() => resolveRoller({ rows: { "Bad Id": ["menu"] } })).toThrow(/not a row id/);
  });
});

describe("the looks: an app default and the reader's pick", () => {
  test("an app that says nothing is flat, and offers nothing else: a reader's pick of the roller is not taken", () => {
    expect(looksOf(undefined)).toEqual({ look: "flat", looks: ["flat"] });
    expect(lookFor(undefined, "roller")).toBe("flat");
    expect(lookFor({}, "roller")).toBe("flat");
  });
  test("an app on the roller offers flat too, and the reader's pick wins", () => {
    expect(looksOf({ look: "roller" })).toEqual({ look: "roller", looks: ["roller", "flat"] });
    expect(lookFor({ look: "roller" }, null)).toBe("roller");
    expect(lookFor({ look: "roller" }, "flat")).toBe("flat");
  });
  test("an app may offer the roller while staying flat for a new reader", () => {
    expect(lookFor({ looks: ["flat", "roller"] }, null)).toBe("flat");
    expect(lookFor({ looks: ["flat", "roller"] }, "roller")).toBe("roller");
  });
  test("an app may hold its readers to one look", () => {
    expect(lookFor({ look: "roller", looks: ["roller"] }, "flat")).toBe("roller");
  });
  test("a pick that is no look is not taken; the reader's preference starts as the app's own (null)", () => {
    expect(lookFor({ look: "roller" }, "sideways")).toBe("roller");
    expect(menuLookPref.get()).toBeNull();
  });
});

describe("the Menu's one definition", () => {
  test("its groups are the app's doors; its look and wheel are read with them", () => {
    const d = menuDefinition({ doors: [{ id: "here", title: "Here", pages: [{ href: "/", title: "Home" }] }], menu: { look: "roller", roller: { rows: { help: false } } } });
    expect(d.groups).toEqual([{ id: "here", title: "Here", pages: [{ href: "/", title: "Home" }] }]);
    expect(d.look).toBe("roller");
    expect(d.looks).toEqual(["roller", "flat"]);
    expect(ids(d.roller)).toEqual(["buttons", "size", "macros"]);
  });
  test("an app that says nothing: flat, one look, the standard wheel unused", () => {
    const d = menuDefinition({});
    expect([d.look, d.looks, ids(d.roller)]).toEqual(["flat", ["flat"], ["buttons", "size", "help", "macros"]]);
  });
});

describe("the roller look, as first drawn", () => {
  // a page's address, as the router reads it (no window here)
  (globalThis as unknown as { location: URL }).location ??= new URL("https://menutest.invalid/");
  const kit = {
    apps: createElement("button", { type: "button", className: "head-btn", "aria-label": "Apps" }),
    mode: createElement("button", { type: "button", className: "head-btn", "aria-label": "Mode" }),
    menu: createElement("button", { type: "button", className: "head-btn menu-btn", "aria-label": "Menu" }),
  };
  test("the kit's three buttons are its first face; a row with no cell (no glossary) is no face; the Macros face waits for an app's own macros", () => {
    const html = renderToString(createElement(MenuRoller, { kit, layout: resolveRoller() }));
    const faces = [...html.matchAll(/class="rl-face"[^>]*data-face="([a-z-]+)"/g)].map((m) => m[1]);
    expect(faces).toEqual(["buttons", "size"]);
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuemax="2"');
    expect(html).toMatch(/aria-label="Apps".*aria-label="Mode".*aria-label="Menu"/);
    // only the face that is up can be pressed or reached by Tab
    expect(html).toMatch(/data-face="size"[^>]*inert=""/);
  });
  test("a macro of the app's own fills a cell; one not registered is left out", async () => {
    const { defineMacros } = await import("../src/lib/macros");
    const off = defineMacros([{ id: "hello", label: "Hello", set: "t", run: () => {} }]);
    const html = renderToString(createElement(MenuRoller, { kit, layout: resolveRoller({ rows: { macros: [{ macro: "hello", set: "t" }, { macro: "gone", set: "t" }] } }) }));
    off();
    expect(html).toContain('data-cell="macro:hello"');
    expect(html).not.toContain("macro:gone");
    expect([...html.matchAll(/data-face="([a-z-]+)"/g)].map((m) => m[1]).filter((x, i, a) => a.indexOf(x) === i)).toEqual(["buttons", "size", "macros"]);
  });
});
