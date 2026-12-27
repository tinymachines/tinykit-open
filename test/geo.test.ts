// The zooming map's geometry: the kit's .geo files decoded (the land, the borders, the places), the globe's
// projection and its inverse, the edge for a ring that goes behind, and culling.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodePlaces, decodeShapes, mayShow, MAX_K, project, projector, wholeEarth } from "../src/lib/geo";

const file = (n: string) => new Uint8Array(readFileSync(join(import.meta.dir, "../src/data/geo", `${n}.geo`)));

describe("the kit's .geo files", () => {
  test("the land at both levels, its boxes inside the Earth's", () => {
    for (const n of ["land-50", "land-10"]) {
      const f = decodeShapes(file(n));
      expect(f.kind).toBe("rings");
      expect(f.shapes.length).toBeGreaterThan(500);
      for (const s of f.shapes) { expect(s.box[0]).toBeGreaterThanOrEqual(-180.01); expect(s.box[2]).toBeLessThanOrEqual(180.01); expect(s.box[1]).toBeGreaterThanOrEqual(-90.01); expect(s.box[3]).toBeLessThanOrEqual(90.01); }
    }
  });
  test("borders and states are lines; every file is there", () => {
    for (const n of ["borders-50", "borders-10", "states-50", "states-10"]) expect(decodeShapes(file(n)).kind).toBe("lines");
    for (const n of ["lakes-50", "lakes-10"]) expect(decodeShapes(file(n)).kind).toBe("rings");
  });
  test("places: most prominent first, with real names where they are", () => {
    const p = decodePlaces(file("places"));
    expect(p.length).toBe(7342);
    expect(p[0]!.rank).toBeLessThanOrEqual(1);
    const tokyo = p.find((x) => x.name === "Tokyo")!;
    expect(Math.abs(tokyo.lon - 139.75)).toBeLessThan(0.3); expect(Math.abs(tokyo.lat - 35.68)).toBeLessThan(0.3);
    expect(p.every((x, i) => i === 0 || x.rank >= p[i - 1]!.rank)).toBe(true);
  });
  test("a file that is not one says so", () => {
    expect(() => decodeShapes(new TextEncoder().encode("nope"))).toThrow("not a kit .geo file");
    expect(() => decodePlaces(file("land-50"))).toThrow("not a file of places");
  });
});

describe("the globe", () => {
  const v = { lon: 10, lat: 50, k: 1000 };
  const pr = projector(v, 800, 600);
  test("the centre at the middle, a point and back again", () => {
    expect(pr.at(10, 50)).toEqual([0, -0, true] as unknown as [number, number, boolean]);
    for (const [lon, lat] of [[12, 51], [-20, 30], [100, 70]] as const) {
      const [x, y, ok] = pr.at(lon, lat);
      expect(ok).toBe(true);
      const b = pr.back(x, y)!;
      expect(Math.abs(b[0] - lon)).toBeLessThan(1e-6); expect(Math.abs(b[1] - lat)).toBeLessThan(1e-6);
    }
  });
  test("the far side is behind; north is up and east is right", () => {
    expect(pr.at(-170, -50)[2]).toBe(false);
    expect(pr.at(10, 55)[1]).toBeLessThan(0);
    expect(pr.at(15, 50)[0]).toBeGreaterThan(0);
    expect(pr.back(2000, 0)).toBeNull();
  });
  test("a ring that goes behind stops at the edge; a line is cut there", () => {
    const ring = { pts: new Float64Array([0, 0, 170, 0, 170, 10, 0, 10, 0, 0]), box: [0, 0, 170, 10] as [number, number, number, number] };
    const r = project(ring, projector({ lon: 0, lat: -20, k: 100 }, 400, 400), 100, true);   // a view just off the ring
    expect(r.length).toBe(1);
    for (let i = 0; i < r[0]!.length; i += 2) expect(Math.hypot(r[0]![i]!, r[0]![i + 1]!)).toBeLessThanOrEqual(100.0001);
    // a line: the stretch from (0, 10) back to (0, 0) is drawn; the lone first point before it goes behind is not
    const line = project({ ...ring }, projector({ lon: 0, lat: 0, k: 100 }, 400, 400), 100, false);
    expect(line.length).toBe(1); expect(line[0]!.length).toBe(4);
  });
  test("v0.3.245: a ring going round behind the globe is joined along its edge, never straight across the view", () => {
    // the land at 1:50m in the zoo's typhoon view: two points in a row on the globe's edge are never far apart there
    const land = decodeShapes(file("land-50"));
    const v = { lon: 136.5, lat: 23, k: 1010 }, pr2 = projector(v, 1100, 440);
    let onEdge = 0;
    for (const sh of land.shapes) for (const run of project(sh, pr2, v.k, true)) {
      for (let i = 2; i < run.length; i += 2) {
        const a = Math.hypot(run[i - 2]!, run[i - 1]!), b = Math.hypot(run[i]!, run[i + 1]!);
        if (Math.abs(a - v.k) < 1e-6 && Math.abs(b - v.k) < 1e-6) { onEdge++; expect(Math.hypot(run[i]! - run[i - 2]!, run[i + 1]! - run[i - 1]!)).toBeLessThan(v.k * 0.1); }
      }
    }
    expect(onEdge).toBeGreaterThan(100);
  });
  test("v0.3.245: land is land and sea is sea, in views all round the Earth, at every scale, centre or not", () => {
    const has = (run: number[], X: number, Y: number) => { let c = false; for (let i = 0, j = run.length - 2; i < run.length; j = i, i += 2) { const xi = run[i]!, yi = run[i + 1]!, xj = run[j]!, yj = run[j + 1]!; if ((yi > Y) !== (yj > Y) && X < ((xj - xi) * (Y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const SEA: [number, number][] = [[136.5, 23], [-150, 20], [-30, 30], [70, -20], [160, -10], [-120, -40], [-40, 0], [10, -45], [175, 40], [-90, -10], [-170, -30], [90, -50], [-60, 45], [150, -40]];
    const LAND: [number, number][] = [[100, 40], [-100, 40], [20, 5], [135, -25], [-60, -10], [40, 60], [0, -80]];
    const wrong: string[] = [];
    for (const f of ["land-50", "land-10"] as const) {
      const land = decodeShapes(file(f));
      for (const [lon, lat] of [...SEA, ...LAND]) for (const k of f === "land-50" ? [200, 600, 1010] : [2500, 6000]) {
        const v = { lon, lat, k }, pr = projector(v, 1100, 440);
        const runs = land.shapes.filter((sh) => mayShow(sh.box, v, pr.reach + 2)).flatMap((sh) => project(sh, pr, k, true));
        // every probe place in view, the centre among them
        for (const [want, list] of [[false, SEA], [true, LAND]] as const) for (const [plon, plat] of list) {
          const [x, y, ok] = pr.at(plon, plat);
          if (!ok || Math.abs(x) > 550 || Math.abs(y) > 220) continue;
          if (runs.filter((r) => has(r, x, y)).length % 2 !== +want) wrong.push(`${f} view ${lon},${lat} x${k}: ${plon},${plat} is not ${want ? "land" : "sea"}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
  test("culling: a box far from the view is left out close in, and nothing is out at the whole Earth", () => {
    const near = { lon: 139.7, lat: 35.7, k: 50000 }, reach = projector(near, 800, 600).reach;
    expect(reach).toBeLessThan(1);
    expect(mayShow([139, 35, 140, 36], near, reach)).toBe(true);
    expect(mayShow([-10, 40, 0, 50], near, reach)).toBe(false);
    expect(mayShow([-10, 40, 0, 50], { lon: 0, lat: 0, k: 200 }, projector({ lon: 0, lat: 0, k: 200 }, 800, 600).reach)).toBe(true);
    expect(mayShow([170, 0, 179.9, 10], { lon: -179, lat: 5, k: 50000 }, 2)).toBe(true);   // across the date line
  });
  test("the whole Earth fits the box; the closest is a county", () => {
    expect(wholeEarth(800, 600)).toBe(276); expect(MAX_K).toBeGreaterThan(100_000);
  });
});
