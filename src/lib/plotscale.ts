// A plot's scales (the scatter's log axes): where the ticks go and what they say, for time (a moment as epoch
// milliseconds, ticks on whole years, months, days or hours), a linear range (ticks on 1, 2 and 5 times a power of
// ten) and a log one (each power of ten, with 2 and 5 between when there is room). Plain functions with no DOM, so a
// test can hold them; components/Plot draws with them.

export type ScaleKind = "time" | "linear" | "log";
export interface Tick { v: number; label: string; major?: boolean }

const DAY = 86_400_000, HOUR = 3_600_000, MIN = 60_000;

/** a range opened up a little and to round ends, for a linear scale (never empty) */
export function niceRange(lo: number, hi: number, count = 5): [number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (lo === hi) { const d = Math.abs(lo) || 1; return [lo - d / 2, hi + d / 2]; }
  const step = niceStep((hi - lo) / count);
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

/** 1, 2 or 5 times a power of ten, the nearest above `raw` */
export function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.abs(raw) || 1)), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

const trim = (n: number, step: number) => {
  const dp = Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)));
  return dp ? n.toFixed(dp) : String(Math.round(n));
};

/** ticks on 1, 2 and 5 times a power of ten, about `count` of them and never fewer than `min` where the range has
 * them (a phone's plot asked for two and showed two; the step goes down, 5 to 2 to 1, until there are three) */
export function linearTicks(lo: number, hi: number, count = 5, fmt?: (v: number) => string, min = 3): Tick[] {
  const at = (step: number): Tick[] => {
    const out: Tick[] = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) {
      const x = Math.abs(v) < step * 1e-9 ? 0 : v;
      out.push({ v: x, label: fmt ? fmt(x) : Number(trim(x, step)).toLocaleString("en-US", { maximumFractionDigits: 6 }), major: true });
    }
    return out;
  };
  let step = niceStep((hi - lo) / Math.max(1, count)), out = at(step);
  for (let i = 0; out.length < min && hi > lo && i < 6; i++) { step = niceStep(step / 2.5); out = at(step); }
  return out;
}

/** each power of ten between, and 2 and 5 times each when the range is under five decades */
export function logTicks(lo: number, hi: number, fmt?: (v: number) => string): Tick[] {
  if (!(lo > 0) || !(hi > lo)) return [];
  const out: Tick[] = [], a = Math.floor(Math.log10(lo)), b = Math.ceil(Math.log10(hi)), few = b - a <= 4;
  // one number style along the axis (10,000 read "1e4" beside "1,000"): whole numbers while every label is short enough
  // to stand beside the axis (a ten-thousandth to a million), powers of ten for every label otherwise
  const plain = a >= -4 && b <= 6;
  const say = (v: number) => (fmt ? fmt(v) : plain ? v.toLocaleString("en-US", { maximumFractionDigits: 6 }) : `1e${Math.round(Math.log10(v))}`);
  for (let e = a; e <= b; e++) for (const m of few ? [1, 2, 5] : [1]) {
    const v = m * 10 ** e;
    if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push({ v, label: m === 1 ? say(v) : "", major: m === 1 });
  }
  // under three powers of ten in the range (1 to 10, 1 to 100): the 2s and 5s are written too, so the axis has three
  // labels or more to read a value against
  if (out.filter((k) => k.label).length < 3) for (const k of out) if (!k.label) k.label = say(k.v);
  return out;
}

/** time ticks on whole units: about `count` of them, labelled in the language (UTC unless `zone` says). Never fewer
 * than `min` where the span has them (a phone's plot asked for two and got one, "Aug 25"): the unit is
 *  stepped down, years to months to days to hours, until there are that many. */
export function timeTicks(lo: number, hi: number, count = 6, lang = "en", zone = "UTC", min = 3): Tick[] {
  const span = Math.max(1, hi - lo), per = span / Math.max(1, count);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { timeZone: zone, ...o });
  const d0 = new Date(lo);
  const years = (step: number): Tick[] => {
    const out: Tick[] = [];
    for (let y = Math.floor(d0.getUTCFullYear() / step) * step; ; y += step) {
      const t = Date.UTC(y, 0, 1); if (t > hi) break; if (t >= lo) out.push({ v: t, label: String(y), major: true });
    }
    return out;
  };
  const months = (step: number): Tick[] => {
    const out: Tick[] = [], f = fmt({ month: "short", year: "numeric" });
    let y = d0.getUTCFullYear(), m = d0.getUTCMonth() + 1;
    for (; ; m++) {
      if (m > 11) { y++; m = 0; }
      if (m % step) continue;
      const t = Date.UTC(y, m, 1); if (t > hi) break; if (t >= lo) out.push({ v: t, label: f.format(t), major: m === 0 });
    }
    return out;
  };
  const units = (step: number): Tick[] => {
    const out: Tick[] = [];
    const f = step >= DAY ? fmt({ month: "short", day: "numeric" }) : fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
    const day = fmt({ month: "short", day: "numeric" });
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) {
      const midnight = t % DAY === 0;
      out.push({ v: t, label: step < DAY && midnight ? day.format(t) : f.format(t), major: midnight });
    }
    return out;
  };
  // every way of cutting time, coarse to fine: whole years (1, 2 and 5 times a power of ten), months, then days down to a minute
  const YEARS = [500, 200, 100, 50, 20, 10, 5, 2, 1], MONTHS = [6, 3, 2, 1], UNITS = [14 * DAY, 7 * DAY, 2 * DAY, DAY, 12 * HOUR, 6 * HOUR, 3 * HOUR, HOUR, 30 * MIN, 15 * MIN, 5 * MIN, MIN];
  const first = per >= 300 * DAY ? niceStep(per / (365.25 * DAY)) : 0;   // the step in years, where the span is years
  const rungs: (() => Tick[])[] = [...(first ? [first, ...YEARS.filter((n) => n < first)] : []).map((n) => () => years(n)), ...MONTHS.map((n) => () => months(n)), ...UNITS.map((n) => () => units(n))];
  const ny = rungs.length - MONTHS.length - UNITS.length;
  let at = 0;
  if (!first && per >= 25 * DAY) at = ny + MONTHS.indexOf(per >= 150 * DAY ? 6 : per >= 75 * DAY ? 3 : per >= 50 * DAY ? 2 : 1);
  else if (!first) at = ny + MONTHS.length + Math.max(0, UNITS.filter((u) => u >= per).length - 1);
  let out = rungs[at]!();
  while (out.length < min && at < rungs.length - 1) out = rungs[++at]!();
  return out;
}

/** every how many ticks a label is written, so labels `widest` px wide stand clear of each other at `room` px a tick,
 * and at least `min` of `n` are still written. 1 writes every one. */
export function labelEvery(n: number, room: number, widest: number, min = 3): number {
  const want = Math.max(1, Math.ceil((widest + 8) / Math.max(1, room)));
  return Math.max(1, Math.min(want, Math.floor((n - 1) / Math.max(1, min - 1)) || 1));
}

/** a value's place on a scale, 0 to 1 */
export function place(kind: ScaleKind, v: number, lo: number, hi: number): number {
  if (kind === "log") return v > 0 && lo > 0 ? (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo) || 1) : NaN;
  return (v - lo) / (hi - lo || 1);
}

/** a moment from what data gives (epoch milliseconds, an ISO string, a Date) */
export const ms = (t: number | string | Date): number => (typeof t === "number" ? t : typeof t === "string" ? Date.parse(t) : t.getTime());

/** a reference line that is not level: y is `at` where x is 0 and rises by `slope` for each 1 across.
 *  Its points between the across axis's ends: two where both scales are linear, enough for a curve where one is log. */
export function slopeLine(at: number, slope: number, xk: ScaleKind, yk: ScaleKind, x0: number, x1: number): [number, number][] {
  const n = xk === "log" || yk === "log" ? 96 : 1;
  return Array.from({ length: n + 1 }, (_, i): [number, number] => { const x = xk === "log" ? x0 * (x1 / x0) ** (i / n) : x0 + ((x1 - x0) * i) / n; return [x, at + slope * x]; });
}
