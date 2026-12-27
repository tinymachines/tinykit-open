// MeltKit's melt (src/lib/melt.ts): the strength a frame draws, the noise's drift, and the low end of what is
// playing.
import { expect, test } from "bun:test";
import { MELT_DEFAULTS, MELT_RANGES, bassLevel, meltFrequency, meltScale } from "../src/lib/melt";

test("the strength is the scale, eased by touch, swelling with breathe, lifted by what is playing", () => {
  const s = { scale: 20, breathe: 0 };
  expect(meltScale(s, 0)).toBe(20);
  expect(meltScale(s, 5, 0.12)).toBeCloseTo(2.4, 9);                 // calm while touched: about a tenth
  expect(meltScale(s, 0, 1, 1)).toBeCloseTo(32, 9);                  // a full beat adds six tenths of the scale
  expect(meltScale(s, 0, 1, 7)).toBeCloseTo(32, 9);                  // a level past 1 is 1
  const b = { scale: 20, breathe: 0.5 };
  expect(meltScale(b, Math.PI / 3)).toBeCloseTo(30, 9);             // sin(pi/2) at t * 1.5: the swell at its top
  expect(meltScale({ scale: 0, breathe: 1 }, 1, 1, 1)).toBe(0);      // nothing to draw at strength 0
});

test("the noise drifts within 15 percent of its frequency", () => {
  const s = { freqX: 0.01, freqY: 0.02 };
  for (const t of [0, 1, 2.2, 10]) {
    const [x, y] = meltFrequency(s, t).split(" ").map(Number);
    expect(Math.abs(x / 0.01 - 1)).toBeLessThanOrEqual(0.1501);
    expect(Math.abs(y / 0.02 - 1)).toBeLessThanOrEqual(0.1501);
  }
});

test("the defaults sit inside their ranges", () => {
  for (const [k, [lo, hi]] of Object.entries(MELT_RANGES)) {
    const v = MELT_DEFAULTS[k as keyof typeof MELT_RANGES];
    expect(v).toBeGreaterThanOrEqual(lo);
    expect(v).toBeLessThanOrEqual(hi);
  }
});

test("the bass is the bins below 150 Hz, averaged, 0 to 1", () => {
  // 48 kHz, 1024 bins: 23.4 Hz a bin, so the first 6 bins are under 150 Hz
  const spectrum = new Uint8Array(1024); spectrum.fill(255, 0, 6); spectrum.fill(40, 6);
  const a = { frequencyBinCount: 1024, context: { sampleRate: 48000 } as BaseAudioContext, getByteFrequencyData: (b: Uint8Array) => b.set(spectrum) };
  const buf = new Uint8Array(1024);
  expect(bassLevel(a, buf)).toBe(1);
  spectrum.fill(0, 0, 6);
  expect(bassLevel(a, buf)).toBe(0);
});
