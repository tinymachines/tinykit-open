// MeltKit's tie-dye palettes (src/styles/base.css): every stop holds 4.5 to 1 against --td-on, the words on a full
// button, so a full fill reads wherever the colour has turned to.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { contrast } from "../src/lib/theme";

const css = readFileSync(new URL("../src/styles/base.css", import.meta.url), "utf8");
const token = (name: string) => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim() ?? "";

test("every palette's stops hold 4.5 to 1 against the words on a full button", () => {
  const on = token("--td-on");
  expect(on).toMatch(/^#[0-9a-f]{6}$/i);
  for (const p of ["--td-spiral", "--td-sunset", "--td-lagoon", "--td-shibori"]) {
    const stops = token(p).split(",").map((s) => s.trim());
    expect(stops.length).toBeGreaterThan(2);
    for (const s of stops) {
      const c = contrast(s, on);
      if (c < 4.5) throw new Error(`${p} ${s} against ${on} is ${c.toFixed(2)} to 1`);
    }
    expect(stops[0]).toBe(stops[stops.length - 1]);   // the ring closes on its own colour
  }
});
