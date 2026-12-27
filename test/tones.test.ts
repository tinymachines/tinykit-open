// Lib/tones' sums (snapping to a scale, note names, a scale's notes, a cable's mapping, the sequencer's clock). The
// sound itself and the patch bay are held by the example's patch step.
import { describe, expect, test } from "bun:test";
import { ROOTS, Steps, mapCable, midiOf, normalize, noteName, scaleNotes, snap } from "../src/lib/tones";

const C4 = ROOTS[0]!.hz;
describe("tones", () => {
  test("note names and the roots", () => {
    expect(noteName(440)).toBe("A4");
    expect(noteName(261.63)).toBe("C4");
    expect(noteName(466.16)).toBe("A♯4");
    expect(C4).toBeCloseTo(261.63, 1);
    expect(ROOTS).toHaveLength(12);
  });
  test("snapping: chromatic to the nearest semitone, major leaves out C♯, pentatonic keeps its five; free does not snap", () => {
    expect(snap(450, "chromatic")).toBeCloseTo(440, 3);
    expect(noteName(snap(277.18, "major", C4))).toMatch(/^(C|D)4$/);           // C♯4 is not in C major
    for (const hz of [200, 290, 333, 415, 500, 700, 1000]) {
      const n = Math.round(midiOf(snap(hz, "minorPentatonic", C4))) % 12;
      expect([0, 3, 5, 7, 10]).toContain(n);
    }
    expect(snap(450, "free")).toBe(450);
    expect(noteName(snap(392, "major", ROOTS[7]!.hz))).toBe("G4");              // G on G
  });
  test("a scale's notes go up from its root, an octave at a time", () => {
    const n = scaleNotes("minorPentatonic", C4, 6).map(noteName);
    expect(n).toEqual(["C4", "D♯4", "F4", "G4", "A♯4", "C5"]);
    expect(scaleNotes("major", C4, 8).map(noteName)).toEqual(["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"]);
  });
  test("a cable's mapping: pitch in octaves, volume evenly, inverted, a sensor that is off", () => {
    expect(mapCable(0.5, { lo: 220, hi: 880, curve: "pitch" })).toBeCloseTo(440, 6);
    expect(mapCable(0, { lo: 220, hi: 880, curve: "pitch" })).toBeCloseTo(220, 6);
    expect(mapCable(0.25, { lo: 0, hi: 1, curve: "volume" })).toBeCloseTo(0.25, 6);
    expect(mapCable(0.25, { lo: 0, hi: 1, curve: "volume", invert: true })).toBeCloseTo(0.75, 6);
    expect(mapCable(3, { lo: 0, hi: 1, curve: "volume" })).toBe(1);
    expect(normalize(45, 0, 180)).toBe(0.25);
    expect(normalize(null, 0, 1)).toBeNull();
    expect(normalize(-5, 0, 10)).toBe(0);
  });
  test("the sequencer's clock: steps on time, round the loop, never a backlog after a sleep", () => {
    const s = new Steps(120, { per: 2, length: 4 });      // a step every quarter second
    expect(s.due(0)).toEqual([]);
    s.start(10);
    const first = s.due(10, 0.12);
    expect(first.map((x) => x.step)).toEqual([0]);
    expect(first[0]!.at).toBeCloseTo(10.05, 6);
    const more = s.due(11.1, 0.1).map((x) => x.step);
    expect(more).toEqual([1, 2, 3, 0]);
    const late = s.due(60, 0.1);                          // the tab slept: from now, not 48 seconds of steps
    expect(late.length).toBeLessThanOrEqual(1);
    s.stop(); expect(s.due(61)).toEqual([]);
  });
});
