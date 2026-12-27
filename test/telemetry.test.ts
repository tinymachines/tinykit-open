// The telemetry box's workings (lib/telemetry.ts), without a page: when it shows, the frame meter, what a browser
// will say about memory, the Cel Engine's count.
//   bun test ./test
import { describe, expect, test } from "bun:test";
import { celCount, debugFlag, FrameMeter, inExperimental, readMemory, telemetryWhy } from "../src/lib/telemetry";

const store = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const DOORS = [{ id: "home", pages: [{ href: "/" }] }, { id: "experimental", pages: [{ href: "/cast" }, { href: "/scene" }] }];

describe("when the box shows", () => {
  test("?debug=1 sets a flag that stays, ?debug=0 clears it", () => {
    const s = store();
    expect(debugFlag("", s, "app:debug")).toBe(false);
    expect(debugFlag("?debug=1", s, "app:debug")).toBe(true);
    expect(s.m.get("app:debug")).toBe("1");
    expect(debugFlag("", s, "app:debug")).toBe(true);              // the next page, with nothing in its address
    expect(debugFlag("?x=2&debug=on", s, "app:debug")).toBe(true);
    expect(debugFlag("?debug", s, "app:debug")).toBe(true);
    expect(debugFlag("?debug=0", s, "app:debug")).toBe(false);
    expect(s.m.has("app:debug")).toBe(false);
    expect(debugFlag("?debug=maybe", s, "app:debug")).toBe(false);  // a word it does not know changes nothing
  });

  test("with no storage the address alone decides", () => {
    const broken = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => { throw new Error("no"); } };
    expect(debugFlag("?debug=1", broken, "k")).toBe(true);
    expect(debugFlag("", broken, "k")).toBe(false);
    expect(debugFlag("?debug=1", null, "k")).toBe(false);
  });

  test("the Experimental door's pages, and no other", () => {
    expect(inExperimental("/cast", DOORS)).toBe(true);
    expect(inExperimental("/", DOORS)).toBe(false);
    expect(inExperimental("/cast", [{ id: "home", pages: [{ href: "/cast" }] }])).toBe(false);
  });

  test("dev first, then the flag, then the door; nothing otherwise", () => {
    const o = { dev: false, path: "/", search: "", store: store(), key: "k", doors: DOORS };
    expect(telemetryWhy(o)).toBe(null);
    expect(telemetryWhy({ ...o, path: "/scene" })).toBe("experimental");
    expect(telemetryWhy({ ...o, search: "?debug=1" })).toBe("debug");
    expect(telemetryWhy({ ...o, path: "/scene" })).toBe("debug");   // the flag stayed
    expect(telemetryWhy({ ...o, dev: true })).toBe("dev");
    expect(telemetryWhy({ ...o, dev: true, search: "?debug=0" })).toBe("dev");
    expect(telemetryWhy(o)).toBe(null);                             // and it was cleared, even on the dev server
  });
});

describe("the frame meter", () => {
  test("sixty even frames read as sixty a second", () => {
    const m = new FrameMeter();
    expect(m.read()).toBe(null);
    for (let i = 0; i <= 120; i++) m.tick(1000 + (i * 1000) / 60);
    const r = m.read()!;
    expect(r.fps).toBeCloseTo(60, 3);
    expect(r.ms).toBeCloseTo(16.667, 2);
    expect(r.worst).toBeCloseTo(16.667, 2);
  });

  test("a slow frame shows as the worst, and is forgotten a second later", () => {
    const m = new FrameMeter();
    let t = 0;
    for (let i = 0; i < 30; i++) m.tick((t += 16));
    m.tick((t += 120));
    for (let i = 0; i < 10; i++) m.tick((t += 16));
    expect(m.read()!.worst).toBe(120);
    expect(m.read()!.fps).toBeLessThan(60);
    for (let i = 0; i < 70; i++) m.tick((t += 16));
    expect(m.read()!.worst).toBe(16);
    expect(m.read()!.fps).toBeCloseTo(62.5, 3);
  });

  test("a reset forgets the gap across a hidden tab", () => {
    const m = new FrameMeter();
    let t = 0;
    for (let i = 0; i < 30; i++) m.tick((t += 16));
    m.reset();
    t += 60000;
    for (let i = 0; i < 30; i++) m.tick((t += 16));
    expect(m.read()!.worst).toBe(16);
  });
});

describe("what a browser will say", () => {
  test("memory where it is offered, null where it is not", () => {
    expect(readMemory({ memory: { usedJSHeapSize: 20 * 1048576, jsHeapSizeLimit: 4096 * 1048576 } }, { deviceMemory: 8 })).toEqual({ usedMB: 20, limitMB: 4096, deviceGB: 8 });
    expect(readMemory({}, {})).toEqual({ usedMB: null, limitMB: null, deviceGB: null });   // Safari, Firefox
    expect(readMemory(null, null)).toEqual({ usedMB: null, limitMB: null, deviceGB: null });
  });

  test("the Cel Engine's characters and parts, read off its overlay", () => {
    const g = (display: string | null) => ({ getAttribute: (n: string) => (n === "display" ? display : null) });
    const root = { querySelectorAll: (sel: string) => (sel.endsWith(".cel-char") ? [g(null), g(null)] : [g("inline"), g("none"), g(null)]) };
    expect(celCount(root)).toEqual({ characters: 2, parts: 3, shown: 2 });
    expect(celCount({ querySelectorAll: () => [] })).toEqual({ characters: 0, parts: 0, shown: 0 });
  });
});
