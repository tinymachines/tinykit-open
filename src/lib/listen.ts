// Listen through a microphone (for the room listener on tinykit's lab page): open one with every setting a page may
// choose, and read it. The browser's own echo cancelling, noise suppression and automatic gain are off unless asked
// for, as an app bench and the sound sensor (widgets/tc-sensors.js) keep them: a page that measures the room wants
// the room, not the browser's cleaning of it. Nothing here records unless asked, and nothing is sent.
//
//   const mic = await openMic({ ...MIC_PLAIN, deviceId });     after a press: a browser asks first
//   mic.gain.gain.value = 2;                                   input gain, before everything that reads it
//   mic.analyser.getFloatTimeDomainData(buf); levelDb(buf)     the level now, in dB below full scale
//   floor.push(db); light.step(db, floor.floor, dt)            the room's quiet, and whether someone is talking over it
//   const rec = record(mic); ... download(await rec.stop(), clipName(rec.type))
//   mic.close()
//
// The drawing is components/Spectrum (Spectrum and Spectrogram), fed by `spectrumOf(mic.analyser)`; its scales are here.

/** What a page may ask of a microphone. Unset sample rate or channel count: what the device gives. */
export interface MicChoice {
  deviceId?: string;
  sampleRate?: number;
  channelCount?: number;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

/** The room as it is: the browser's three cleaners off. */
export const MIC_PLAIN: MicChoice = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

/** The sample rates a page may offer; a browser resamples to the one asked for. */
export const SAMPLE_RATES = [8000, 16000, 22050, 24000, 44100, 48000] as const;

/** The constraints getUserMedia is given for a choice. A device or a count asked for is `exact` only for the device:
 *  a count or a rate the device cannot give is a wish, and the browser says what it gave (`Mic.settings`). */
export function micConstraints(c: MicChoice): MediaTrackConstraints {
  const m: MediaTrackConstraints = { echoCancellation: c.echoCancellation, noiseSuppression: c.noiseSuppression, autoGainControl: c.autoGainControl };
  if (c.deviceId) m.deviceId = { exact: c.deviceId };
  if (c.sampleRate) m.sampleRate = { ideal: c.sampleRate };
  if (c.channelCount) m.channelCount = { ideal: c.channelCount };
  return m;
}

/** The microphones this device shows a page. Their names are blank until the reader has let the page listen once. */
export async function listMics(): Promise<{ id: string; label: string }[]> {
  const all = (await navigator.mediaDevices?.enumerateDevices?.()) ?? [];
  return all.filter((d) => d.kind === "audioinput").map((d, i) => ({ id: d.deviceId, label: d.label || `${i + 1}` }));
}

export interface Mic {
  stream: MediaStream;
  ctx: AudioContext;
  /** the input gain: everything below reads after it, the recording too */
  gain: GainNode;
  /** all channels mixed, for the level, the spectrum and the spectrogram */
  analyser: AnalyserNode;
  /** one per channel the microphone gives, for a level each: more than one is where direction starts */
  channels: AnalyserNode[];
  /** what the browser gave: device, sample rate, channel count, the three cleaners */
  settings: MediaTrackSettings;
  /** what the device could give, where the browser says (Firefox does not) */
  can: MediaTrackCapabilities | null;
  close(): void;
}

/** Open a microphone. Call it from a press: a browser asks the reader first, and refuses a page that did not wait for one. */
export async function openMic(c: MicChoice, { fftSize = 2048 } = {}): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia || !("AudioContext" in window)) throw new Error("no microphone on this browser");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(c) });
  const track = stream.getAudioTracks()[0]!;
  const settings = track.getSettings();
  let ctx: AudioContext;
  try { ctx = new AudioContext(c.sampleRate ? { sampleRate: c.sampleRate } : {}); }
  catch { ctx = new AudioContext(); }   // a rate the browser will not run: its own
  await ctx.resume().catch(() => {});
  const source = ctx.createMediaStreamSource(stream);
  const gain = ctx.createGain();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = fftSize; analyser.smoothingTimeConstant = 0.6; analyser.minDecibels = -110; analyser.maxDecibels = -10;
  source.connect(gain).connect(analyser);
  const n = Math.max(1, settings.channelCount ?? source.channelCount ?? 1);
  const channels: AnalyserNode[] = [];
  if (n > 1) {
    const split = ctx.createChannelSplitter(n);
    gain.connect(split);
    for (let i = 0; i < n; i++) { const a = ctx.createAnalyser(); a.fftSize = fftSize; split.connect(a, i); channels.push(a); }
  } else channels.push(analyser);
  // held here: Chrome collects a source node nothing references, and the meter falls silent (tc-sensors)
  const keep = { source };
  const can = typeof track.getCapabilities === "function" ? track.getCapabilities() : null;
  return {
    stream, ctx, gain, analyser, channels, settings, can,
    close() { void keep; stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); },
  };
}

/** How loud a stretch of samples is: its RMS in dB below full scale, never under `least`. A full-scale sine is -3 dB. */
export function levelDb(buf: ArrayLike<number>, least = -100): number {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i]! * buf[i]!;
  const rms = Math.sqrt(s / Math.max(1, buf.length));
  return rms > 0 ? Math.max(least, 20 * Math.log10(rms)) : least;
}

/** The room's quiet: a low percentile of the last readings (10 % of the last 30 s at ten a second by default), so a
 *  voice or a door does not lift it and the hum of the room does. `ready` once a few seconds are in. */
export class NoiseFloor {
  readonly size: number; readonly at: number; readonly least: number;
  private hist: number[] = [];
  floor: number | null = null;
  constructor({ size = 300, at = 0.1, least = 30 }: { size?: number; at?: number; least?: number } = {}) {
    this.size = size; this.at = at; this.least = least;
  }
  push(db: number): number | null {
    this.hist.push(db);
    if (this.hist.length > this.size) this.hist.shift();
    const sorted = [...this.hist].sort((a, b) => a - b);
    this.floor = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * this.at))] ?? null;
    return this.floor;
  }
  get ready(): boolean { return this.hist.length >= this.least; }
  reset(): void { this.hist = []; this.floor = null; }
}

/** Whether someone may be talking: on when the level stands `above` dB over the floor, and held on `hang` seconds
 *  after it falls back, so the gaps between words do not flicker it. A plain energy gate, the first stage before a
 *  model's voice detector; it lights for a cough or a cup too. */
export class VoiceLight {
  above: number; hang: number;
  private left = 0;
  on = false;
  constructor({ above = 10, hang = 0.4 }: { above?: number; hang?: number } = {}) { this.above = above; this.hang = hang; }
  step(db: number, floor: number | null, dt: number): boolean {
    if (floor != null && db - floor >= this.above) { this.left = this.hang; this.on = true; }
    else { this.left = Math.max(0, this.left - dt); this.on = this.left > 0; }
    return this.on;
  }
}

/** Read an analyser's spectrum into `out` (dB per bin), the shape components/Spectrum draws. */
export function spectrumOf(a: Pick<AnalyserNode, "getFloatFrequencyData">): (out: Float32Array<ArrayBuffer>) => void {
  return (out) => a.getFloatFrequencyData(out);
}

export interface Recording { type: string; stop(): Promise<Blob> }

/** Record what the microphone hears after the input gain, as the browser records sound (WebM with Opus on Chrome and
 *  Firefox, MP4 on Safari). Kept on this device until the page hands it over (lib/download). */
export function record(mic: Pick<Mic, "ctx" | "gain">): Recording {
  const dest = mic.ctx.createMediaStreamDestination();
  mic.gain.connect(dest);
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";
  const rec = new MediaRecorder(dest.stream, type ? { mimeType: type } : {});
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  rec.start(250);
  return {
    type: rec.mimeType || type || "audio/webm",
    stop: () => new Promise<Blob>((done) => {
      rec.onstop = () => { mic.gain.disconnect(dest); done(new Blob(parts, { type: rec.mimeType || type || "audio/webm" })); };
      rec.stop();
    }),
  };
}

/** A clip's file name: what it is, when, and the right ending for how it was recorded. */
export function clipName(type: string, at = new Date(), what = "room"): string {
  const end = /mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${what}-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}.${end}`;
}

// The spectrum's scales (components/Spectrum draws with them).

/** Where a pitch falls across a log scale from `lo` to `hi`: 0 to 1. */
export function logAt(hz: number, lo: number, hi: number): number {
  return (Math.log(Math.max(hz, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
}

/** The pitch of a bin: bin i of n covers i / n of half the sample rate. */
export const hzOf = (i: number, n: number, rate: number): number => (i / n) * (rate / 2);

/** The marks along the pitch axis between lo and hi, with their words: 50, 100, 200, 500, 1k, 2k, 5k, 10k, 20k. */
export function pitchMarks(lo: number, hi: number): { hz: number; says: string }[] {
  const out: { hz: number; says: string }[] = [];
  for (const d of [10, 100, 1000, 10000]) for (const m of [1, 2, 5]) {
    const hz = d * m;
    if (hz >= lo && hz <= hi) out.push({ hz, says: hz >= 1000 ? `${hz / 1000}k` : String(hz) });
  }
  return out;
}
