// Lib/listen's sums (the level, the room's quiet, the voice light, the constraints, a clip's name) and the spectrum's
// scales (components/Spectrum). The microphone and the drawing are held by the example's spectrum step.
import { describe, expect, test } from "bun:test";
import { MIC_PLAIN, NoiseFloor, VoiceLight, clipName, hzOf, levelDb, logAt, micConstraints, pitchMarks } from "../src/lib/listen";

describe("listen", () => {
  test("a full-scale sine is -3 dB, silence is the least, half scale is 6 dB down", () => {
    const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000));
    expect(levelDb(sine)).toBeCloseTo(-3.01, 1);
    expect(levelDb(new Float32Array(512))).toBe(-100);
    expect(levelDb(sine.map((x) => x / 2)) - levelDb(sine)).toBeCloseTo(-6.02, 1);
  });
  test("the room's quiet is a low percentile: a voice does not lift it", () => {
    const f = new NoiseFloor({ size: 100, at: 0.1, least: 30 });
    for (let i = 0; i < 80; i++) f.push(-60 + (i % 3));
    expect(f.ready).toBe(true);
    for (let i = 0; i < 20; i++) f.push(-20);
    expect(f.floor).toBe(-60);
    f.reset(); expect(f.floor).toBeNull(); expect(f.ready).toBe(false);
  });
  test("the voice light comes on over the floor and holds through a gap between words", () => {
    const v = new VoiceLight({ above: 10, hang: 0.3 });
    expect(v.step(-55, -60, 0.1)).toBe(false);
    expect(v.step(-45, -60, 0.1)).toBe(true);
    expect(v.step(-58, -60, 0.1)).toBe(true);
    expect(v.step(-58, -60, 0.1)).toBe(true);
    expect(v.step(-58, -60, 0.1)).toBe(false);
    expect(new VoiceLight().step(-10, null, 0.1)).toBe(false);
  });
  test("the browser's cleaners are off unless asked for; a device is exact, a rate and a count are wishes", () => {
    expect(micConstraints(MIC_PLAIN)).toEqual({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });
    expect(micConstraints({ ...MIC_PLAIN, deviceId: "abc", sampleRate: 16000, channelCount: 2, echoCancellation: true }))
      .toEqual({ echoCancellation: true, noiseSuppression: false, autoGainControl: false, deviceId: { exact: "abc" }, sampleRate: { ideal: 16000 }, channelCount: { ideal: 2 } });
  });
  test("a clip's name has the time and the ending of how it was recorded", () => {
    const at = new Date(2026, 11, 12, 21, 5, 9);
    expect(clipName("audio/webm;codecs=opus", at)).toBe("room-2026-12-12-210509.webm");
    expect(clipName("audio/mp4", at)).toBe("room-2026-12-12-210509.m4a");
    expect(clipName("audio/ogg", at, "desk")).toBe("desk-2026-12-12-210509.ogg");
  });
});

describe("spectrum scales", () => {
  test("a log scale: each tenfold the same width", () => {
    expect(logAt(40, 40, 20000)).toBe(0);
    expect(logAt(20000, 40, 20000)).toBeCloseTo(1, 9);
    expect(logAt(1000, 100, 10000)).toBeCloseTo(0.5, 9);
    expect(logAt(10, 40, 20000)).toBe(0);
  });
  test("a bin's pitch, and the marks with their words", () => {
    expect(hzOf(512, 1024, 48000)).toBe(12000);
    expect(pitchMarks(40, 20000).map((m) => m.says)).toEqual(["50", "100", "200", "500", "1k", "2k", "5k", "10k", "20k"]);
    expect(pitchMarks(40, 8000).at(-1)!.says).toBe("5k");
  });
});
