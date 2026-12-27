// lib/tv pickNext: the remote's arrows, as geometry
import { expect, test } from "bun:test";
import { pickNext, type Box } from "../src/lib/tv";

const box = (left: number, top: number, w = 100, h = 40): Box => ({ left, top, right: left + w, bottom: top + h });

test("straight ahead beats nearer and off to the side", () => {
  const from = box(100, 100);
  const boxes = [box(100, 300), box(260, 150)];           // far and under; near, down and right
  expect(pickNext(from, boxes, "down")).toBe(0);
  expect(pickNext(from, boxes, "right")).toBe(1);
});

test("a row: left and right walk it, and neither leaves it for the row below", () => {
  const row = [box(0, 0), box(120, 0), box(240, 0)], under = box(0, 60, 340);
  expect(pickNext(row[0], [row[1], row[2], under], "right")).toBe(0);
  expect(pickNext(row[2], [row[0], row[1], under], "left")).toBe(1);
  expect(pickNext(row[2], [row[0], row[1], under], "right")).toBe(-1);
  expect(pickNext(row[1], [row[0], row[2], under], "down")).toBe(2);
});

test("nothing that way says so, and what is behind is never picked", () => {
  const from = box(100, 100);
  expect(pickNext(from, [box(100, 0), box(0, 100)], "down")).toBe(-1);
  expect(pickNext(from, [box(100, 0), box(0, 100)], "up")).toBe(0);
  expect(pickNext(from, [box(100, 0), box(0, 100)], "left")).toBe(1);
});

test("from nothing (the top left corner) down finds the first thing on the page", () => {
  const from: Box = { left: 0, top: 0, right: 0, bottom: 0 };
  expect(pickNext(from, [box(400, 20), box(40, 200), box(40, 90)], "down")).toBe(2);
});

test("a column of rows as wide as the page, with a small button beside one: down keeps to the column", () => {
  const rows = [box(0, 0, 600, 50), box(0, 60, 600, 50), box(0, 120, 600, 50)], side = box(640, 60, 80, 50);
  expect(pickNext(rows[0], [rows[1], rows[2], side], "down")).toBe(0);
  expect(pickNext(rows[1], [rows[0], rows[2], side], "right")).toBe(2);
});
