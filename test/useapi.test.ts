// hooks/useApi's rule for one read (readPlan): quiet when nothing is shown, on a poll, or when the page asked for
// quiet reads again; under the cover otherwise. A poll is only a poll over something already shown.
import { expect, test } from "bun:test";
import { readPlan } from "../src/hooks/useApi";

test("a first read is quiet, and is never a poll", () => {
  expect(readPlan({ shown: false, polled: false })).toEqual({ poll: false, quiet: true });
  expect(readPlan({ shown: false, polled: true })).toEqual({ poll: false, quiet: true });   // its failure is said
});
test("a read again over rows takes the cover", () => {
  expect(readPlan({ shown: true, polled: false })).toEqual({ poll: false, quiet: false });
  expect(readPlan({ shown: true, polled: false, again: "cover" })).toEqual({ poll: false, quiet: false });
});
test("a poll over rows is quiet, and so is a read again that follows typing", () => {
  expect(readPlan({ shown: true, polled: true })).toEqual({ poll: true, quiet: true });
  expect(readPlan({ shown: true, polled: false, again: "quiet" })).toEqual({ poll: false, quiet: true });
});
