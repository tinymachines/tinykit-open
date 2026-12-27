// The labels of a chart's marks never write over each other and never run past the chart's edges (lib/marklabels.ts).
// The kiosk's six treaty lines at a phone's width were 8 overlapping pairs with 4 labels past the edge; Katrina's two
// landfalls three hours apart overlapped at every width.
import { expect, test } from "bun:test";
import { alsoMarked, binMarkSpots, binMid, placeLabels, placeTags, tagName, textWidth, type LabelSpot } from "../src/lib/marklabels";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const overlaps = (marks: { w: number }[], spots: (LabelSpot | null)[]) => {
  let n = 0;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    const a = spots[i], b = spots[j];
    if (a && b && a.row === b.row && a.x < b.x + marks[j]!.w && a.x + marks[i]!.w > b.x) n++;
  }
  return n;
};
const past = (marks: { w: number }[], spots: (LabelSpot | null)[], lo: number, hi: number) => spots.filter((s, i) => s && (s.x < lo || s.x + marks[i]!.w > hi)).length;
// the test-era kiosk: 48 bars a year from 1945 across a phone's 318 px, its six lines and their words' widths at 14 px
const KIOSK = [[1958, 75], [1963, 108], [1974, 172], [1990, 104], [1991, 108], [1992, 82]].map(([y, w]) => ({ x: ((y! - 1945 + 0.5) / 48) * 318, w: w! }));

/** how many written labels have another mark's line in them, or between them and their own line */
const crossed = (marks: { x: number; w: number }[], spots: (LabelSpot | null)[]) => spots.filter((s, i) => s && marks.some((m, j) => j !== i && Math.abs(m.x - marks[i]!.x) >= 0.5 && m.x >= Math.min(marks[i]!.x, s.x) && m.x <= Math.max(marks[i]!.x, s.x + marks[i]!.w))).length;

test("the kiosk's six lines at a phone's width: a label stands by its own line and no other, or is left out", () => {
  const spots = placeLabels(KIOSK, 0, 318, 4);
  expect([overlaps(KIOSK, spots), past(KIOSK, spots, 0, 318), crossed(KIOSK, spots)]).toEqual([0, 0, 0]);
  // 1990, 1991 and 1992 are 7px apart and their words 82 to 108px wide: no label of theirs can miss the others' lines
  expect(spots.map((s) => (s ? `${s.side} row ${s.row}` : "left out"))).toEqual(["left row 0", "left out", "left out", "left out", "left out", "left out"]);
  // each written one is beside its own line: to its right by the gap, or ending the gap short of it
  spots.forEach((s, i) => { if (s) expect(s.side === "right" ? s.x - KIOSK[i]!.x : KIOSK[i]!.x - (s.x + KIOSK[i]!.w)).toBe(4); });
  // as v0.3.263 placed them (other marks' lines not looked at): all six written, five or more by another mark's line
  const was = placeLabels(KIOSK, 0, 318, 4, 4, -1e9);
  expect([was.filter(Boolean).length, overlaps(KIOSK, was)]).toEqual([6, 0]);
  expect(crossed(KIOSK, was)).toBeGreaterThanOrEqual(5);
  // and before that (every label on the top row, to the right of its line): 8 pairs meet and 4 run past
  const first = KIOSK.map((m) => ({ row: 0, side: "right" as const, x: m.x + 4 }));
  expect([overlaps(KIOSK, first), past(KIOSK, first, 0, 318)]).toEqual([8, 4]);
});

test("the same six at a desk's width: more are written, each by its own line; 1991 and 1992 still have no place", () => {
  const wide = [[1958, 75], [1963, 108], [1974, 172], [1990, 104], [1991, 108], [1992, 82]].map(([y, w]) => ({ x: ((y! - 1945 + 0.5) / 48) * 1900, w: w! }));
  const spots = placeLabels(wide, 0, 1900, 4);
  expect([overlaps(wide, spots), past(wide, spots, 0, 1900), crossed(wide, spots)]).toEqual([0, 0, 0]);
  expect(spots.map((s) => (s ? s.side : "left out"))).toEqual(["right", "right", "right", "left", "left out", "left out"]);
  const narrow = wide.map((m) => ({ x: (m.x / 1900) * 1000, w: m.w }));
  const some = placeLabels(narrow, 0, 1000, 4);
  expect([overlaps(narrow, some), past(narrow, some, 0, 1000), crossed(narrow, some)]).toEqual([0, 0, 0]);
  expect(some.filter(Boolean).length).toBeGreaterThanOrEqual(3);
});

test("two marks three hours apart (Katrina's Louisiana and Mississippi): one to each side, each by its own line", () => {
  const two = [{ x: 200, w: 110 }, { x: 206, w: 118 }];
  // the first's words go to its left and the second's to its right: neither has the other's line beside it
  expect(placeLabels(two, 56, 400)).toEqual([{ row: 0, side: "left", x: 86 }, { row: 0, side: "right", x: 210 }]);
  // where the second's words would run past the edge they are left out: to its left stands the first's line
  expect(placeLabels(two, 56, 320)).toEqual([{ row: 0, side: "left", x: 86 }, null]);
  // an earlier mark (Florida's) far enough to the left changes nothing; one inside the first's words leaves them out
  expect(placeLabels([{ x: 70, w: 60 }, ...two], 56, 400)).toEqual([{ row: 0, side: "right", x: 74 }, { row: 1, side: "left", x: 86 }, { row: 0, side: "right", x: 210 }]);
  expect(placeLabels([{ x: 120, w: 40 }, ...two], 56, 400)).toEqual([{ row: 0, side: "right", x: 124 }, null, { row: 0, side: "right", x: 210 }]);
  expect(placeLabels([{ x: 300, w: 80 }], 56, 334)).toEqual([{ row: 0, side: "left", x: 216 }]);
  // two marks at the very same place share a line: each may stand beside it
  expect(placeLabels([{ x: 100, w: 50 }, { x: 100, w: 50 }], 0, 300)).toEqual([{ row: 0, side: "right", x: 104 }, { row: 0, side: "left", x: 46 }]);
});

test("a label with no room on any row is left out, not written over another; the answers keep the marks' order", () => {
  const five = [{ x: 150, w: 90 }, { x: 100, w: 90 }, { x: 152, w: 90 }, { x: 154, w: 90 }, { x: 156, w: 90 }];
  const spots = placeLabels(five, 0, 260, 2);
  expect(spots[1]).toEqual({ row: 0, side: "left", x: 6 });   // the leftmost first, whatever the order given
  expect([overlaps(five, spots), past(five, spots, 0, 260), crossed(five, spots)]).toEqual([0, 0, 0]);
  expect(spots.filter((s) => s === null).length).toBeGreaterThan(0);
  expect(placeLabels([{ x: 50, w: 500 }], 0, 260)).toEqual([null]);           // wider than the chart
  expect(placeLabels([{ x: 900, w: 20 }, { x: NaN, w: 20 }], 0, 260)).toEqual([null, null]);   // a mark outside the chart
});

test("many marks, many widths: never an overlap or a label past an edge", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    const width = 200 + Math.floor(rnd() * 900), marks = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => ({ x: rnd() * width, w: 30 + rnd() * 160 }));
    const spots = placeLabels(marks, 0, width, 1 + Math.floor(rnd() * 4));
    expect([overlaps(marks, spots), past(marks, spots, 0, width), crossed(marks, spots)]).toEqual([0, 0, 0]);
  }
});

test("a text's width without a browser is a careful guess: wider for more letters, a full square for a kana or kanji", () => {
  expect(textWidth("Landfall, Mississippi", "600 12px sans-serif")).toBeGreaterThan(textWidth("Landfall", "600 12px sans-serif"));
  expect(textWidth("上陸", "12px sans-serif")).toBe(24);
  expect(textWidth("", "12px sans-serif")).toBe(0);
});

// The chart says where its own drawing is, and a label is not written there
test("a label is not written where the chart's own drawing is: the other side, the next row, or left out", () => {
  const one = [{ x: 100, w: 60 }];
  expect(placeLabels(one, 0, 300, 3, 4, 2)).toEqual([{ row: 0, side: "right", x: 104 }]);
  // a curve through the top row to the right of the line: the left side of the same row
  expect(placeLabels(one, 0, 300, 3, 4, 2, (row, from) => row === 0 && from >= 100)).toEqual([{ row: 0, side: "left", x: 36 }]);
  // through the whole of the top row: the next row down
  expect(placeLabels(one, 0, 300, 3, 4, 2, (row) => row === 0)).toEqual([{ row: 1, side: "right", x: 104 }]);
  // everywhere: no place, and the mark is left for a letter
  expect(placeLabels(one, 0, 300, 3, 4, 2, () => true)).toEqual([null]);
  // it is asked of the very place the label would take
  const asked: [number, number, number][] = [];
  placeLabels(one, 0, 300, 1, 4, 2, (row, from, to) => { asked.push([row, from, to]); return true; });
  expect(asked).toEqual([[0, 104, 164], [0, 36, 96]]);
});

// A line with no words carries a letter, centred on it
test("letters: A to Z and on, in the order across, each centred on its own line", () => {
  expect([tagName(0), tagName(1), tagName(25), tagName(26), tagName(27), tagName(51), tagName(52)]).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA"]);
  // three lines 4px apart, none written: a letter 12 wide for each, on a row of its own, centred on its line
  const xs = [204, 200, 208];
  expect(placeTags(xs, [null, null, null], [0, 0, 0], 12, 0, 400, 4)).toEqual([{ name: "B", row: 1, x: 198, w: 12 }, { name: "A", row: 0, x: 194, w: 12 }, { name: "C", row: 2, x: 202, w: 12 }]);
  // a written mark has no letter, and a letter keeps off its words
  const spots = placeLabels([{ x: 100, w: 60 }, { x: 110, w: 60 }], 60, 400, 1);
  expect(spots).toEqual([null, { row: 0, side: "right", x: 114 }]);
  expect(placeTags([100, 110], spots, [60, 60], 12, 60, 400, 3)).toEqual([{ name: "A", row: 0, x: 94, w: 12 }, null]);
  expect(placeTags([118, 110], [null, spots[1]!], [60, 60], 12, 60, 400, 3)).toEqual([{ name: "A", row: 1, x: 112, w: 12 }, null]);   // under the words, not on them
  // at the chart's edges a letter is moved in, and still stands on its line
  expect(placeTags([2, 398], [null, null], [0, 0], 12, 0, 400, 2)).toEqual([{ name: "A", row: 0, x: 0, w: 12 }, { name: "B", row: 0, x: 388, w: 12 }]);
  // no row left: no letter, and the letters that are given still run A, B with none skipped
  expect(placeTags([200, 204, 208], [null, null, null], [0, 0, 0], 12, 0, 400, 2).map((t) => t?.name ?? null)).toEqual(["A", "B", null]);
  expect(placeTags([200, NaN, 900, 300], [null, null, null, null], [0, 0, 0, 0], 12, 0, 400, 1).map((t) => t?.name ?? null)).toEqual(["A", null, null, "B"]);
});

test("the list under a chart: a mark's letter where its line carries one, its time, its words", () => {
  expect(alsoMarked({ name: "B", row: 0, x: 0, w: 12 }, "Aug 29, 2005, 11:10 UTC", "Landfall, Louisiana")).toBe("B: Aug 29, 2005, 11:10 UTC Landfall, Louisiana");
  expect(alsoMarked(null, "1991", "Last British test")).toBe("1991 Last British test");
  expect(alsoMarked(undefined, "", "No time")).toBe("No time");
});

test("many lines, many rows: letters never meet each other or the words, and never leave the chart", () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    const width = 200 + Math.floor(rnd() * 900), marks = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => ({ x: rnd() * width, w: 30 + rnd() * 160 }));
    const rows = 1 + Math.floor(rnd() * 6), spots = placeLabels(marks, 0, width, Math.min(4, rows)), tags = placeTags(marks.map((m) => m.x), spots, marks.map((m) => m.w), 12, 0, width, rows);
    const boxes = [...spots.map((s, i) => (s ? { row: s.row, a: s.x, b: s.x + marks[i]!.w } : null)), ...tags.map((t) => (t ? { row: t.row, a: t.x, b: t.x + t.w } : null))].filter((b): b is { row: number; a: number; b: number } => !!b);
    let met = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (boxes[i]!.row === boxes[j]!.row && boxes[i]!.a < boxes[j]!.b && boxes[i]!.b > boxes[j]!.a) met++;
    expect(met).toBe(0);
    for (const [i, t] of tags.entries()) { if (!t) continue; expect(spots[i]).toBeNull(); expect(t.x).toBeGreaterThanOrEqual(0); expect(t.x + t.w).toBeLessThanOrEqual(width); expect(Math.abs(t.x + t.w / 2 - marks[i]!.x)).toBeLessThanOrEqual(6.01); }
    const given = tags.map((t, i) => (t ? { n: t.name, x: marks[i]!.x } : null)).filter((t): t is { n: string; x: number } => !!t).sort((p, q) => p.x - q.x).map((t) => t.n);
    expect(given).toEqual(given.map((_, i) => tagName(i)));
  }
});

// QA placed BinBars' labels from the edge of the bin and nothing failed
test("a mark's line and its words are placed from the middle of its bin, in one place for both charts", () => {
  expect([binMid(0, 12), binMid(11, 12), binMid(4, 10), binMid(0, 0)]).toEqual([0.5 / 12, 11.5 / 12, 0.45, 0.5]);
  // what it decides: in a chart 300 wide of 10 bins, a label 72 wide at bin 7 (its line at 225) has no room on the
  // right (225 + 4 + 72 = 301) and goes left; judged from the bin's edge (210) it would be written right, past the chart
  const box = { w: 300, h: 60, fam: "sans-serif" }, label = "x".repeat(9), w = Math.ceil(textWidth(label, "14px sans-serif")) + 7;
  const at = [...Array(10).keys()].find((i) => binMid(i, 10) * 300 + 4 + w > 300 && (i / 10) * 300 + 4 + w <= 300)!;
  expect(at).toBeGreaterThan(0);
  expect(binMarkSpots(box, [binMid(at, 10)], [label])[0]?.side).toBe("left");
  expect(binMarkSpots(box, [at / 10], [label])[0]?.side).toBe("right");
  // both charts draw the line and place the words from it, and neither works the place out for itself
  for (const f of ["components/Charts.tsx", "components/Bars.tsx"]) {
    const src = readFileSync(join(import.meta.dir, "../src", f), "utf8");
    expect(src).toMatch(/const markAt = \w+\.map\(\(m\) => binMid\(/);
    expect(src).toMatch(/binMarkSpots\(box, markAt, /);
    expect(src).toMatch(/binMarkTags\(box, markAt, /);
    expect(src).not.toMatch(/\+ 0\.5\) \/ Math\.max\(1, /);
  }
  expect(readFileSync(join(import.meta.dir, "../src/components/Charts.tsx"), "utf8")).toContain("style={{ left: `${markAt[i]! * 100}%` }}");
});
