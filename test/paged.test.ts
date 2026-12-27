import { expect, test } from "bun:test";
import { samePlace } from "../src/lib/paged";

test("a list grown at its end keeps the reader's place", () => {
  expect(samePlace({ sig: "a", len: 20, n: 20 }, "a", 30)).toBe(true);
});
test("a list narrowed to the same first row starts over", () => {
  expect(samePlace({ sig: "a", len: 56, n: 56 }, "a", 12)).toBe(false);
});
test("a list whose first row is another starts over", () => {
  expect(samePlace({ sig: "a", len: 20, n: 20 }, "b", 20)).toBe(false);
});
