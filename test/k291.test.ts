// A feed's list that is behind the feed, and which states a page filters by. What is drawn is held in a browser.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeGen } from "../bin/pagelang/gen";
import { feedBehind, feedDiffers } from "../src/lib/pageapi";

test("two versions of an item are held by the fields both have; a moment is one moment, and only the feed's own time is news", () => {
  const a = { id: 1, words: "x", at: "2026-12-04T02:00:00Z", sent: "2026-12-04T02:00:01Z", extra: 1 };
  expect(feedDiffers(a, { id: 1, words: "x", at: "2026-12-04T02:00:00.000+00:00", sent: "2026-12-04T09:00:00Z" }, "at")).toEqual([]);
  expect(feedDiffers(a, { id: 1, words: "y", at: "2026-12-04T03:00:00Z" }, "at")).toEqual(["words", "at"]);
});

test("a row that says what a live message corrected is behind; one that says something else is not", () => {
  const old = { id: 1, words: "first", mag: 5 }, now = { id: 1, words: "second", mag: 5 };
  expect(feedBehind({ id: 1, words: "first", mag: 5 }, now, [old])).toBe(true);
  expect(feedBehind({ id: 1, words: "third", mag: 5 }, now, [old])).toBe(false);
  expect(feedBehind({ id: 1, words: "second", mag: 5 }, now, [old])).toBe(false);
  expect(feedBehind({ id: 1, words: "first" }, now, [])).toBe(false);
  expect(feedBehind({ id: 1, mag: 5 }, now, [old])).toBe(false);
});

test("a state a filter sets is a filter, also for fields alone; under id, or where a pick sets it too, it names a record", () => {
  const names = (query: string, block: string, more = "") => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k291-"));
    try {
      mkdirSync(join(dir, "src/pages"), { recursive: true });
      writeFileSync(join(dir, "src/pages/live.page.yaml"), `page:\n  path: /live\n  title: Live\n  description: One of them.\nstate:\n  x: { type: text }\n  y: { type: text }\ndata:\n  rec: { api: /api/v1/rec, query: ${query}, label: the record }\n${more}layout:\n${block}  - prose: "It is {$data.rec.name}"\n`);
      writeGen(dir);
      return /useApi\([^\n]*\/api\/v1\/rec"[^\n]*?names: (\[[^\]]*\])/.exec(readFileSync(join(dir, "src/gen/pages/Live.tsx"), "utf8"))?.[1] ?? "none";
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const filter = (set: string) => `  - { widget: Filter, label: Find, value: $state.x, on: { change: { set: ${set} } } }\n`;
  const seg = `  - { widget: Seg, label: Days, value: $state.x, options: [{ id: a, label: A }, { id: b, label: B }], on: { change: { set: { x: $event } } } }\n`;
  for (const b of [filter("{ x: $event }"), seg]) {
    expect(names("{ slot: $state.x }", b)).toBe("none");
    expect(names("{ id: $state.x }", b)).toBe(`["id"]`);
  }
  expect(names("{ slot: $state.y }", filter("{ x: $event, y: '' }"))).toBe(`["slot"]`);   // put back by the filter, not filtered by
  const map = `  - widget: GeoMap\n    label: Places\n    center: [0, 0]\n    zoom: 2\n    points: [{ id: a, lon: 1, lat: 1, label: A }]\n    on: { pick: { set: { x: $event.id } } }\n`;
  expect(names("{ slot: $state.x }", filter("{ x: $event }") + map)).toBe(`["slot"]`);
  const other = `  up: { api: /api/v1/up, label: the first }\n`;
  expect(names("{ id: $data.up.next }", "", other)).toBe(`["id"]`);
  expect(names("{ since: $data.up.at }", "", other)).toBe("none");
});
