// A place made of screens: cells laid out `cols` by `rows` under a fixed view, one on screen at a time, and one thumb
// to travel between them (world's map, from tinykit's extensions/world). The drag follows the thumb on one axis, or
// on both when it sets off corner-wise (within about twenty degrees of the diagonal), resists toward an empty cell,
// and on release travels past a fifth of the screen or on a flick, else snaps back: a diagonal is one trip across the
// corner, and a hard flick carries up to three cells along its line, stopping short of empty. The slide lasts longer
// for a longer trip and honours reduced motion. The arrow keys travel (when the view has focus, or anywhere with
// keys="page"); four edge buttons travel and hide where there is nothing that way; a press toward nothing nudges and
// says so (lib/toast). The cell on screen is aria-current="location"; the rest are inert.
// `hash` keeps the cell in the address (#id; the first cell is the address with no hash) and follows a link to one.
// The app gives the cells (`cells`, drawn by `render`), anything drawn behind them in the moving layer (`behind`: a
// map, a canvas sized by `onSize`), anything fixed over the view (`over`: a minimap, a line from a character), and the
// view's own size (the kit's .tc-grid is a box; world makes it the whole screen). `at` is controlled: travel calls
// `onTravel(id)` and the slide follows when `at` changes.
//
//   <Grid cells={cells} cols={3} rows={3} at={at} onTravel={setAt} render={(c) => <Card c={c} />} hash label="The map" />
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { say } from "../lib/toast";

export interface Cell { id: string; c: number; r: number }

const SNAP_MS = 540, MORE_MS = 160, CARRY = 3;
/** how long a trip between two cells slides: a neighbour in 540 ms, every cell beyond it 160 ms more */
const tripMs = (a: Cell, b: Cell) => SNAP_MS + MORE_MS * (Math.max(Math.abs(b.c - a.c), Math.abs(b.r - a.r)) - 1);
/** how many cells a flick at v (screen pixels a millisecond) carries: one at the flick threshold, up to three */
const carryOf = (v: number) => Math.min(CARRY, Math.max(1, Math.floor(Math.abs(v) / 0.9)));

export function Grid<C extends Cell>({ cells, cols, rows, at, onTravel, render, behind, over, onSize, hash = false, keys = "focus", diagonal = true,
  nothing = "Nothing that way", label, className }: {
  cells: C[]; cols: number; rows: number;
  /** the id of the cell on screen */
  at: string;
  onTravel: (id: string) => void;
  render: (cell: C, current: boolean) => ReactNode;
  behind?: ReactNode;
  over?: ReactNode;
  /** the view's size whenever it changes, for what the app draws behind the cells */
  onSize?: (w: number, h: number) => void;
  hash?: boolean;
  keys?: "focus" | "page" | "none";
  diagonal?: boolean;
  /** what a press toward an empty cell says */
  nothing?: string;
  label: string;
  className?: string;
}) {
  const reduced = useMemo(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const view = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null);
  const byPos = useMemo(() => new Map(cells.map((x) => [`${x.c},${x.r}`, x])), [cells]);
  const byId = useMemo(() => new Map(cells.map((x) => [x.id, x])), [cells]);
  const cellAt = (c: number, r: number) => byPos.get(`${c},${r}`);
  const cur = byId.get(at) ?? cells[0];
  const curRef = useRef(cur), prevRef = useRef(cur), busy = useRef(false), size = useRef({ w: 0, h: 0 });
  const [, setTick] = useState(0);
  curRef.current = cur;

  const place = (dx: number, dy: number, snap: boolean, ms = SNAP_MS) => {
    const w = world.current; if (!w) return;
    const { w: W, h: H } = size.current, c = curRef.current;
    w.classList.toggle("snap", snap && !reduced);
    w.style.transitionDuration = snap && ms !== SNAP_MS ? `${ms}ms` : "";
    w.style.transform = `translate3d(${-c.c * W + dx}px, ${-c.r * H + dy}px, 0)`;
  };
  const travel = (to: C | undefined) => { if (!busy.current && to && to.id !== curRef.current.id) onTravel(to.id); };
  const nudge = (dc: number, dr: number) => { say(nothing); if (!reduced) { place(-dc * 28, -dr * 28, true); setTimeout(() => place(0, 0, true), 140); } };
  const step = (dc: number, dr: number) => { const t = cellAt(curRef.current.c + dc, curRef.current.r + dr); if (t) travel(t); else nudge(dc, dr); };
  const reach = (dc: number, dr: number, n: number) => {
    const c = curRef.current; let found: C | undefined;
    for (let k = 1; k <= n; k++) { const t = cellAt(c.c + dc * k, c.r + dr * k); if (!t) break; found = t; }
    return found;
  };
  const stepRef = useRef(step); stepRef.current = step;

  // the slide follows `at`: a trip as long as it is far, the hold with it; the address too, with `hash`
  useEffect(() => {
    const from = prevRef.current; prevRef.current = cur;
    if (from.id === cur.id) { place(0, 0, false); return; }
    const ms = tripMs(from, cur);
    busy.current = true; setTimeout(() => { busy.current = false; }, reduced ? 0 : ms);
    place(0, 0, true, ms);
    if (hash) history.replaceState(history.state, "", cur.id === cells[0].id ? location.pathname + location.search : `#${cur.id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.id]);

  // a link to a cell: the address's #id on load and on a change
  useEffect(() => {
    if (!hash) return;
    const read = () => { const id = decodeURIComponent(location.hash.slice(1)); const t = id ? byId.get(id) : cells[0]; if (t && t.id !== curRef.current.id) onTravel(t.id); };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, byId]);

  // the size of a screen; the world's size follows
  useEffect(() => {
    const fit = () => {
      const v = view.current, w = world.current; if (!v || !w) return;
      size.current = { w: v.clientWidth, h: v.clientHeight };
      w.style.width = `${cols * v.clientWidth}px`; w.style.height = `${rows * v.clientHeight}px`;
      place(0, 0, false); onSize?.(v.clientWidth, v.clientHeight); setTick((t) => t + 1);
    };
    fit();
    const ro = new ResizeObserver(fit); if (view.current) ro.observe(view.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cols, rows]);

  // the keys
  useEffect(() => {
    if (keys === "none") return;
    const target: HTMLElement | Window | null = keys === "page" ? window : view.current;
    const m: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const k = (e: Event) => {
      const ev = e as KeyboardEvent, t = ev.target as HTMLElement;
      if (t.matches?.("input, textarea, select, [contenteditable]") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const d = m[ev.key]; if (d) { ev.preventDefault(); stepRef.current(...d); }
    };
    target?.addEventListener("keydown", k);
    return () => target?.removeEventListener("keydown", k);
  }, [keys]);

  // the thumb
  useEffect(() => {
    const v = view.current; if (!v) return;
    let drag: { id: number; x0: number; y0: number; dx: number; dy: number; axis: "x" | "y" | "xy" | null; samples: { t: number; x: number; y: number }[] } | null = null;
    const down = (e: PointerEvent) => {
      if (busy.current || (e.target as HTMLElement).closest("a, button, input, select, textarea, label, [data-no-travel]")) return;
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, axis: null, samples: [] };
      v.setPointerCapture(e.pointerId); world.current?.classList.remove("snap");
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      let dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      const c = curRef.current;
      if (!drag.axis && Math.hypot(dx, dy) > 10) {
        const ratio = Math.abs(dx) / Math.max(1, Math.abs(dy));
        drag.axis = diagonal && ratio > 0.5 && ratio < 2 ? "xy" : Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      }
      if (drag.axis === "x") dy = 0; else if (drag.axis === "y") dx = 0; else if (!drag.axis) return;
      if (drag.axis === "xy") { if (!cellAt(c.c + Math.sign(-dx), c.r + Math.sign(-dy))) { dx *= 0.25; dy *= 0.25; } }
      else {
        if (dx && !cellAt(c.c + Math.sign(-dx), c.r)) dx *= 0.25;
        if (dy && !cellAt(c.c, c.r + Math.sign(-dy))) dy *= 0.25;
      }
      drag.dx = dx; drag.dy = dy;
      drag.samples.push({ t: performance.now(), x: e.clientX, y: e.clientY }); if (drag.samples.length > 6) drag.samples.shift();
      place(dx, dy, false);
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      const s0 = d.samples[0], s1 = d.samples[d.samples.length - 1], dt = s0 && s1 ? s1.t - s0.t : 0;
      const rested = !s1 || performance.now() - s1.t > 120;   // a lift after a rest is not a flick
      const vx = dt > 0 && !rested ? (s1.x - s0.x) / dt : 0, vy = dt > 0 && !rested ? (s1.y - s0.y) / dt : 0;
      const { w, h } = size.current, onX = d.axis === "x" || d.axis === "xy", onY = d.axis === "y" || d.axis === "xy";
      const flickX = Math.abs(vx) > 0.6, flickY = Math.abs(vy) > 0.6;
      const farX = onX && (Math.abs(d.dx) > w * 0.22 || flickX), farY = onY && (Math.abs(d.dy) > h * 0.18 || flickY);
      const sx = Math.sign(-(d.dx || -vx)), sy = Math.sign(-(d.dy || -vy));
      if (farX && farY) { const t = reach(sx, sy, flickX && flickY ? carryOf(Math.min(Math.abs(vx), Math.abs(vy))) : 1); if (t) return travel(t); place(0, 0, true); return nudge(sx, sy); }
      if (farX) { const t = reach(sx, 0, flickX ? carryOf(vx) : 1); if (t) return travel(t); }
      if (farY) { const t = reach(0, sy, flickY ? carryOf(vy) : 1); if (t) return travel(t); }
      place(0, 0, true);
    };
    v.addEventListener("pointerdown", down); v.addEventListener("pointermove", move); v.addEventListener("pointerup", up); v.addEventListener("pointercancel", up);
    return () => { v.removeEventListener("pointerdown", down); v.removeEventListener("pointermove", move); v.removeEventListener("pointerup", up); v.removeEventListener("pointercancel", up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byPos, diagonal]);

  const edge = (dc: number, dr: number, word: string, glyph: string) => (
    <button type="button" className={`tc-grid-edge ${dc ? (dc > 0 ? "right" : "left") : dr > 0 ? "down" : "up"}`} hidden={!cellAt(cur.c + dc, cur.r + dr)} aria-label={word} onClick={() => step(dc, dr)}>{glyph}</button>
  );
  return (
    <div className={`tc-grid${className ? ` ${className}` : ""}`} ref={view} tabIndex={keys === "focus" ? 0 : undefined} role="region" aria-roledescription="map" aria-label={label}
      data-k="grid" data-at={cur.id} data-cols={cols} data-rows={rows}>
      <div className="tc-grid-world" ref={world}>
        {behind}
        {cells.map((x) => {
          const here = x.id === cur.id;
          return (
            <section key={x.id} className="tc-grid-cell" data-id={x.id} data-cell={`${x.c},${x.r}`} aria-current={here ? "location" : undefined} aria-hidden={!here} inert={!here}
              style={{ left: `${(x.c * 100) / cols}%`, top: `${(x.r * 100) / rows}%`, width: `${100 / cols}%`, height: `${100 / rows}%` }}>
              {render(x, here)}
            </section>
          );
        })}
      </div>
      {edge(0, -1, "Go up", "▲")}{edge(0, 1, "Go down", "▼")}{edge(-1, 0, "Go left", "◀")}{edge(1, 0, "Go right", "▶")}
      {over}
    </div>
  );
}
