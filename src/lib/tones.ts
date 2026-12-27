// Pure tones on the device (for the tone patch bay on tinykit's lab page): a few sine oscillators, each with a pitch
// and a volume, a master volume and mute, pitch snapped to a scale so it always sounds musical, a cable's mapping
// from a sensor's reading to an input, and a step sequencer's clock. Nothing is sent anywhere; nothing sounds until
// the page makes a ToneBank, which it does from a press (a browser holds sound back until one).
//
//   const bank = new ToneBank(new AudioContext(), 3)   after a press
//   bank.set(0, { hz: 440, vol: 0.5 })                 an oscillator's pitch and volume, glided so it does not click
//   bank.master(0.8); bank.mute(true)
//   snap(hz, "major", 261.63)                          the nearest note of C major
//   mapCable(0.3, { lo: 220, hi: 880, curve: "pitch" })   a reading of 0 to 1 to an input's range
//   new Steps(bpm).due(now, ahead)                     the sequencer's steps to schedule
//   bank.note(hz, at, seconds)                         one short tone, for the sequencer
// The output's spectrum is bank.analyser, for components/Spectrum (spectrumOf from lib/listen).

/** The scales a pitch may snap to: semitones above the root, within one octave. "free" does not snap. */
export const SCALES = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minorPentatonic: [0, 3, 5, 7, 10],
} as const;
export type ScaleId = keyof typeof SCALES | "free";
export const SCALE_IDS: ScaleId[] = ["free", "chromatic", "major", "minorPentatonic"];

const A4 = 440;
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
/** a pitch as a MIDI note number, not rounded (A4 is 69) */
export const midiOf = (hz: number): number => 69 + 12 * Math.log2(hz / A4);
export const hzOfMidi = (m: number): number => A4 * Math.pow(2, (m - 69) / 12);
/** the nearest note's name and octave: "A4", "C♯5" */
export function noteName(hz: number): string {
  if (!(hz > 0)) return "–";
  const m = Math.round(midiOf(hz));
  return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}
/** the roots a page may offer, C4 to B4 */
export const ROOTS = NAMES.map((name, i) => ({ name, hz: hzOfMidi(60 + i) }));

/** The nearest note of `scale` on `root` (any octave of it), or the pitch as it is for "free". */
export function snap(hz: number, scale: ScaleId, root = ROOTS[0]!.hz): number {
  if (scale === "free" || !(hz > 0)) return hz;
  const steps = SCALES[scale], m = midiOf(hz), r = midiOf(root);
  const rel = m - r, oct = Math.floor(rel / 12);
  let best = Infinity, out = m;
  for (const o of [oct - 1, oct, oct + 1]) for (const s of steps) {
    const cand = r + 12 * o + s;
    if (Math.abs(cand - m) < best) { best = Math.abs(cand - m); out = cand; }
  }
  return hzOfMidi(out);
}

/** The `n` notes of a scale going up from its root, for the sequencer's rows (chromatic and free give semitones). */
export function scaleNotes(scale: ScaleId, root: number, n: number): number[] {
  const steps: readonly number[] = scale === "free" ? SCALES.chromatic : SCALES[scale];
  return Array.from({ length: n }, (_, i) => hzOfMidi(midiOf(root) + 12 * Math.floor(i / steps.length) + steps[i % steps.length]!));
}

/** A sensor's reading as 0 to 1 across its feature's range, clamped; null stays null (its sensor is off). */
export function normalize(v: number | null, min: number, max: number): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.max(0, Math.min(1, (v - min) / (max - min || 1)));
}

/** A cable's mapping: where a reading of 0 to 1 lands in its input's range. A pitch moves evenly in octaves from
 *  `lo` to `hi` Hz (so the middle of 220 to 880 is 440); a volume moves evenly from `lo` to `hi` (0 to 1). `invert`
 *  turns it round: a high reading gives the low end. */
export interface Mapping { lo: number; hi: number; invert?: boolean; curve: "pitch" | "volume" }
export function mapCable(u: number, m: Mapping): number {
  const x = Math.max(0, Math.min(1, m.invert ? 1 - u : u));
  if (m.curve === "pitch") { const lo = Math.max(1, m.lo), hi = Math.max(1, m.hi); return lo * Math.pow(hi / lo, x); }
  return m.lo + (m.hi - m.lo) * x;
}

/** The step sequencer's clock: at `bpm`, `per` steps a beat, `length` steps round. `due(now, ahead)` gives each step
 *  that starts before `now + ahead` and has not been given yet, with its time, so the page schedules it on the audio
 *  clock (a timer alone wanders by tens of milliseconds). */
export class Steps {
  bpm: number; per: number; length: number;
  private next = 0; private at = 0; private started = false;
  constructor(bpm = 100, { per = 2, length = 8 } = {}) { this.bpm = bpm; this.per = per; this.length = length; }
  get seconds(): number { return 60 / this.bpm / this.per; }
  start(now: number): void { this.next = 0; this.at = now + 0.05; this.started = true; }
  stop(): void { this.started = false; }
  get running(): boolean { return this.started; }
  due(now: number, ahead = 0.12): { step: number; at: number }[] {
    const out: { step: number; at: number }[] = [];
    if (!this.started) return out;
    // fallen far behind (the tab slept): start again from now rather than play every step it missed
    if (this.at < now - 1) this.at = now + 0.02;
    while (this.at < now + ahead) {
      out.push({ step: this.next, at: this.at });
      this.next = (this.next + 1) % this.length;
      this.at += this.seconds;
    }
    return out;
  }
}

/** A few sine oscillators into a master volume and mute, and a tap for the output's spectrum. Every oscillator runs
 *  from the start at volume 0; `set` glides its pitch and volume over `glide` seconds so a change never clicks. */
export class ToneBank {
  readonly ctx: AudioContext;
  readonly analyser: AnalyserNode;
  readonly voices: { osc: OscillatorNode; gain: GainNode }[];
  private out: GainNode; private muter: GainNode;
  glide = 0.04;
  private level = 0.8; private muted = false;
  constructor(ctx: AudioContext, n = 3, { fftSize = 2048 } = {}) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = this.level;
    this.muter = ctx.createGain(); this.muter.gain.value = 1;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = fftSize; this.analyser.smoothingTimeConstant = 0.6; this.analyser.minDecibels = -110; this.analyser.maxDecibels = -10;
    // the spectrum reads before the mute, so a muted patch still shows what it would play
    this.out.connect(this.analyser);
    this.out.connect(this.muter).connect(ctx.destination);
    this.voices = Array.from({ length: n }, () => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = 440; gain.gain.value = 0;
      osc.connect(gain).connect(this.out);
      osc.start();
      return { osc, gain };
    });
  }
  /** an oscillator's pitch (Hz) and volume (0 to 1); either may be left out */
  set(i: number, { hz, vol }: { hz?: number; vol?: number }): void {
    const v = this.voices[i]; if (!v) return;
    const t = this.ctx.currentTime;
    if (hz != null && Number.isFinite(hz)) v.osc.frequency.setTargetAtTime(Math.max(20, Math.min(20000, hz)), t, this.glide);
    if (vol != null && Number.isFinite(vol)) v.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)) / Math.max(1, this.voices.length), t, this.glide);
  }
  master(v: number): void { this.level = Math.max(0, Math.min(1, v)); this.out.gain.setTargetAtTime(this.level, this.ctx.currentTime, this.glide); }
  mute(on: boolean): void { this.muted = on; this.muter.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.015); }
  get isMuted(): boolean { return this.muted; }
  /** one short tone at `at` on the audio clock, for the sequencer: a sine with a quick rise and fall */
  note(hz: number, at: number, seconds = 0.2, vol = 0.5): void {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), peak = Math.max(0, Math.min(1, vol)) / 2;
    o.type = "sine"; o.frequency.value = hz;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + 0.01); g.gain.setTargetAtTime(0, at + seconds * 0.4, seconds * 0.25);
    o.connect(g).connect(this.out);
    o.start(at); o.stop(at + seconds * 1.6);
  }
  close(): void { for (const v of this.voices) { try { v.osc.stop(); } catch { /* already stopped */ } } void this.ctx.close().catch(() => {}); }
}
