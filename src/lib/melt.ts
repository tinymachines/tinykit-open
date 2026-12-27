// MeltKit's melt: an SVG displacement filter on a part of the page, so the live page, its words included, flows like
// warm wax. No canvas, no WASM: feTurbulence makes the noise, an feComponentTransfer on its green channel pulls it
// down (the drip: a negative intercept biases the displacement so the content sags instead of wobbling evenly), and
// feDisplacementMap moves the element's pixels by it.
//   const m = new Melt(el, { scale: 16 });   m.start();   m.set({ drip: 0.3 });   m.level(0.8);   m.stop();
//   const { live, fps } = useMelt(ref, { on, ...settings });               the same, for a component
//   m.level(bassLevel(analyser, buf));                                      what is playing drives it (an AnalyserNode)
// What to know:
// - It moves pixels, not boxes: a button is pressed where it really is, not where it is drawn. So calmOnTouch (on
//   unless turned off) eases the melt down while a finger or the pointer is on the element, and back after.
// - Off where the reader asks for less motion (reducedMotion()); a page offers it as a choice there, never on its own.
// - One filter per Melt, in one hidden <svg> at the end of the body. Each frame writes only the displacement's scale,
//   and the noise's frequency when it flows (flow 0 writes nothing to the noise: it is not made again each frame).
// - Filter the part that should melt (a player, a card), not the body: the larger the region, the more each frame costs,
//   and a phone (Safari on iOS most of all) may drop frames. `fps` says what the page is getting.

import { useEffect, useRef, useState, type RefObject } from "react";

export interface MeltSettings {
  /** how far pixels move at the most, px */
  scale: number;
  /** the noise's grain across and down: smaller is broader blobs */
  freqX: number;
  freqY: number;
  /** layers of noise, 1 to 4: more is finer detail on the edges */
  octaves: number;
  /** how fast the blobs drift; 0 holds them still */
  flow: number;
  /** how much the strength swells and settles, 0 to 1 */
  breathe: number;
  /** the pull downward, 0 to 0.5 */
  drip: number;
  /** ease the melt down while the element is touched or pressed, so what is pressed is where it is drawn */
  calmOnTouch: boolean;
}

/** The prototype's values. */
export const MELT_DEFAULTS: MeltSettings = { scale: 16, freqX: 0.012, freqY: 0.02, octaves: 2, flow: 1, breathe: 0.3, drip: 0.15, calmOnTouch: true };

/** Each setting's range and step, for a control that tunes it. */
export const MELT_RANGES: Record<Exclude<keyof MeltSettings, "calmOnTouch">, [number, number, number]> = {
  scale: [0, 80, 1], freqX: [0.002, 0.05, 0.001], freqY: [0.002, 0.05, 0.001], octaves: [1, 4, 1], flow: [0, 3, 0.1], breathe: [0, 1, 0.05], drip: [0, 0.5, 0.01],
};

/** Whether the reader has asked for less motion: then nothing melts or spins unless they turn it on. */
export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The strength at a moment, px: the scale, eased by touch (`calm`, 0 to 1), swelling with `breathe` over time `t`
 *  (seconds of flow), and lifted by `level` (0 to 1, what is playing) by up to six tenths of the scale. */
export function meltScale(s: Pick<MeltSettings, "scale" | "breathe">, t: number, calm = 1, level = 0): number {
  return Math.max(0, s.scale * calm * (1 + s.breathe * Math.sin(t * 1.5)) + Math.min(1, Math.max(0, level)) * s.scale * 0.6);
}

/** The noise's frequency at time `t`, drifting a little around the setting so the blobs move. */
export function meltFrequency(s: Pick<MeltSettings, "freqX" | "freqY">, t: number): string {
  return `${(s.freqX * (1 + 0.15 * Math.sin(t * 0.7))).toFixed(5)} ${(s.freqY * (1 + 0.15 * Math.cos(t * 0.5))).toFixed(5)}`;
}

/** How loud the low end is in an AnalyserNode's spectrum now, 0 to 1: the bins below `hz` (a kick and a bass line),
 *  averaged. `buf` is the analyser's frequencyBinCount long, kept by the caller so a frame makes no garbage. */
export function bassLevel(a: Pick<AnalyserNode, "getByteFrequencyData" | "frequencyBinCount" | "context">, buf: Uint8Array<ArrayBuffer>, hz = 150): number {
  a.getByteFrequencyData(buf);
  const n = Math.max(1, Math.min(buf.length, Math.round((hz / (a.context.sampleRate / 2)) * a.frequencyBinCount)));
  let sum = 0;
  for (let i = 0; i < n; i++) sum += buf[i];
  return sum / n / 255;
}

const SVG = "http://www.w3.org/2000/svg";
let host: SVGSVGElement | null = null;
let made = 0;

function svgHost(): SVGSVGElement {
  if (host?.isConnected) return host;
  host = document.createElementNS(SVG, "svg");
  host.setAttribute("aria-hidden", "true");
  host.setAttribute("width", "0"); host.setAttribute("height", "0");
  host.style.position = "absolute"; host.style.width = "0"; host.style.height = "0"; host.style.overflow = "hidden";
  host.dataset.k = "melt-filters";
  document.body.append(host);
  return host;
}

const node = (name: string, attrs: Record<string, string>) => {
  const n = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

/** One element melting: its filter, its settings and its frame loop. */
export class Melt {
  readonly id: string;
  private s: MeltSettings;
  private filter: SVGFilterElement;
  private noise: SVGElement;
  private dripFn: SVGElement;
  private disp: SVGElement;
  private raf = 0;
  private t = 0;
  private last = 0;
  private calm = 1;
  private calmTo = 1;
  private lvl = 0;
  /** the strength drawn in the last frame, px (0 when stopped) */
  live = 0;
  /** frames a second, averaged */
  fps = 0;
  private press = () => { if (this.s.calmOnTouch) this.calmTo = 0.12; };
  private lift = () => { this.calmTo = 1; };

  private el: HTMLElement;

  constructor(el: HTMLElement, settings: Partial<MeltSettings> = {}) {
    this.el = el;
    this.s = { ...MELT_DEFAULTS, ...settings };
    this.id = `kit-melt-${++made}`;
    this.filter = node("filter", { id: this.id, x: "-10%", y: "-10%", width: "120%", height: "120%", "color-interpolation-filters": "sRGB" }) as SVGFilterElement;
    this.noise = node("feTurbulence", { type: "fractalNoise", seed: "7", result: "noise" });
    const transfer = node("feComponentTransfer", { in: "noise", result: "drip" });
    this.dripFn = node("feFuncG", { type: "linear", slope: "1" });
    transfer.append(this.dripFn);
    this.disp = node("feDisplacementMap", { in: "SourceGraphic", in2: "drip", xChannelSelector: "R", yChannelSelector: "G", scale: "0" });
    this.filter.append(this.noise, transfer, this.disp);
    svgHost().append(this.filter);
    this.write();
    el.addEventListener("pointerdown", this.press);
    for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, this.lift);
  }

  get settings(): MeltSettings { return { ...this.s }; }
  get running(): boolean { return this.raf !== 0; }

  /** Change any of the settings; the next frame draws them. */
  set(settings: Partial<MeltSettings>): void { this.s = { ...this.s, ...settings }; this.write(); }

  /** What is playing, 0 to 1 (bassLevel, or any envelope): it lifts the strength until the next call. */
  level(v: number): void { this.lvl = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0; }

  start(): void {
    if (this.raf) return;
    this.el.style.filter = `url(#${this.id})`;
    this.last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (dt > 0) this.fps = this.fps ? this.fps + (1 / dt - this.fps) * 0.05 : 1 / dt;
      this.calm += (this.calmTo - this.calm) * Math.min(1, dt * 8);
      this.t += dt * this.s.flow;
      if (this.s.flow > 0) this.noise.setAttribute("baseFrequency", meltFrequency(this.s, this.t));
      this.live = meltScale(this.s, this.t, this.calm, this.lvl);
      this.disp.setAttribute("scale", this.live.toFixed(2));
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.live = 0;
    this.el.style.filter = "";
  }

  /** Stop, and take the filter and the listeners away. */
  destroy(): void {
    this.stop();
    this.filter.remove();
    this.el.removeEventListener("pointerdown", this.press);
    for (const ev of ["pointerup", "pointercancel"]) removeEventListener(ev, this.lift);
  }

  private write() {
    this.noise.setAttribute("numOctaves", String(Math.round(Math.min(4, Math.max(1, this.s.octaves)))));
    this.noise.setAttribute("baseFrequency", `${this.s.freqX} ${this.s.freqY}`);
    this.dripFn.setAttribute("intercept", String(-this.s.drip));
  }
}

/** Melt an element for as long as a component is mounted and `on` is true. `level` (0 to 1) lifts it, for what is
 *  playing. Returns the strength and the frame rate, read four times a second. */
export function useMelt(ref: RefObject<HTMLElement | null>, o: Partial<MeltSettings> & { on: boolean; level?: number }): { live: number; fps: number; melt: Melt | null } {
  const m = useRef<Melt | null>(null);
  const [seen, setSeen] = useState({ live: 0, fps: 0 });
  const { on, level, ...settings } = o;
  const key = JSON.stringify(settings);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    m.current = new Melt(el, settings);
    return () => { m.current?.destroy(); m.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { m.current?.set(settings); }, [key]);
  useEffect(() => { if (on) m.current?.start(); else m.current?.stop(); }, [on]);
  useEffect(() => { m.current?.level(level ?? 0); }, [level]);
  useEffect(() => {
    const id = setInterval(() => { const x = m.current; if (x) setSeen({ live: x.live, fps: x.running ? x.fps : 0 }); }, 250);
    return () => clearInterval(id);
  }, []);
  return { ...seen, melt: m.current };
}
