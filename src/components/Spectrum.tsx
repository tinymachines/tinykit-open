// How loud each pitch is, live (for the room listener on tinykit's lab page). `Spectrum` is now: one line across the
// pitches, low on the left and high on the right on a log scale, as an ear hears them. `Spectrogram` is the last few
// seconds: time runs left to right, pitch bottom to top, and loudness is how dark (on a dark theme, how light) a spot
// is. Both draw on a canvas in the theme's colours, read from the tokens on every theme change, and take their
// numbers from `read`, which fills one dB value per bin: `spectrumOf(analyser)` from lib/listen, or any source of the
// same shape (the zoo's specimen draws a made-up sweep, so it needs no microphone).
//
//   const read = spectrumOf(mic.analyser);
//   <Spectrum read={read} bins={mic.analyser.frequencyBinCount} rate={mic.ctx.sampleRate} running />
//   <Spectrogram read={read} bins={mic.analyser.frequencyBinCount} rate={mic.ctx.sampleRate} running />
//
// `running` draws a frame each time the screen does; off, the last frame stays. A reader who asks for less motion gets
// the spectrogram at a tenth of the speed. role="img", named in words; the numbers are the page's to say.
import { useEffect, useRef } from "react";
import { useCopy } from "../lib/copy";
import { hzOf, logAt, pitchMarks } from "../lib/listen";

export type ReadBins = (out: Float32Array<ArrayBuffer>) => void;

interface Common {
  read: ReadBins;
  /** how many bins `read` fills: an analyser's frequencyBinCount */
  bins: number;
  /** the sample rate the bins come from: the top bin is half of it */
  rate: number;
  running?: boolean;
  /** the quietest and loudest dB drawn */
  min?: number; max?: number;
  /** the lowest and highest pitch drawn, Hz */
  lo?: number; hi?: number;
  /** what is drawn, for a screen reader */
  label?: string;
}

/** A colour the canvas understands, from a token: read through the canvas itself, so any CSS colour works. */
function rgb(g: CanvasRenderingContext2D, css: string, or: string): [number, number, number] {
  g.fillStyle = or; g.fillStyle = css || or;
  const s = String(g.fillStyle);
  if (s.startsWith("#")) return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0];
}

interface Look { ink: string; mute: string; line: string; brand: string; sheet: string; fam: string; ramp: Uint8ClampedArray }

/** The theme's colours for the drawing, and a ramp of 256 from the panel's ground to the brand to the ink. */
function lookOf(el: HTMLElement, g: CanvasRenderingContext2D): Look {
  const cs = getComputedStyle(el), v = (n: string, or: string) => cs.getPropertyValue(n).trim() || or;
  const sheet = v("--sheet", "#ffffff"), brand = v("--brand", "#112658"), ink = v("--ink", "#111111");
  const stops = [rgb(g, sheet, "#ffffff"), rgb(g, brand, "#112658"), rgb(g, ink, "#111111")];
  const ramp = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255, k = t < 0.5 ? 0 : 1, f = t < 0.5 ? t * 2 : (t - 0.5) * 2, a = stops[k]!, b = stops[k + 1]!;
    for (let c = 0; c < 3; c++) ramp[i * 3 + c] = a[c]! + (b[c]! - a[c]!) * f;
  }
  return { ink, mute: v("--mute", "#556"), line: v("--line", "#ccd"), brand, sheet, fam: v("--sans", "system-ui"), ramp };
}

/** The canvas, sized to its box at the screen's density, and the theme read again when it changes. */
function useCanvas(draw: (g: CanvasRenderingContext2D, w: number, h: number, look: Look, dpr: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lookRef = useRef<Look | null>(null);
  const drawRef = useRef(draw); drawRef.current = draw;
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const g = c.getContext("2d"); if (!g) return;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      lookRef.current = lookOf(c, g);
      drawRef.current(g, w, h, lookRef.current, dpr);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(c);
    const mo = new MutationObserver(size);   // a theme change sets attributes and styles on the root
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class", "data-theme"] });
    return () => { ro.disconnect(); mo.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { ref, lookRef };
}

function useFrames(running: boolean | undefined, frame: () => void) {
  const f = useRef(frame); f.current = frame;
  useEffect(() => {
    if (!running) return;
    let id = 0;
    const tick = () => { f.current(); id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running]);
}

const count = (c: HTMLCanvasElement | null) => { if (c) c.dataset.frames = String(Number(c.dataset.frames ?? 0) + 1); };

export function Spectrum({ read, bins, rate, running, min = -110, max = -20, lo = 40, hi, label }: Common) {
  const t = useCopy();
  const top = Math.min(hi ?? 20000, rate / 2);
  const buf = useRef(new Float32Array(bins).fill(-Infinity));
  if (buf.current.length !== bins) buf.current = new Float32Array(bins).fill(-Infinity);
  const paint = (g: CanvasRenderingContext2D, w: number, h: number, L: Look, dpr: number, fresh: boolean) => {
    if (fresh) read(buf.current);
    const d = buf.current, axis = 18 * dpr, ph = h - axis;
    g.clearRect(0, 0, w, h);
    g.font = `${12 * dpr}px ${L.fam}`; g.textBaseline = "top"; g.textAlign = "center";
    for (const m of pitchMarks(lo, top)) {
      const x = logAt(m.hz, lo, top) * w;
      g.fillStyle = L.line; g.fillRect(Math.round(x), 0, Math.max(1, dpr), ph);
      if (x > 12 * dpr && x < w - 12 * dpr) { g.fillStyle = L.mute; g.fillText(m.says, x, ph + 3 * dpr); }
    }
    g.textAlign = "right"; g.fillStyle = L.mute; g.fillText("Hz", w - 2 * dpr, ph + 3 * dpr);
    const y = (db: number) => ph - Math.min(1, Math.max(0, (db - min) / (max - min))) * ph;
    g.beginPath(); let started = false;
    for (let i = 1; i < d.length; i++) {
      const hz = hzOf(i, d.length, rate); if (hz < lo || hz > top) continue;
      const x = logAt(hz, lo, top) * w, v = Number.isFinite(d[i]!) ? d[i]! : min;
      if (!started) { g.moveTo(x, ph); g.lineTo(x, y(v)); started = true; } else g.lineTo(x, y(v));
    }
    if (started) {
      g.lineTo(w, ph); g.closePath();
      g.globalAlpha = 0.25; g.fillStyle = L.brand; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = L.brand; g.lineWidth = 2 * dpr; g.lineJoin = "round"; g.stroke();
    }
  };
  const { ref, lookRef } = useCanvas((g, w, h, L, dpr) => paint(g, w, h, L, dpr, false), [bins, rate, min, max, lo, top]);
  useEffect(() => { const c = ref.current, g = c?.getContext("2d"); if (c && g && lookRef.current) { paint(g, c.width, c.height, lookRef.current, Math.min(2, window.devicePixelRatio || 1), true); count(c); } }, [read]);   // eslint-disable-line react-hooks/exhaustive-deps
  useFrames(running, () => {
    const c = ref.current, g = c?.getContext("2d");
    if (c && g && lookRef.current) { paint(g, c.width, c.height, lookRef.current, Math.min(2, window.devicePixelRatio || 1), true); count(c); }
  });
  return <canvas ref={ref} className="spectrum" data-k="spectrum" role="img" aria-label={label ?? t("kit.spectrum.label")} />;
}

export function Spectrogram({ read, bins, rate, running, min = -110, max = -30, lo = 40, hi, label }: Common) {
  const t = useCopy();
  const top = Math.min(hi ?? 20000, rate / 2);
  const buf = useRef(new Float32Array(bins).fill(-Infinity));
  if (buf.current.length !== bins) buf.current = new Float32Array(bins).fill(-Infinity);
  const slow = useRef(0);
  const AXIS = 34;   // css px on the left for the pitch marks
  const frame = (g: CanvasRenderingContext2D, w: number, h: number, L: Look, dpr: number) => {
    const ax = Math.round(AXIS * dpr), cw = w - ax;
    if (cw < 2) return;
    // the picture moves one pixel left, and the newest column is drawn on the right
    g.drawImage(g.canvas, ax + 1, 0, cw - 1, h, ax, 0, cw - 1, h);
    read(buf.current);
    const col = g.createImageData(1, h), d = buf.current;
    for (let yy = 0; yy < h; yy++) {
      const f = 1 - yy / (h - 1), hz = Math.exp(Math.log(lo) + f * (Math.log(top) - Math.log(lo)));
      const i = Math.min(d.length - 1, Math.max(0, Math.round((hz / (rate / 2)) * d.length)));
      const v = Number.isFinite(d[i]!) ? d[i]! : min, k = Math.round(Math.min(1, Math.max(0, (v - min) / (max - min))) * 255);
      col.data[yy * 4] = L.ramp[k * 3]!; col.data[yy * 4 + 1] = L.ramp[k * 3 + 1]!; col.data[yy * 4 + 2] = L.ramp[k * 3 + 2]!; col.data[yy * 4 + 3] = 255;
    }
    g.putImageData(col, w - 1, 0);
  };
  const axis = (g: CanvasRenderingContext2D, w: number, h: number, L: Look, dpr: number, wipe: boolean) => {
    const ax = Math.round(AXIS * dpr);
    if (wipe) { g.fillStyle = `rgb(${L.ramp[0]},${L.ramp[1]},${L.ramp[2]})`; g.fillRect(ax, 0, w - ax, h); }
    g.clearRect(0, 0, ax, h);
    g.font = `${11 * dpr}px ${L.fam}`; g.textAlign = "right"; g.textBaseline = "middle"; g.fillStyle = L.mute;
    for (const m of pitchMarks(lo, top)) {
      if (!/^(1|1k|10k|100)$/.test(m.says) && !/^(5k|500)$/.test(m.says)) continue;
      const yy = (1 - logAt(m.hz, lo, top)) * h;
      if (yy > 7 * dpr && yy < h - 7 * dpr) g.fillText(m.says, ax - 4 * dpr, yy);
    }
    g.save(); g.translate(8 * dpr, h - 4 * dpr); g.textAlign = "left"; g.fillText("Hz", 0, 0); g.restore();
  };
  const { ref, lookRef } = useCanvas((g, w, h, L, dpr) => axis(g, w, h, L, dpr, true), [bins, rate, min, max, lo, top]);
  useFrames(running, () => {
    const c = ref.current, g = c?.getContext("2d"), L = lookRef.current; if (!c || !g || !L) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches && (slow.current = (slow.current + 1) % 10) !== 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    frame(g, c.width, c.height, L, dpr); count(c);
  });
  /** for a page that wants a still picture (the zoo's specimen before it plays): `n` columns at once */
  useEffect(() => {
    const c = ref.current, g = c?.getContext("2d"), L = lookRef.current; if (!c || !g || !L || running) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (let i = 0; i < Math.min(c.width, 600); i++) frame(g, c.width, c.height, L, dpr);
    count(c);
  }, [read]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="spectrogram" data-k="spectrogram" role="img" aria-label={label ?? t("kit.spectrogram.label")} />;
}
