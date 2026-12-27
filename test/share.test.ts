// The share panel's picture as a card (lib/share.ts cardLayout): a picture of the card's shape fills it, any other (a
// square logo, a wide wordmark) sits centred inside it, never stretched.
import { expect, test } from "bun:test";
import { CARD, cardLayout } from "../src/lib/share";

test("a picture of the card's shape fills the card", () => {
  expect(cardLayout(1200, 630)).toEqual({ x: 0, y: 0, w: CARD.w, h: CARD.h, fill: true });
  expect(cardLayout(2400, 1260).fill).toBe(true);
  expect(cardLayout(1200, 640).fill).toBe(true);   // within 5% of the shape
});

test("a square logo sits centred at 60% of the card's height", () => {
  const at = cardLayout(512, 512);
  expect(at).toEqual({ x: 411, y: 126, w: 378, h: 378, fill: false });
  expect(at.x * 2 + at.w).toBe(CARD.w);
  expect(at.y * 2 + at.h).toBe(CARD.h);
});

test("a wide wordmark is held to 80% of the card's width, keeping its shape", () => {
  const at = cardLayout(2000, 200);
  expect(at.w).toBe(960);
  expect(at.h).toBe(96);
  expect(at.fill).toBe(false);
});

test("a picture with no size of its own (an SVG with only a viewBox) is set as a square mark, not stretched", () => {
  expect(cardLayout(0, 0)).toEqual(cardLayout(512, 512));
});
