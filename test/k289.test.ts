// An event corrected while a feed's line was down, and a record named in the query. What is drawn is held in a
// browser.
import { expect, test } from "bun:test";
import { feedCorrect, recordOf } from "../src/lib/pageapi";

test("what the server now says is put right where it stands, but not over what came since", () => {
  const old = { id: 1, mag: 5 }, now = { id: 1, mag: 6 }, other = { id: 2 };
  expect(feedCorrect([old, other], [now], ["id"])).toEqual([now, other]);
  expect(feedCorrect([old, other], [now], ["id"], (x) => x === old)).toEqual([old, other]);
  expect(feedCorrect([{ words: 1 }], [{ words: 2 }], ["id"])).toEqual([{ words: 1 }]);
});

test("a record named in the query is told by that value, and not by the rest of the query", () => {
  const of = (q: string) => recordOf(`/api/t/rec?${q}`, ["id"]);
  expect(of("id=a&page=2")).toBe(of("sort=-mag&id=a")); expect(of("id=a")).not.toBe(of("id=b")); expect(of("page=1")).not.toBe(of("id=a&page=1"));
  expect(recordOf("/api/t/rec?id=a")).toBe(recordOf("/api/t/rec?id=b"));
});
