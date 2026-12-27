// A patch bay and a step grid (for the tone patch bay on tinykit's lab page; the sound is lib/tones):
//   PatchBay  sources on the left, each with an output jack; groups of inputs on the right (an oscillator's pitch and
//             volume); drag a cable from an output to an input to plug it in, or tap one jack and then the other (so a
//             keyboard or a switch can patch too). The cables are drawn between the jacks, and the cel engine
//             (widgets/cel-engine.js) runs sparks along each one: they ride the cable from the source to the input
//             faster and pulse larger as its level rises, and the cable itself swells with it. Under reduced motion
//             the sparks stand still, drawn once each time something changes. The list under the bay names each cable,
//             unplugs it, and carries what the page adds to it (a cable's range).
//   StepGrid  rows of notes against steps, each a button that is on or off; the step playing now is marked
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useCopy } from "../lib/copy";
import { reducedMotion } from "../lib/melt";
import CelEngine from "../widgets/cel-engine.js";
import type { CelCharacter, CelRoot } from "../widgets/cel-engine.js";

export interface PatchSource { id: string; name: string; says?: string; idle?: boolean }
export interface PatchInput { id: string; name: string; says?: string }
export interface PatchGroup { id: string; name: string; inputs: PatchInput[]; children?: ReactNode }
/** level: how strongly the cable's signal plays now, 0 to 1 (0 when its sensor is off or its oscillator silent) */
export interface PatchCable { id: string; from: string; to: string; level: number }

type Pt = [number, number];
interface Ride { pts: () => Pt[] | null; level: () => number; paint: (level: number) => void; offset: number }
type Spark = CelCharacter & { ride?: Ride };

/** a point along the cable's curve, u from 0 at the source to 1 at the input */
function along(p: Pt[], u: number): Pt {
  const [a, b, c, d] = p as [Pt, Pt, Pt, Pt], v = 1 - u;
  return [v * v * v * a[0] + 3 * v * v * u * b[0] + 3 * v * u * u * c[0] + u * u * u * d[0], v * v * v * a[1] + 3 * v * v * u * b[1] + 3 * v * u * u * c[1] + u * u * u * d[1]];
}
/** the cable's four points: it leaves the source going right and arrives at the input from the left, sagging */
function curve(x1: number, y1: number, x2: number, y2: number): Pt[] {
  const dx = Math.max(24, Math.abs(x2 - x1) * 0.5), sag = 18 + Math.abs(y2 - y1) * 0.08;
  return [[x1, y1], [x1 + dx, y1 + sag], [x2 - dx, y2 + sag], [x2, y2]];
}
const dOf = (p: Pt[]) => `M${p[0]![0].toFixed(1)} ${p[0]![1].toFixed(1)} C${p.slice(1).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(", ")}`;

// the cel engine's primitives for a spark: ride the cable, pulse with its level
CelEngine.paths.patchRide = (c: CelRoot, _env: unknown, dt: number, _p: unknown, ch: CelCharacter) => {
  const r = (ch as Spark).ride, pts = r?.pts();
  if (!r || !pts) return { ...c, x: -999, y: -999 };
  const level = r.level();
  r.paint(level);
  const u = (((c.u as number | undefined) ?? r.offset) + dt * (0.002 + 0.016 * level)) % 1;
  const [x, y] = along(pts, u);
  return { ...c, x, y, u, th: 0 };
};
CelEngine.links.patchPulse = (_n: Record<string, unknown>, c: CelRoot, _env: unknown, _dt: number, _p: unknown, ch: CelCharacter) => {
  const level = (ch as Spark).ride?.level() ?? 0, beat = 0.5 + 0.5 * Math.sin((c.t as number) * 0.35);
  const s = 0.55 + level * (0.7 + 0.5 * beat);
  return { sx: s, sy: s };
};
const SPARK = {
  name: "patch-spark", scale: 1, radius: 8, interactive: false,
  rigs: { body: { origin: [0, 0], svg: '<g id="glow" data-pivot="0 0"><circle r="6" class="pb-spark"/></g>' } },
  masks: { all: ["glow"] },
  links: { glow: { fn: "patchPulse" } },
  cels: { idle: { scale: [1, 1] } },
  paths: { ride: { fn: "patchRide", mask: "all" } },
  states: { ride: { cel: "idle", path: "ride", mask: "all" } },
  initial: { state: "ride", path: "ride" },
};
const PER_CABLE = 3;

export function PatchBay({ label, sources, groups, cables, onConnect, onRemove, cableExtra }: {
  label: string; sources: PatchSource[]; groups: PatchGroup[]; cables: PatchCable[];
  onConnect: (from: string, to: string) => void; onRemove: (id: string) => void;
  /** what the page adds to a cable in the list: its range, its mapping */
  cableExtra?: (c: PatchCable) => ReactNode;
}) {
  const t = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [armed, setArmed] = useState<{ side: "out" | "in"; id: string } | null>(null);
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const moved = useRef<{ x: number; y: number; far: boolean } | null>(null);
  // the click a browser sends after a drag ends on the jack it began on: that one jack's, within half a second, is not a tap
  const skipClick = useRef<{ id: string; at: number } | null>(null);
  const engine = useRef<CelEngine | null>(null);
  const sparks = useRef(new Map<string, Spark[]>());
  const levels = useRef(new Map<string, number>());
  const ends = useRef(new Map<string, { from: string; to: string }>());
  const [, redraw] = useState(0);
  const still = reducedMotion();

  const nameOf = (id: string) => sources.find((s) => s.id === id)?.name
    ?? groups.flatMap((g) => g.inputs.map((i) => ({ ...i, g: g.name }))).filter((i) => i.id === id).map((i) => `${i.g} ${i.name}`)[0] ?? id;

  // where a jack is: in the box's own pixels (for the drawn cables), or in the cel overlay's (for the sparks)
  const jack = (id: string, side: "out" | "in"): HTMLElement | null => box.current?.querySelector<HTMLElement>(`[data-jack-${side}="${CSS.escape(id)}"]`) ?? null;
  const local = (r: DOMRect): Pt => {
    const b = box.current!, br = b.getBoundingClientRect(), z = b.offsetWidth ? br.width / b.offsetWidth : 1;
    return [(r.left + r.width / 2 - br.left) / z, (r.top + r.height / 2 - br.top) / z];
  };
  const centre = (el: HTMLElement): Pt => local(el.getBoundingClientRect());

  levels.current = new Map(cables.map((c) => [c.id, c.level]));
  ends.current = new Map(cables.map((c) => [c.id, { from: c.from, to: c.to }]));

  // the drawn cables: placed after every render and on resize, as the jacks move
  useLayoutEffect(() => {
    const s = svg.current; if (!s) return;
    for (const c of cables) {
      const p = s.querySelector<SVGPathElement>(`path[data-cable="${CSS.escape(c.id)}"]`), a = jack(c.from, "out"), b = jack(c.to, "in");
      if (p && a && b) { const [x1, y1] = centre(a), [x2, y2] = centre(b); p.setAttribute("d", dOf(curve(x1, y1, x2, y2))); }
    }
  });
  useEffect(() => {
    const ro = new ResizeObserver(() => redraw((n) => n + 1));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  // the sparks: three to a cable, riding it on the cel engine's loop; the engine runs only while there are cables
  useEffect(() => {
    const live = new Set(cables.map((c) => c.id));
    if (cables.length && !engine.current && box.current) {
      // pointer: false is the engine's own option (no hit circles: the sparks take no presses), not in its typings
      engine.current = new CelEngine({ viewport: box.current, clip: true, pointer: false, track: "[data-pb-none]", zIndex: 2 } as ConstructorParameters<typeof CelEngine>[0]);
    }
    const e = engine.current;
    if (e) {
      for (const [id, list] of sparks.current) if (!live.has(id)) { list.forEach((ch) => (ch as unknown as { destroy(): void }).destroy()); sparks.current.delete(id); }
      for (const c of cables) {
        if (sparks.current.has(c.id)) continue;
        const id = c.id;
        const pts = (): Pt[] | null => {
          const end = ends.current.get(id), a = end && jack(end.from, "out"), b = end && jack(end.to, "in");
          if (!a || !b) return null;
          const z = (e as unknown as { env: { zoom: number } }).env.zoom || 1, ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return curve((ra.left + ra.width / 2) / z, (ra.top + ra.height / 2) / z, (rb.left + rb.width / 2) / z, (rb.top + rb.height / 2) / z);
        };
        const paint = (level: number) => {
          const p = svg.current?.querySelector<SVGPathElement>(`path[data-cable="${CSS.escape(id)}"]`), end = ends.current.get(id), a = end && jack(end.from, "out"), b = end && jack(end.to, "in");
          if (!p || !a || !b) return;
          const [x1, y1] = centre(a), [x2, y2] = centre(b);
          p.setAttribute("d", dOf(curve(x1, y1, x2, y2)));
          p.style.strokeWidth = (3 + 5 * level).toFixed(1);
          p.dataset.level = level.toFixed(2);
        };
        const list: Spark[] = [];
        for (let k = 0; k < PER_CABLE; k++) {
          const ch = e.spawn(SPARK, { x: -999, y: -999 }) as Spark;
          ch.ride = { pts, level: () => levels.current.get(id) ?? 0, paint, offset: k / PER_CABLE };
          list.push(ch);
        }
        sparks.current.set(id, list);
      }
      if (cables.length) { if (still) e.stop().frame(0); else e.start(); }
      else { e.destroy(); engine.current = null; }
    }
  });
  useEffect(() => () => { engine.current?.destroy(); engine.current = null; sparks.current.clear(); }, []);

  function connect(from: string, to: string) { setArmed(null); onConnect(from, to); }
  function tapOut(id: string) {
    const sk = skipClick.current; skipClick.current = null;
    if (sk && sk.id === id && performance.now() - sk.at < 500) return;
    if (armed?.side === "in") connect(id, armed.id);
    else setArmed(armed?.side === "out" && armed.id === id ? null : { side: "out", id });
  }
  function tapIn(id: string) {
    if (armed?.side === "out") connect(armed.id, id);
    else setArmed(armed?.side === "in" && armed.id === id ? null : { side: "in", id });
  }

  const dragFrom = drag ? jack(drag.from, "out") : null;
  return (
    <div className="patch-bay" data-k="patch-bay" role="group" aria-label={label}>
      <div className="pb-board" ref={box}>
        <svg ref={svg} className="pb-cables" aria-hidden="true">
          {cables.map((c) => <path key={c.id} data-cable={c.id} className="pb-cable" />)}
          {drag && dragFrom && <path className="pb-cable pb-drag" d={(() => { const [x1, y1] = centre(dragFrom); return dOf(curve(x1, y1, drag.x, drag.y)); })()} />}
        </svg>
        <ul className="pb-sources">
          {sources.map((s) => (
            <li key={s.id} className={s.idle ? "idle" : undefined}>
              <span className="pb-label"><span className="pb-name">{s.name}</span>{s.says && <span className="pb-says">{s.says}</span>}</span>
              <button type="button" className="pb-jack out" data-jack-out={s.id} aria-pressed={armed?.side === "out" && armed.id === s.id}
                aria-label={t("kit.patch.out", { name: s.name })}
                onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture?.(e.pointerId); moved.current = { x: e.clientX, y: e.clientY, far: false }; }}
                onPointerMove={(e) => {
                  const m = moved.current; if (!m) return;
                  if (!m.far && Math.hypot(e.clientX - m.x, e.clientY - m.y) > 8) m.far = true;
                  if (m.far) { const [x, y] = local(new DOMRect(e.clientX, e.clientY, 0, 0)); setDrag({ from: s.id, x, y }); }
                }}
                onPointerUp={(e) => {
                  const m = moved.current; moved.current = null; setDrag(null);
                  if (!m?.far) return;
                  skipClick.current = { id: s.id, at: performance.now() };
                  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-jack-in]");
                  if (el?.dataset.jackIn) connect(s.id, el.dataset.jackIn);
                }}
                onPointerCancel={() => { moved.current = null; setDrag(null); }}
                onClick={() => tapOut(s.id)} />
            </li>
          ))}
        </ul>
        <div className="pb-groups">
          {groups.map((g) => (
            <section key={g.id} className="pb-group" data-group={g.id}>
              <h3 className="pb-gname">{g.name}</h3>
              {g.inputs.map((i) => (
                <p key={i.id} className="pb-in">
                  <button type="button" className="pb-jack in" data-jack-in={i.id} aria-pressed={armed?.side === "in" && armed.id === i.id}
                    aria-label={t("kit.patch.in", { name: `${g.name} ${i.name}` })} onClick={() => tapIn(i.id)} />
                  <span className="pb-label"><span className="pb-name">{i.name}</span>{i.says && <span className="pb-says">{i.says}</span>}</span>
                </p>
              ))}
              {g.children}
            </section>
          ))}
        </div>
      </div>
      <p className="note pb-hint" role="status" data-k="patch-hint">{armed ? t(armed.side === "out" ? "kit.patch.armedOut" : "kit.patch.armedIn", { name: nameOf(armed.id) }) : t("kit.patch.hint")}</p>
      <h3 className="pb-list-h">{t("kit.patch.cables")}</h3>
      {cables.length ? (
        <ul className="pb-list" data-k="patch-cables">
          {cables.map((c) => (
            <li key={c.id} data-cable={c.id}>
              <span className="pb-what">{t("kit.patch.cable", { from: nameOf(c.from), to: nameOf(c.to) })}</span>
              {cableExtra?.(c)}
              <button type="button" className="btn quiet" data-k="patch-unplug" onClick={() => onRemove(c.id)}>{t("kit.patch.unplug")}</button>
            </li>
          ))}
        </ul>
      ) : <p className="note" data-k="patch-none">{t("kit.patch.none")}</p>}
    </div>
  );
}

/** Rows of notes against steps. `on[row][step]`; `now` the step playing, or null when stopped. */
export function StepGrid({ label, rows, steps, on, now, onToggle }: {
  label: string; rows: { id: string; name: string }[]; steps: number; on: boolean[][]; now: number | null;
  onToggle: (row: number, step: number) => void;
}) {
  const t = useCopy();
  return (
    <div className="step-grid-wrap">
      <div className="step-grid" role="group" aria-label={label} data-k="step-grid" data-now={now ?? ""} style={{ gridTemplateColumns: `auto repeat(${steps}, 44px)` }}>
        {rows.map((r, ri) => (
          <Fragment key={r.id}>
            <span className="sg-name">{r.name}</span>
            {Array.from({ length: steps }, (_, s) => (
              <button key={s} type="button" className={`sg-cell${now === s ? " now" : ""}`} aria-pressed={!!on[ri]?.[s]}
                aria-label={t("kit.stepgrid.cell", { row: r.name, n: s + 1 })} onClick={() => onToggle(ri, s)} />
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
