// Times of a recording, in seconds from its start, as people read them, say them and as files write them. No DOM,
// nothing read from the app. widgets/tc-scrub.js imports it too (its clock format): Vite compiles a TypeScript module
// a widget imports as it does any other, and an app's TypeScript reads the types here, which it would not from a
// JavaScript file under node_modules.
//   import { clock, spoken, isoDuration, srtTime, parseClock } from "@tinymachines/kit/lib/clock";
//   clock(382) "6:22"   spoken(124) "2 minutes 4 seconds"   isoDuration(382) "PT6M22S"
//   srtTime(1.309) "00:00:01,308"   parseClock("1:02:03") 3723

/** whole seconds, never negative; NaN and anything below zero are 0 */
const whole = (s: number): number => (Number.isFinite(s) && s > 0 ? Math.floor(s) : 0);
const two = (n: number): string => String(n).padStart(2, "0");

/**
 * A time on a clock face: 0 "0:00", 38.9 "0:38", 382 "6:22", 3723 "1:02:03". Seconds are cut, not rounded.
 */
export function clock(s: number): string {
  const t = whole(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/**
 * The same time in words, for a screen reader: 124 "2 minutes 4 seconds", 3600 "1 hour", 0 "0 seconds".
 */
export function spoken(s: number): string {
  const t = whole(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const say = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts = [h && say(h, "hour"), m && say(m, "minute"), sec && say(sec, "second")].filter(Boolean);
  return parts.length ? parts.join(" ") : "0 seconds";
}

/**
 * A length for <time datetime>: 382 "PT6M22S", 3600 "PT1H", 0 "PT0S".
 */
export function isoDuration(s: number): string {
  const t = whole(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return `PT${h ? `${h}H` : ""}${m ? `${m}M` : ""}${sec || !t ? `${sec}S` : ""}`;
}

/**
 * A subtitle file's time (SubRip): 1.309 "00:00:01,308", 3.68 "00:00:03,680". The rule is the transcript service's own,
 * so a file rebuilt here matches its byte for byte: the whole seconds, then the fraction's milliseconds cut, not rounded
 * (1.309 - 1 is 0.30899... in floating point, so 308).
 */
export function srtTime(s: number): string {
  const x = Number.isFinite(s) && s > 0 ? s : 0, t = Math.floor(x), ms = Math.floor((x - t) * 1000);
  return `${two(Math.floor(t / 3600))}:${two(Math.floor((t % 3600) / 60))}:${two(t % 60)},${String(ms).padStart(3, "0")}`;
}

/**
 * A time someone typed or linked, in seconds: "2:04", "124", "2m4s", "1h2m3s", "1:02:03", "t=124s" (a link's own way).
 * After the first part of a clock face each part is two digits under 60. Anything else, "-3" and "2:4:" among them, is null.
 */
export function parseClock(x: string): number | null {
  if (typeof x !== "string") return null;
  const v = x.trim().replace(/^t=/i, "");
  if (/^\d+$/.test(v)) return Number(v);
  const face = /^(?:(\d+):)?(\d+):([0-5]\d)$/.exec(v);
  if (face) {
    const [, h, m, s] = face;
    if (h !== undefined && !/^[0-5]\d$/.test(m)) return null;
    return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s);
  }
  const units = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(v);
  if (units && v) return Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
  return null;
}
