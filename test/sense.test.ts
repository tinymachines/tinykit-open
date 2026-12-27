// Lib/sense's features (hiss against tone, zero crossings, pitch and its steadiness, a beat, the phone's motion, the
// compass, brightness, the quiet state) and lib/teach's models (a stump, a small tree, a weighted sum, nearest
// neighbours, the rule in words, the card). The widgets are held by the example's teach step.
import { describe, expect, test } from "bun:test";
import { Baseline, MotionWindow, Rhythm, Steadiness, brightness, flatness, headingOf, pitchOf, zeroCrossings } from "../src/lib/sense";
import { FireLight, fitModel, fromCard, predict, ruleWords, toCard, type Example } from "../src/lib/teach";

const RATE = 48000;
const sine = (hz: number, n = 2048, a = 0.5) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * hz * i) / RATE));
// a fixed, repeatable noise (no Math.random: the same numbers every run)
const noise = (n: number, seed = 1) => { let s = seed; return Float32Array.from({ length: n }, () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; }); };

describe("sense", () => {
  test("hiss reads flat, a tone does not", () => {
    const flat = new Float32Array(1024).fill(-60);
    const tone = new Float32Array(1024).fill(-120); tone[20] = -10;
    expect(flatness(flat, RATE)).toBeCloseTo(1, 3);
    expect(flatness(tone, RATE)).toBeLessThan(0.01);
    expect(flatness(new Float32Array(1024).fill(-Infinity), RATE)).toBe(0);
  });
  test("zero crossings: a 440 Hz sine crosses 880 times a second; silence none", () => {
    expect(zeroCrossings(sine(440, 48000), RATE)).toBeCloseTo(880, -1);
    expect(zeroCrossings(new Float32Array(2048), RATE)).toBe(0);
    expect(zeroCrossings(noise(4800), RATE)).toBeGreaterThan(5000);
  });
  test("pitch: a 200 Hz sine with harmonics reads 200, noise reads none", () => {
    const voice = Float32Array.from({ length: 2048 }, (_, i) => [1, 2, 3].reduce((a, k) => a + Math.sin((2 * Math.PI * 200 * k * i) / RATE) / k, 0));
    const p = pitchOf(voice, RATE);
    expect(p).not.toBeNull();
    expect(p!.hz).toBeCloseTo(200, 0);
    expect(pitchOf(noise(2048), RATE)).toBeNull();
  });
  test("steadiness: a held note near 1, a wandering one lower, none at all 0", () => {
    const held = new Steadiness({ size: 10 }), wander = new Steadiness({ size: 10 }), none = new Steadiness({ size: 10 });
    for (let i = 0; i < 10; i++) { held.push(220); wander.push(150 + 60 * (i % 3)); none.push(null); }
    expect(held.value).toBeCloseTo(1, 5);
    expect(wander.value).toBeLessThan(0.3);
    expect(none.value).toBe(0);
  });
  test("a beat: a level rising and falling four times a second reads 4", () => {
    const r = new Rhythm({ lo: 1, hi: 10, seconds: 3 });
    for (let i = 0; i < 180; i++) { const t = i / 60; r.push(1 + Math.sin(2 * Math.PI * 4 * t), t); }
    const b = r.read();
    expect(b.rate).toBeCloseTo(4, 0);
    expect(b.strength).toBeGreaterThan(0.5);
    const still = new Rhythm(); for (let i = 0; i < 180; i++) still.push(1, i / 60);
    expect(still.read().rate).toBe(0);
  });
  test("motion: still and flat; upright; shaken while walking two steps a second", () => {
    const m = new MotionWindow({ seconds: 1 });
    for (let i = 0; i < 60; i++) m.push([0, 0, 9.81], [0, 0, 0], i / 60);
    const flat = m.read()!;
    expect(flat.shake).toBeCloseTo(0, 5); expect(flat.tilt).toBeCloseTo(0, 3); expect(flat.steps).toBe(0);
    const up = new MotionWindow(); for (let i = 0; i < 60; i++) up.push([0, 9.81, 0], null, i / 60);
    expect(up.read()!.tilt).toBeCloseTo(90, 3);
    const walk = new MotionWindow();
    for (let i = 0; i < 300; i++) { const t = i / 60; walk.push([0, 9.81 + 2.5 * Math.sin(2 * Math.PI * 2 * t), 1], [10, 0, 0], t); }
    const w = walk.read()!;
    expect(w.shake).toBeGreaterThan(1); expect(w.steps).toBeCloseTo(2, 0); expect(w.turn).toBeCloseTo(10, 5);
  });
  test("heading: iOS's compass, an absolute alpha turned round, nothing for a relative one", () => {
    expect(headingOf({ alpha: 10, webkitCompassHeading: 270 })).toBe(270);
    expect(headingOf({ alpha: 90, absolute: true })).toBe(270);
    expect(headingOf({ alpha: 90, absolute: false })).toBeNull();
  });
  test("brightness and the quiet state", () => {
    expect(brightness(new Uint8Array([0, 255, 255, 0]))).toBeCloseTo(127.5);
    const b = new Baseline();
    b.push([1, null]); b.push([3, null]);
    expect(b.mean(0)).toBe(2); expect(b.spread(0)).toBe(1); expect(b.mean(1)).toBeNull(); expect(b.n).toBe(2);
    expect(b.toJSON()).toEqual({ mean: [2, null], spread: [1, null], n: 2 });
  });
});

// moments: "talking" is loud with a 3 to 6 beat; the quiet is soft; a door slam is loud with no beat
function taught(): Example[] {
  const out: Example[] = [];
  for (let i = 0; i < 40; i++) {
    const w = Math.sin(i * 1.3);
    out.push({ label: "talking", x: [18 + 3 * w, 4.5 + 1.2 * w, null] });
    out.push({ label: "quiet", x: [2 + w, 0.5 + 0.5 * w, null] });
    if (i % 4 === 0) out.push({ label: "door", x: [25 + 2 * w, 0.3, null] });
  }
  return out;
}
const FEATURES = [{ id: "loud", name: "loudness", unit: "dB", digits: 0 }, { id: "rhythm", name: "rhythm", unit: "/s", digits: 1 }, { id: "shake", name: "shake", unit: "m/s²" }];

describe("teach", () => {
  test("a stump finds the loudness, and says so", () => {
    const f = fitModel("stump", taught().filter((e) => e.label !== "door"), "talking", [0, 1]);
    expect(f.right).toBe(f.yes + f.no);
    expect(ruleWords(f, FEATURES)).toMatch(/^Fires for "talking" when (loudness over \d+ dB|rhythm over [\d.]+\/s)\.$/);
    expect(predict(f, [20, 4, null])).toBeGreaterThanOrEqual(0.5);
    expect(predict(f, [1, 0.2, null])).toBeLessThan(0.5);
  });
  test("a small tree tells talking from a door slam: loud and a beat", () => {
    const f = fitModel("tree", taught(), "talking", [0, 1]);
    expect(f.right / (f.yes + f.no)).toBeGreaterThan(0.95);
    expect(predict(f, [25, 0.3, null])).toBeLessThan(0.5);
    expect(predict(f, [18, 4.5, null])).toBeGreaterThanOrEqual(0.5);
    expect(ruleWords(f, FEATURES)).toContain("rhythm");
  });
  test("a weighted sum and nearest neighbours get it right too", () => {
    for (const kind of ["logistic", "nearest"] as const) {
      const f = fitModel(kind, taught().filter((e) => e.label !== "door"), "talking", [0, 1]);
      expect(f.right / (f.yes + f.no)).toBeGreaterThan(0.95);
      expect(ruleWords(f, FEATURES)).toContain("loudness");
    }
  });
  test("a sensor that was off: its moments are left out, and the light cannot read", () => {
    expect(() => fitModel("stump", taught(), "talking", [2])).toThrow(/No moments of "talking"/);
    expect(() => fitModel("stump", taught().filter((e) => e.label === "talking"), "talking", [0])).toThrow(/Only "talking"/);
    const f = fitModel("stump", taught(), "talking", [0, 1]);
    expect(predict({ ...f, use: [2] }, [1, 1, null])).toBeNull();
  });
  test("a card leaves and comes back the same model", () => {
    const f = fitModel("tree", taught(), "talking", [0, 1]);
    const card = JSON.parse(JSON.stringify(toCard(f, FEATURES, { name: "Talking", at: new Date("2026-12-13T18:00:00Z") })));
    expect(card.kind).toBe("tinymachines.sensor-model");
    expect(card.features.map((x: { id: string }) => x.id)).toEqual(["loud", "rhythm"]);
    expect(card.rule).toBe(ruleWords(f, FEATURES));
    // read back on a page whose features are in another order: matched by id
    const page = [FEATURES[2]!, FEATURES[1]!, FEATURES[0]!];
    const back = fromCard(card, page);
    expect(back.use).toEqual([2, 1]);
    expect(predict(back, [null, 0.3, 25])).toBe(predict(f, [25, 0.3, null]));
    expect(() => fromCard({ kind: "x" }, page)).toThrow(/not a sensor model card/);
    expect(() => fromCard(card, [FEATURES[0]!])).toThrow(/no rhythm/);
  });
  test("the light comes on once for a run of verdicts and counts it", () => {
    const l = new FireLight({ on: 0.5, off: 0.4, hold: 0.3 });
    const seq = [0, 0.9, 0.9, 0.45, 0.9, 0.1, 0.1, 0.1, 0.1, 0.9];
    seq.forEach((p, i) => l.step(p, i / 10));
    expect(l.count).toBe(2);
    expect(l.on).toBe(true);
  });
});
