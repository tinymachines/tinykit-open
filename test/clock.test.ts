// The time format (lib/clock.ts, the one implementation; widgets/tc-scrub.js imports it as tc-scan.js imports lib/qrscan.ts) outside the browser: the clock face, the words, the ISO length,
// the subtitle time to the transcript service's own rule, and reading a typed or linked time back.
//   bun test ./test
import { describe, expect, test } from "bun:test";
import { clock, isoDuration, parseClock, spoken, srtTime } from "../src/lib/clock";

describe("clock", () => {
  test("a clock face, seconds cut", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(38.9)).toBe("0:38");
    expect(clock(59)).toBe("0:59");
    expect(clock(382)).toBe("6:22");
    expect(clock(3600)).toBe("1:00:00");
    expect(clock(3723)).toBe("1:02:03");
  });
  test("nothing sensible is 0:00", () => {
    expect(clock(NaN)).toBe("0:00");
    expect(clock(-3)).toBe("0:00");
    expect(clock(Infinity)).toBe("0:00");
  });
});

describe("spoken", () => {
  test("words for a screen reader", () => {
    expect(spoken(124)).toBe("2 minutes 4 seconds");
    expect(spoken(3600)).toBe("1 hour");
    expect(spoken(61)).toBe("1 minute 1 second");
    expect(spoken(0)).toBe("0 seconds");
    expect(spoken(3723)).toBe("1 hour 2 minutes 3 seconds");
    expect(spoken(59.9)).toBe("59 seconds");
    expect(spoken(NaN)).toBe("0 seconds");
  });
});

describe("isoDuration", () => {
  test("a length for <time datetime>", () => {
    expect(isoDuration(382)).toBe("PT6M22S");
    expect(isoDuration(3600)).toBe("PT1H");
    expect(isoDuration(3723)).toBe("PT1H2M3S");
    expect(isoDuration(0)).toBe("PT0S");
  });
});

describe("srtTime", () => {
  test("the service's rule: whole seconds, then the milliseconds cut", () => {
    expect(srtTime(1.309)).toBe("00:00:01,308");
    expect(srtTime(3.68)).toBe("00:00:03,680");
    expect(srtTime(0)).toBe("00:00:00,000");
    expect(srtTime(3723.5)).toBe("01:02:03,500");
    expect(srtTime(-1)).toBe("00:00:00,000");
  });
});

describe("parseClock", () => {
  test("the forms it reads", () => {
    expect(parseClock("2:04")).toBe(124);
    expect(parseClock("124")).toBe(124);
    expect(parseClock("2m4s")).toBe(124);
    expect(parseClock("1h2m3s")).toBe(3723);
    expect(parseClock("1:02:03")).toBe(3723);
    expect(parseClock("t=124s")).toBe(124);
    expect(parseClock("t=124")).toBe(124);
    expect(parseClock(" 0:38 ")).toBe(38);
    expect(parseClock("90:00")).toBe(5400);
  });
  test("what it refuses", () => {
    for (const x of ["2:4:", "abc", "-3", "", "2:4", "1:60", "1:2:03", "2.5", "1h2x", "s"]) expect(parseClock(x)).toBeNull();
  });
  test("a time round trips through the clock face", () => {
    for (const s of [0, 38, 382, 3723, 86399]) expect(parseClock(clock(s))).toBe(s);
  });
});
