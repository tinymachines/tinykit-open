// Named features from a phone's sensors (for the sensor lab on tinykit's lab page): each one a number with a plain
// name, worked out on the device from what the microphone, the motion sensors, the compass, the light sensor and the
// camera give, so a small model (lib/teach) can be taught over them. Nothing here is sent anywhere.
//
//   sound      flatness(spectrumDb, rate)   hiss against tone: 1 is white noise, near 0 a whistle or a hum
//              zeroCrossings(buf, rate)     how often the wave crosses zero, a second: high for hiss and s sounds
//              pitchOf(buf, rate)           the voice's pitch and how clear it is (autocorrelation), or null
//              new Steadiness()             how steady that pitch has held over the last second, 0 to 1
//              new Rhythm({lo, hi})         the strongest beat in a level over the last few seconds, a second:
//                                           syllables come about four a second, footsteps about two
//   motion     new MotionWindow()           shake (how much the push of the phone varies), tilt from flat, turning
//              headingOf(event)             the compass heading, where the browser gives one
//   light      openLight(onLux)             the ambient light sensor, where the browser has one (few do)
//   camera     greyFrame(video, side, out)  a square grey frame from a video, for brightness or a model's features
//              brightness(grey)             its mean, 0 to 255
//   baseline   new Baseline()               the quiet state, held while the reader calibrates: a mean and spread each
//   speaker    playTone(ctx, hz), playChirp(ctx, from, to)   the speaker as an output, after a press
//
// The microphone itself is lib/listen (openMic, levelDb, NoiseFloor); the motion sensors' permission on iOS is
// lib/motion's Recorder.allow(), from a press.

/** Hiss against tone: the spectral flatness (the geometric mean of the power over its arithmetic mean) of the bins
 *  between `lo` and `hi` Hz. White noise reads near 1, a pure tone near 0, a voice between. `db` is one value per bin
 *  from 0 Hz to half the sample rate, as an analyser fills it; bins with no sound are left out. */
export function flatness(db: ArrayLike<number>, rate: number, lo = 100, hi = 8000): number {
  const n = db.length, a = Math.max(1, Math.floor((lo / (rate / 2)) * n)), b = Math.min(n, Math.ceil((hi / (rate / 2)) * n));
  let logSum = 0, sum = 0, k = 0;
  for (let i = a; i < b; i++) {
    const d = db[i]!;
    if (!Number.isFinite(d)) continue;
    const p = Math.pow(10, d / 10);
    logSum += Math.log(p); sum += p; k++;
  }
  if (!k || sum <= 0) return 0;
  return Math.min(1, Math.exp(logSum / k) / (sum / k));
}

/** How often the wave crosses zero, a second. A low hum crosses a few hundred times, hiss and "s" thousands. Samples
 *  inside `dead` of zero do not count as a side, so the quiet's own crackle does not count either. */
export function zeroCrossings(buf: ArrayLike<number>, rate: number, dead = 1e-4): number {
  let side = 0, n = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i]!, s = x > dead ? 1 : x < -dead ? -1 : 0;
    if (s && side && s !== side) n++;
    if (s) side = s;
  }
  return buf.length ? (n * rate) / buf.length : 0;
}

/** The pitch of a stretch of samples between `lo` and `hi` Hz, by normalised autocorrelation, with how clear it is
 *  (1 a pure tone, under about 0.6 not a pitch at all), or null when nothing in range is clear enough. */
export function pitchOf(buf: ArrayLike<number>, rate: number, { lo = 70, hi = 600, clear = 0.6 } = {}): { hz: number; clarity: number } | null {
  const n = buf.length, minLag = Math.max(2, Math.floor(rate / hi)), maxLag = Math.min(n - 2, Math.ceil(rate / lo));
  if (maxLag <= minLag) return null;
  let best = 0, at = -1;
  const r = new Float64Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let xy = 0, xx = 0, yy = 0;
    for (let i = 0; i + lag < n; i++) { const x = buf[i]!, y = buf[i + lag]!; xy += x * y; xx += x * x; yy += y * y; }
    r[lag] = xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
  }
  // the first peak that is nearly as clear as the clearest: the fundamental, not a multiple of its period
  for (let lag = minLag; lag <= maxLag; lag++) if (r[lag]! > best) best = r[lag]!;
  if (best < clear) return null;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (r[lag]! >= 0.9 * best && r[lag]! >= r[lag - 1]! && r[lag]! >= r[lag + 1]!) { at = lag; break; }
  }
  if (at < 0) return null;
  // between the samples: a parabola through the peak and its neighbours
  const a = r[at - 1]!, b = r[at]!, c = r[at + 1]!, d = a - 2 * b + c, shift = d ? (0.5 * (a - c)) / d : 0;
  return { hz: rate / (at + Math.max(-0.5, Math.min(0.5, shift))), clarity: b };
}

/** How steady the pitch has held over the last `size` readings: 1 when it holds still (a hum, a sung note), lower as
 *  it wanders (speech moves several semitones a second), 0 when too few readings had a pitch at all. */
export class Steadiness {
  readonly size: number;
  private hist: (number | null)[] = [];
  constructor({ size = 10 } = {}) { this.size = size; }
  push(hz: number | null): number {
    this.hist.push(hz && hz > 0 ? 12 * Math.log2(hz / 440) : null);
    if (this.hist.length > this.size) this.hist.shift();
    return this.value;
  }
  get value(): number {
    const v = this.hist.filter((x): x is number => x != null);
    if (v.length < Math.max(3, this.size / 2)) return 0;
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    return (v.length / this.hist.length) / (1 + sd);
  }
  reset(): void { this.hist = []; }
}

/** The strongest beat in a level over the last `seconds`: pushed at any rate with its time, laid onto an even grid of
 *  `grid` a second, its mean taken off, and its power read at each rate from `lo` to `hi` a second. `rate` is the
 *  strongest, `strength` the share of the power across that range within half a beat a second of it (near 1 a clean
 *  beat, under about 0.4 no beat to speak of). */
export class Rhythm {
  readonly lo: number; readonly hi: number; readonly seconds: number; readonly grid: number;
  private pts: { t: number; v: number }[] = [];
  constructor({ lo = 1, hi = 10, seconds = 3, grid = 40 } = {}) { this.lo = lo; this.hi = hi; this.seconds = seconds; this.grid = grid; }
  push(v: number, t: number): void {
    this.pts.push({ t, v });
    while (this.pts.length && this.pts[0]!.t < t - this.seconds) this.pts.shift();
  }
  read(): { rate: number; strength: number } {
    const p = this.pts;
    if (p.length < 8) return { rate: 0, strength: 0 };
    const t0 = p[0]!.t, span = p[p.length - 1]!.t - t0;
    if (span < this.seconds * 0.6) return { rate: 0, strength: 0 };
    const n = Math.floor(span * this.grid), x = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + i / this.grid;
      while (j < p.length - 2 && p[j + 1]!.t < t) j++;
      const a = p[j]!, b = p[j + 1] ?? a, f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
      x[i] = a.v + (b.v - a.v) * Math.max(0, Math.min(1, f));
    }
    const m = x.reduce((s, v) => s + v, 0) / n;
    let total = 0;
    for (let i = 0; i < n; i++) { x[i] = (x[i]! - m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))); total += x[i]! ** 2; }
    if (total <= 1e-12) return { rate: 0, strength: 0 };
    const step = 0.25, pw: { f: number; p: number }[] = [];
    for (let f = this.lo; f <= this.hi + 1e-9; f += step) {
      let re = 0, im = 0;
      const w = (2 * Math.PI * f) / this.grid;
      for (let i = 0; i < n; i++) { re += x[i]! * Math.cos(w * i); im += x[i]! * Math.sin(w * i); }
      pw.push({ f, p: re * re + im * im });
    }
    const top = pw.reduce((a, b) => (b.p > a.p ? b : a), pw[0]!), sum = pw.reduce((a, b) => a + b.p, 0);
    // a few seconds cannot tell rates apart closer than about half a beat a second: the peak's power is its own and
    // its neighbours' within that
    const near = pw.filter((b) => Math.abs(b.f - top.f) <= 0.5).reduce((a, b) => a + b.p, 0);
    return { rate: top.f, strength: sum > 0 ? near / sum : 0 };
  }
  reset(): void { this.pts = []; }
}

type V3 = [number, number, number];

/** The phone's motion over the last `seconds`, from devicemotion: `push` each event's acceleration with gravity
 *  (m/s^2) and rotation rate (deg/s, any axis order: only its size is used), with the event's time in seconds. */
export class MotionWindow {
  readonly seconds: number;
  private pts: { t: number; a: V3; mag: number; turn: number }[] = [];
  readonly steps = new Rhythm({ lo: 0.75, hi: 3.5, seconds: 4, grid: 40 });
  constructor({ seconds = 1 } = {}) { this.seconds = seconds; }
  push(a: V3, rate: V3 | null, t: number): void {
    const mag = Math.hypot(a[0], a[1], a[2]), turn = rate ? Math.hypot(rate[0], rate[1], rate[2]) : 0;
    this.pts.push({ t, a, mag, turn });
    while (this.pts.length && this.pts[0]!.t < t - this.seconds) this.pts.shift();
    this.steps.push(mag, t);
  }
  /** shake: the spread of the push's size (m/s^2; 0 lying still, a few walking, more shaken); tilt: degrees from lying
   *  flat face up (90 upright, 180 face down); turn: the mean rate of turning (deg/s); steps: the push's beat, a second
   *  (walking is about two), 0 when there is none to speak of. */
  read(): { shake: number; tilt: number; turn: number; steps: number } | null {
    const p = this.pts;
    if (p.length < 3) return null;
    const m = p.reduce((s, x) => s + x.mag, 0) / p.length;
    const shake = Math.sqrt(p.reduce((s, x) => s + (x.mag - m) ** 2, 0) / p.length);
    const g: V3 = [0, 0, 0];
    for (const x of p) { g[0] += x.a[0]; g[1] += x.a[1]; g[2] += x.a[2]; }
    const gm = Math.hypot(g[0], g[1], g[2]);
    const tilt = gm > 0 ? (Math.acos(Math.max(-1, Math.min(1, g[2] / gm))) * 180) / Math.PI : 0;
    const turn = p.reduce((s, x) => s + x.turn, 0) / p.length;
    const b = this.steps.read();
    return { shake, tilt, turn, steps: b.strength >= 0.4 && shake > 0.3 ? b.rate : 0 };
  }
  reset(): void { this.pts = []; this.steps.reset(); }
}

/** The compass heading from a deviceorientation event, degrees clockwise from north: iOS's webkitCompassHeading, or
 *  an absolute event's alpha the other way round. Null where the event is not tied to north. */
export function headingOf(e: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number }): number | null {
  if (typeof e.webkitCompassHeading === "number" && Number.isFinite(e.webkitCompassHeading)) return ((e.webkitCompassHeading % 360) + 360) % 360;
  if (e.absolute && e.alpha != null) return ((360 - e.alpha) % 360 + 360) % 360;
  return null;
}

/** The ambient light sensor, where the browser has one (Chrome on Android behind a setting, few others): calls
 *  `onLux` with each reading, and returns a stop. Null when there is none to open. */
export function openLight(onLux: (lux: number) => void, onError?: (e: Error) => void): (() => void) | null {
  const Ctor = (globalThis as unknown as { AmbientLightSensor?: new (o: { frequency: number }) => EventTarget & { illuminance: number; start(): void; stop(): void } }).AmbientLightSensor;
  if (!Ctor) return null;
  try {
    const s = new Ctor({ frequency: 10 });
    s.addEventListener("reading", () => onLux(s.illuminance));
    s.addEventListener("error", (e) => onError?.(((e as unknown as { error?: Error }).error) ?? new Error("light sensor")));
    s.start();
    return () => s.stop();
  } catch (e) { onError?.(e as Error); return null; }
}

/** A square grey frame of `side` pixels from the middle of a video (or any image a canvas can draw), into `out`. */
export function greyFrame(src: CanvasImageSource & { videoWidth?: number; videoHeight?: number; width?: number | SVGAnimatedLength; height?: number | SVGAnimatedLength },
  side: number, out: Uint8Array, canvas?: HTMLCanvasElement | OffscreenCanvas): Uint8Array {
  const c = canvas ?? (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(side, side) : Object.assign(document.createElement("canvas"), { width: side, height: side }));
  c.width = side; c.height = side;
  const g = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!g) return out;
  const w = src.videoWidth || (typeof src.width === "number" ? src.width : side), h = src.videoHeight || (typeof src.height === "number" ? src.height : side);
  const s = Math.min(w, h);
  g.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, side, side);
  const d = g.getImageData(0, 0, side, side).data;
  for (let i = 0, j = 0; j < out.length && i < d.length; i += 4, j++) out[j] = (d[i]! * 77 + d[i + 1]! * 150 + d[i + 2]! * 29) >> 8;
  return out;
}

/** How bright a grey frame is: its mean, 0 to 255. */
export function brightness(grey: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < grey.length; i++) s += grey[i]!;
  return grey.length ? s / grey.length : 0;
}

/** The quiet state: readings pushed while the reader calibrates, a mean and a spread each, so a reading can be said
 *  against it ("12 over the quiet"). A reading that was not there (null) is left out of its own mean. */
export class Baseline {
  private sums: number[] = []; private sq: number[] = []; private ns: number[] = []; private len = 0;
  push(x: (number | null)[]): void {
    this.len = Math.max(this.len, x.length);
    x.forEach((v, i) => {
      if (v == null || !Number.isFinite(v)) return;
      this.sums[i] = (this.sums[i] ?? 0) + v; this.sq[i] = (this.sq[i] ?? 0) + v * v; this.ns[i] = (this.ns[i] ?? 0) + 1;
    });
  }
  get n(): number { return Math.max(0, ...this.ns.filter((v) => v != null)); }
  mean(i: number): number | null { const n = this.ns[i]; return n ? this.sums[i]! / n : null; }
  spread(i: number): number | null {
    const n = this.ns[i]; if (!n) return null;
    const m = this.sums[i]! / n;
    return Math.sqrt(Math.max(0, this.sq[i]! / n - m * m));
  }
  /** what a page keeps: the mean and spread of each reading, null where it had none */
  toJSON(): { mean: (number | null)[]; spread: (number | null)[]; n: number } {
    const len = this.len;
    return { mean: Array.from({ length: len }, (_, i) => this.mean(i)), spread: Array.from({ length: len }, (_, i) => this.spread(i)), n: this.n };
  }
  reset(): void { this.sums = []; this.sq = []; this.ns = []; this.len = 0; }
}

/** A tone from the speaker: `hz` for `seconds`, faded in and out so it does not click. Call it after a press. */
export function playTone(ctx: AudioContext, hz: number, { seconds = 0.4, gain = 0.2 } = {}): void {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.frequency.value = hz;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.setValueAtTime(gain, t + seconds - 0.03); g.gain.linearRampToValueAtTime(0, t + seconds);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + seconds + 0.01);
}

/** A chirp from the speaker: a sweep from `from` to `to` Hz over `seconds`, rising evenly across the octaves. */
export function playChirp(ctx: AudioContext, from: number, to: number, { seconds = 0.6, gain = 0.2 } = {}): void {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.setValueAtTime(gain, t + seconds - 0.03); g.gain.linearRampToValueAtTime(0, t + seconds);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + seconds + 0.01);
}
