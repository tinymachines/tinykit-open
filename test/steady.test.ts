// The steady panel's ratchet (lib/steady.ts steadyStep): a live panel grows once and stays, and starts over when its
// width changes.
import { expect, test } from "bun:test";
import { steadyStep } from "../src/lib/steady";

test("the first measure is kept", () => {
  expect(steadyStep(undefined, 360, 120)).toEqual({ w: 360, h: 120, grew: true, fresh: true });
});
test("a taller measure at the same width is kept; a shorter one is not", () => {
  const a = { w: 360, h: 120 };
  expect(steadyStep(a, 360, 144)).toEqual({ w: 360, h: 144, grew: true, fresh: false });
  expect(steadyStep({ w: 360, h: 144 }, 360, 120)).toEqual({ w: 360, h: 144, grew: false, fresh: false });
  expect(steadyStep(a, 360.4, 120.3).grew).toBe(false);   // a sub-pixel wobble is not growth
});
test("a new width starts over, even when shorter", () => {
  expect(steadyStep({ w: 360, h: 144 }, 800, 96)).toEqual({ w: 800, h: 96, grew: true, fresh: true });
});
