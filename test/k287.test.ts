// Which record an address is of, so one record's answer is never drawn under another's. The rest of the release is
// held in a browser.
import { expect, test } from "bun:test";
import { recordOf } from "../src/lib/pageapi";

test("a query narrows, orders or pages the same record; another path is another", () => {
  expect(recordOf("/api/v1/dex/quake?page=2&sort=-mag")).toBe(recordOf("/api/v1/dex/quake"));
  expect(recordOf("/api/v1/slot/a")).not.toBe(recordOf("/api/v1/slot/b"));
  expect(recordOf("/api/v1/slot/a?x=/api/v1/slot/b")).toBe("/api/v1/slot/a");
});
