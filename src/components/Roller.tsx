// The roller (kit components). A thumbwheel that holds one row of buttons on each of its faces. A swipe up or down on
// the buttons rolls one face, with a detent and a snap; the next face comes round the drum in perspective, as on a
// numbered decade wheel. A tap still presses the button under the thumb, and a roll never does. Its faces are passed
// in as data, it has no word of its own (the host says them), and every colour is a kit token (styles/base.css, .rl).
// The Menu's roller look (components/MenuRoller, lib/menu) is this with the app's rows; a page may use it on its own
// as well.
//
//   <Roller label="Header controls" remember={key("roller")} say={(name, i, n) => `${name}, ${i} of ${n}`}
//     faces={[{ id: "buttons", name: "Buttons", cells: <>…three buttons…</> }, …]} />
//
// What it keeps:
//   - every face's cells stay what the host passed: real buttons and links, with their own names. Only the face that
//     is up can be pressed or reached by Tab; the others are inert.
//   - the pips at the drum's end (one a face; the face that is up is the filled one) are the wheel itself to a screen
//     reader and the keyboard: a slider with the face's name as its value. Up and Down roll it (also from a button on
//     the drum), Home and End go to the ends. A pointer goes through them: they are not a target.
//   - a nudge (the `nudge` prop: when the wheel is first drawn, and each time the value changes) dips the drum a
//     little and lets it come back to rest, once, so it reads as something that rolls. It presses nothing, the
//     buttons stay live through it, and with reduced motion there is none.
//   - a mouse rolls it with the wheel or by a drag; a finger by a swipe.
//   - with reduced motion asked for, nothing turns: the faces swap.
//   - the face last used is kept under `remember` (localStorage).
//   - its box never changes size: nothing beside it moves when it rolls. It is `cols` cells wide (three unless said),
//     whatever the number of faces.
//
// The motion is CSS 3D transforms, set once a frame. The snap's curve is the cel engine's (widgets/cel-engine.js:
// `ease.back`, past the detent and back; `ease.out` for a roll that is let go before the detent). The engine itself
// draws SVG characters turning flat about pivots in an overlay of its own, so it cannot hold real buttons or turn one
// in depth: only its easing is used here.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import CelEngine from "../widgets/cel-engine.js";
import { FEEL, type RollerFeel } from "../lib/roller";

export interface RollerFace { id: string; name: string; cells: ReactNode }
const ease = (CelEngine as unknown as { ease: Record<"linear" | "in" | "out" | "back", (u: number) => number> }).ease;
const SLOP = 6;                 // px a pointer moves before a press becomes a roll
const DIP = 0.2;                // the nudge: how far the drum dips, in faces
const mod = (a: number, n: number) => ((a % n) + n) % n;
const quiet = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Roller({ faces, label, say, remember, feel = FEEL, nudge, onFace, onRoll, cols = 3 }: {
  faces: RollerFace[];
  /** how many cells wide a face is (a cell that spans two, .rl-wide, counts two) */
  cols?: number;
  /** the wheel's name for a screen reader */
  label: string;
  /** the wheel's value in words: the face's name, its number from 1, how many there are */
  say: (name: string, i: number, n: number) => string;
  /** a storage key: the face last used is kept there */
  remember?: string;
  feel?: RollerFeel;
  /** given, the drum dips and comes back once when the wheel is first drawn and each time this changes (a page's path) */
  nudge?: string | number;
  onFace?: (id: string) => void;
  /** a roll that ended on another face: how it was made */
  onRoll?: (by: "swipe" | "wheel" | "key") => void;
}) {
  const n = faces.length;
  // the face last used, read once: a face is kept by its id, not its place, so one that comes later (a row whose cells
  // arrive after the first paint) or a face put before it moves nothing under the reader
  const [kept] = useState(() => { if (!remember) return null; try { return localStorage.getItem(remember); } catch { return null; } });
  const [up, setUp] = useState(() => { const i = faces.findIndex((f) => f.id === kept); return i < 0 ? 0 : i; });
  const upId = useRef(faces[up]?.id ?? "");
  const rolled = useRef(false);     // the reader has rolled it since the page was loaded: their face, not the kept one
  const [still, setStill] = useState(quiet);
  const root = useRef<HTMLDivElement>(null), grip = useRef<HTMLDivElement>(null);   // grip: the pips, the wheel's handle for the keyboard
  const els = useRef<(HTMLDivElement | null)[]>([]);
  // where the drum is, in faces; it runs on past n, so a roll keeps its direction. With a nudge it is first drawn dipped.
  const pos = useRef(nudge !== undefined && !quiet() ? up - DIP : up);
  const rest = useRef(up);          // the detent it last settled in (or is settling to)
  const raf = useRef(0);
  const block = useRef(0);          // clicks are swallowed until this time: a roll never presses
  const refocus = useRef(-1);       // the cell to give the focus to once the new face is up (a roll by key from a button)
  const drag = useRef<{ id: number; x: number; y: number; rolling: boolean; ly: number; lt: number; v: number } | null>(null);
  const fl = useRef(feel); fl.current = feel;
  const timer = useRef(0), first = useRef(true);   // the nudge's wait, and whether the wheel has been drawn before

  // one frame: each face to its place on the drum, the knurl to the drum's turn. It reads the faces as they are now,
  // never as they were when a settle began: the load's settle runs for most of a second, and on v0.3.306 a face that
  // came during it (the Macros face, once the registry was read) was placed by the count of faces at the first render,
  // which put it at the front, drawn over the face that is up while the taps went through it to that face
  const count = useRef(n); count.current = n;
  const paint = useCallback(() => {
    const el = root.current; if (!el) return;
    const k = count.current;
    el.style.setProperty("--rl-roll", `${(-pos.current * fl.current.pitch).toFixed(2)}px`);
    els.current.forEach((f, i) => {
      if (!f) return;
      if (i >= k) { f.style.visibility = "hidden"; return; }   // a face on its way out: never drawn
      const d = mod(i - pos.current + k / 2, k) - k / 2;      // faces from the front, wrapped: the drum is a round thing
      f.style.setProperty("--d", d.toFixed(4));
      f.style.visibility = Math.abs(d) > 1.2 ? "hidden" : "visible";
      f.style.opacity = String(1 - Math.min(1, Math.abs(d)) * 0.45);
    });
  }, []);
  useLayoutEffect(paint, [paint, n, feel.step, feel.pitch, still]);

  // the faces changed (one came, one went, the order moved): the face up stays the one it was, by its id, or becomes the
  // kept one where that has only now come and the reader has not rolled. Done before the frame is drawn, and the drum
  // keeps any settle in flight, so nothing is seen to move.
  const ids = faces.map((f) => f.id).join("\n");
  useLayoutEffect(() => {
    const want = !rolled.current && kept && faces.some((f) => f.id === kept) ? kept : upId.current;
    let i = faces.findIndex((f) => f.id === want);
    if (i < 0) i = Math.min(up, n - 1);
    upId.current = faces[i]?.id ?? "";
    if (i === up && mod(rest.current, n) === i) return;
    const off = pos.current - rest.current;
    rest.current = i; pos.current = i + off;
    if (i !== up) setUp(i);
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)"), on = () => setStill(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  // to a detent: the face there is up at once (it is the one that can be pressed), the drum follows
  const settle = useCallback((to: number, by?: "swipe" | "wheel" | "key") => {
    cancelAnimationFrame(raf.current); clearTimeout(timer.current);
    const moved = to !== rest.current, from = pos.current, f = fl.current;
    rest.current = to;
    const face = mod(to, n);
    if (moved) {
      setUp(face); upId.current = faces[face]!.id;
      if (by) rolled.current = true;
      if (remember) try { localStorage.setItem(remember, faces[face]!.id); } catch { /* a private window: not kept */ }
      onFace?.(faces[face]!.id);
      if (by) onRoll?.(by);
    }
    const end = () => { pos.current = to; paint(); root.current?.removeAttribute("data-rolling"); if (moved) try { navigator.vibrate?.(8); } catch { /* no tick */ } };
    if (quiet() || from === to) { end(); return; }
    root.current?.setAttribute("data-rolling", "");
    const curve = moved && f.past ? ease.back : ease.out, ms = moved ? f.snap : Math.min(f.snap, 180), t0 = performance.now();
    const tick = (now: number) => {
      const u = Math.min(1, (now - t0) / ms);
      if (u >= 1) { end(); return; }
      pos.current = from + (to - from) * curve(u); paint();
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [faces, n, onFace, onRoll, paint, remember]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const roll = useCallback((by: number, how: "wheel" | "key") => settle(rest.current + by, how), [settle]);

  // the nudge: down a pinch, then back to rest. Only the drum moves: the face that is up stays up and its buttons live.
  useEffect(() => {
    if (nudge === undefined) return;
    const born = first.current;
    first.current = false;
    const el = root.current;
    if (quiet() || drag.current?.rolling || el?.hasAttribute("data-rolling")) { if (born) { pos.current = rest.current; paint(); } return; }
    cancelAnimationFrame(raf.current); clearTimeout(timer.current);
    el?.setAttribute("data-nudges", String(Number(el.getAttribute("data-nudges") ?? 0) + 1));
    const run = (to: number, ms: number, curve: (u: number) => number, then?: () => void) => {
      const from = pos.current, t0 = performance.now();
      const tick = (now: number) => {
        const u = Math.min(1, (now - t0) / ms);
        pos.current = from + (to - from) * curve(u); paint();
        if (u < 1) raf.current = requestAnimationFrame(tick); else then?.();
      };
      raf.current = requestAnimationFrame(tick);
    };
    const back = () => run(rest.current, 520, ease.back);
    // first drawn, it is already dipped and waits a moment to be seen; later (a new page), it dips first
    if (born) timer.current = window.setTimeout(back, 380); else run(rest.current - DIP, 150, ease.out, back);
    return () => clearTimeout(timer.current);
    // the nudge follows `nudge` alone: a face that comes or goes (the Macros row, once the registry is read) is no new page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nudge]);

  // a roll never presses: the click that ends one is stopped here, before it reaches a button (the capture phase, on
  // the element itself, so a kit component's own handler never hears it either)
  useEffect(() => {
    const el = root.current; if (!el) return;
    const stop = (e: MouseEvent) => { if (performance.now() < block.current) { e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener("click", stop, true);
    return () => el.removeEventListener("click", stop, true);
  }, []);

  // the mouse wheel: one face for one turn of it, however long the turn's tail (a trackpad's glide) runs on
  useEffect(() => {
    const el = root.current; if (!el) return;
    let sum = 0, last = 0, locked = 0;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      if (now < locked) return;
      if (now - last > 220) sum = 0;
      last = now; sum += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      if (Math.abs(sum) >= 24) { roll(Math.sign(sum), "wheel"); sum = 0; locked = now + 420; }
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [roll]);

  // the thumb. Nothing is taken until it has moved: a press that stays put is the button's own.
  const zoomOf = () => (root.current as unknown as { currentCSSZoom?: number } | null)?.currentCSSZoom || 1;
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    block.current = 0;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, rolling: false, ly: e.clientY, lt: e.timeStamp, v: 0 };
  };
  const move = (e: React.PointerEvent) => {
    const g = drag.current; if (!g || e.pointerId !== g.id) return;
    const z = zoomOf(), dy = (e.clientY - g.y) / z, dx = (e.clientX - g.x) / z;
    if (!g.rolling) {
      if (Math.abs(dy) < SLOP || Math.abs(dy) < Math.abs(dx)) return;
      g.rolling = true; block.current = Infinity;
      cancelAnimationFrame(raf.current); clearTimeout(timer.current);
      try { root.current?.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
      if (!quiet()) root.current?.setAttribute("data-rolling", "");
    }
    const dt = e.timeStamp - g.lt;
    if (dt > 0) { g.v = 0.6 * g.v + 0.4 * ((g.ly - e.clientY) / z / dt); g.ly = e.clientY; g.lt = e.timeStamp; }
    if (quiet()) return;                                            // reduced motion: nothing follows the thumb
    // the drum under the thumb, one face at most, held near each detent and quick between two
    const x = Math.max(-1.12, Math.min(1.12, -dy / fl.current.pitch));
    pos.current = rest.current + x - (fl.current.detent / (2 * Math.PI)) * Math.sin(2 * Math.PI * x);
    paint();
  };
  const upEnd = (e: React.PointerEvent, cancelled = false) => {
    const g = drag.current; if (!g || e.pointerId !== g.id) return;
    drag.current = null;
    if (!g.rolling) return;
    block.current = performance.now() + 400;
    const x = -(e.clientY - g.y) / zoomOf() / fl.current.pitch;
    const flick = Math.abs(g.v) > 0.35 && Math.sign(g.v) === Math.sign(x) && Math.abs(x) > 0.12;   // px a ms, the thumb's own way
    const by = cancelled ? 0 : Math.abs(x) > 0.4 || flick ? Math.sign(x) : 0;
    settle(rest.current + by, "swipe");
  };

  const key = (e: React.KeyboardEvent) => {
    let by = 0;
    switch (e.key) {
      case "ArrowDown": case "PageDown": by = 1; break;
      case "ArrowUp": case "PageUp": by = -1; break;
      case "Home": by = -up; break;
      case "End": by = n - 1 - up; break;
      case "Enter": case " ": if (e.target !== grip.current) return; by = 1; break;     // on a button it is the button's own press
      default: return;
    }
    e.preventDefault();
    if (!by) return;
    // from a button on the drum: the focus goes with the thumb, to the same place on the new face
    const cell = (e.target as HTMLElement).closest<HTMLElement>(".rl-face > *");
    refocus.current = cell && cell.parentElement ? [...cell.parentElement.children].indexOf(cell) : -1;
    roll(by, "key");
  };
  useEffect(() => {
    const i = refocus.current; refocus.current = -1;
    if (i < 0) return;
    const cells = [...(els.current[up]?.children ?? [])] as HTMLElement[];
    const to = [cells[i], ...cells].find((c) => c && c.matches("button:not(:disabled), a[href]"));
    (to ?? grip.current)?.focus({ preventScroll: true });
  }, [up]);

  return (
    <div ref={root} className="rl" role="group" aria-label={label} data-k="roller" data-face={faces[up]?.id} data-still={still ? "" : undefined}
      style={{ "--rl-n": cols, "--rl-step": `${feel.step}deg` } as CSSProperties}
      onPointerDown={down} onPointerMove={move} onPointerUp={(e) => upEnd(e)} onPointerCancel={(e) => upEnd(e, true)} onKeyDown={key}>
      <div className="rl-window">
        {faces.map((f, i) => (
          <div key={f.id} ref={(el) => { els.current[i] = el; }} className="rl-face" role="group" aria-label={f.name} data-face={f.id}
            data-up={i === up ? "" : undefined} inert={i !== up} aria-hidden={i !== up ? true : undefined}>{f.cells}</div>
        ))}
      </div>
      <div ref={grip} className="rl-pips" role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label}
        aria-valuemin={1} aria-valuemax={n} aria-valuenow={up + 1} aria-valuetext={say(faces[up]?.name ?? "", up + 1, n)}>
        {faces.map((f, i) => <i key={f.id} aria-hidden="true" data-on={i === up ? "" : undefined} />)}
      </div>
    </div>
  );
}
