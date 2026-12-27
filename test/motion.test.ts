import { expect, test } from "bun:test";
import { bodyRate } from "../src/lib/motion";

// RotationRate's axes. The spec: beta about x, gamma about y, alpha about z. iOS and iPadOS (WebKit): alpha about x,
// beta about y, gamma about z.
test("bodyRate reads the spec's order off iOS", () => {
  expect(bodyRate({ alpha: 3, beta: 1, gamma: 2 }, false)).toEqual([1, 2, 3]);
});
test("bodyRate reads WebKit's order on iOS and iPadOS", () => {
  expect(bodyRate({ alpha: 1, beta: 2, gamma: 3 }, true)).toEqual([1, 2, 3]);
});
test("bodyRate takes a missing axis as still", () => {
  expect(bodyRate({ alpha: null, beta: 4, gamma: null }, false)).toEqual([4, 0, 0]);
});
