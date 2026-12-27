// A network graph: a few hundred nodes and their edges laid out by force (lib/force.ts: apart, together, settled; the
// same graph the same way every time), drawn on a canvas. A node's size and colour say its type, an edge's line says
// its verdict (solid, dashed or dotted, and its colour); zoom and pan with a pinch, the wheel once the graph has the
// focus, the + and − buttons or the keys, and drag a node to place it. Hovering a node dims what is not joined to it;
// the types are chips to show or hide; a search finds a node by its words. A press on a node opens its panel: its
// words, its type, and each edge with the node at its other end, a button that goes there.
//
//   <Graph label="The knowledge graph" nodes={[{ id: "eq", label: "Earthquakes", type: "dataset" }, ...]}
//          edges={[{ from: "paper-3", to: "eq", verdict: "supports" }, ...]}
//          types={{ dataset: { label: "Dataset", tone: "blue" }, finding: { label: "Finding", tone: "ochre" } }}
//          verdicts={{ supports: { label: "Supports", line: "solid", tone: "teal" }, contradicts: { label: "Contradicts", line: "dashed", tone: "alert" } }} />
//
// For keys and screen readers every node is also a button in a list under the graph (folded), which opens its panel.
import { useEffect, useMemo, useRef, useState } from "react";
import { useCopy } from "../lib/copy";
import { bounds, start, step, type Layout } from "../lib/force";
import { useTheme } from "../lib/theme";
import { outsideHost, relFor } from "../lib/addressrule";
import { OutsideEnd } from "./OutsideEnd";

export type Tone = "blue" | "ochre" | "teal" | "deep" | "grey" | "alert";
export interface GraphNode { id: string; label: string; type: string; size?: number; sub?: string; href?: string }
export interface GraphEdge { from: string; to: string; verdict?: string; label?: string }
const TONE: Record<Tone, string> = { blue: "--series1", ochre: "--c2", teal: "--c3", deep: "--deep", grey: "--mute", alert: "--alert" };
const DASH: Record<string, number[]> = { solid: [], dashed: [7, 5], dotted: [2, 4] };

export function Graph({ label, nodes, edges, types = {}, verdicts = {}, height = 480, onPick, className }: {
  label: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** each type's words and tone (its nodes' colour) */
  types?: Record<string, { label: string; tone?: Tone }>;
  /** each verdict's words, its line and its tone */
  verdicts?: Record<string, { label: string; line?: "solid" | "dashed" | "dotted"; tone?: Tone }>;
  height?: number;
  onPick?: (n: GraphNode | null) => void;
  className?: string;
}) {
  const t = useCopy();
  useTheme();
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(0);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [tick, setTick] = useState(0);
  const [focused, setFocused] = useState(false);
  const typeIds = useMemo(() => [...new Set(nodes.map((n) => n.type))], [nodes]);
  const toneOf = (type: string): Tone => types[type]?.tone ?? (["blue", "ochre", "teal", "deep", "grey"] as Tone[])[Math.max(0, typeIds.indexOf(type)) % 5]!;
  const deg = useMemo(() => { const d = new Map<string, number>(); for (const e of edges) { d.set(e.from, (d.get(e.from) ?? 0) + 1); d.set(e.to, (d.get(e.to) ?? 0) + 1); } return d; }, [edges]);
  const radius = (n: GraphNode) => n.size ?? Math.min(18, 5 + Math.sqrt(deg.get(n.id) ?? 0) * 2.4);
  // the layout, made once for the graph and run a step a frame until it rests
  const lay = useMemo<Layout>(() => start(nodes.map((n) => ({ id: n.id, r: radius(n) })), edges), [nodes, edges]); // eslint-disable-line react-hooks/exhaustive-deps
  const idx = useMemo(() => new Map(nodes.map((n, i) => [n.id, i])), [nodes]);
  // the whole graph kept in view while it settles, until the reader moves it, zooms, opens a node or drags one: from
  // then on the view is theirs, and the layout settling never takes it back
  const touched = useRef(false);
  useEffect(() => {
    let raf = 0, alive = true;
    touched.current = false;
    const run = () => { if (!alive) return; let more = false; for (let i = 0; i < 4; i++) more = step(lay) || more; if (!touched.current) fit(); setTick((x) => x + 1); if (more) raf = requestAnimationFrame(run); };
    raf = requestAnimationFrame(run);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [lay]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth))); ro.observe(el); setW(Math.round(el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const fit = () => {
    const [a, b, c, d] = bounds(lay), W = box.current?.clientWidth ?? 600;
    const k = Math.min(2, Math.max(0.1, Math.min((W - 40) / (c - a || 1), (height - 40) / (d - b || 1))));
    setView({ x: -(a + c) / 2, y: -(b + d) / 2, k });
  };
  const shown = (n: GraphNode) => !hidden.has(n.type);
  const joined = useMemo(() => {
    const at = hover ?? picked; if (!at) return null;
    const s = new Set([at]); for (const e of edges) { if (e.from === at) s.add(e.to); if (e.to === at) s.add(e.from); } return s;
  }, [hover, picked, edges]);
  const matches = useMemo(() => { const q = find.trim().toLowerCase(); return q ? new Set(nodes.filter((n) => n.label.toLowerCase().includes(q)).map((n) => n.id)) : null; }, [find, nodes]);
  // screen from layout and back
  const sx = (x: number) => w / 2 + (x + view.x) * view.k, sy = (y: number) => height / 2 + (y + view.y) * view.k;
  const lx = (X: number) => (X - w / 2) / view.k - view.x, ly = (Y: number) => (Y - height / 2) / view.k - view.y;

  // drawing
  useEffect(() => {
    const c = cv.current, el = box.current; if (!c || !el || !w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(height * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(height * dpr); }
    const g = c.getContext("2d"); if (!g) return;
    const css = getComputedStyle(el), v = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = v("--sheet", "#fff"); g.fillRect(0, 0, w, height);
    const dim = (id: string) => (joined && !joined.has(id)) || (matches && !matches.has(id));
    for (const e of edges) {
      const a = idx.get(e.from), b = idx.get(e.to); if (a == null || b == null) continue;
      const na = nodes[a]!, nb = nodes[b]!; if (!shown(na) || !shown(nb)) continue;
      const p = lay.nodes[a]!, q = lay.nodes[b]!, vd = verdicts[e.verdict ?? ""];
      g.beginPath(); g.moveTo(sx(p.x), sy(p.y)); g.lineTo(sx(q.x), sy(q.y));
      g.setLineDash(DASH[vd?.line ?? "solid"] ?? []); g.lineWidth = joined && joined.has(e.from) && joined.has(e.to) && (e.from === (hover ?? picked) || e.to === (hover ?? picked)) ? 2.4 : 1.3;
      g.strokeStyle = v(TONE[vd?.tone ?? "grey"], "#888"); g.globalAlpha = dim(e.from) || dim(e.to) ? 0.12 : 0.8; g.stroke();
    }
    g.setLineDash([]); g.globalAlpha = 1;
    const font = v("--sans", "") || css.fontFamily || "sans-serif";
    nodes.forEach((n, i) => {
      if (!shown(n)) return;
      const p = lay.nodes[i]!, X = sx(p.x), Y = sy(p.y), r = p.r * Math.max(0.6, Math.min(1.6, view.k)), off = dim(n.id);
      g.globalAlpha = off ? 0.15 : 1;
      g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.fillStyle = v(TONE[toneOf(n.type)], "#1d5fa8"); g.fill();
      g.lineWidth = n.id === picked ? 3 : 1.5; g.strokeStyle = n.id === picked ? v("--ink", "#000") : v("--sheet", "#fff"); g.stroke();
      if (!off && (view.k > 0.9 || r > 10 || n.id === picked || n.id === hover || (matches && matches.has(n.id)))) {
        g.font = `${n.id === picked ? 700 : 600} 12px ${font}`; g.textBaseline = "middle";
        g.lineWidth = 3; g.strokeStyle = v("--sheet", "#fff"); g.strokeText(n.label, X + r + 4, Y); g.fillStyle = v("--ink", "#111"); g.fillText(n.label, X + r + 4, Y);
      }
    });
    g.globalAlpha = 1;
  }, [tick, w, height, view, hidden, picked, hover, joined, matches, nodes, edges, lay, idx, verdicts]); // eslint-disable-line react-hooks/exhaustive-deps

  // pressing, dragging, zooming
  const hit = (X: number, Y: number): number | null => {
    let best: number | null = null, bd = 16;
    nodes.forEach((n, i) => { if (!shown(n)) return; const p = lay.nodes[i]!, d = Math.hypot(sx(p.x) - X, sy(p.y) - Y) - p.r * Math.max(0.6, Math.min(1.6, view.k)); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const drag = useRef<{ id: number; node: number | null; x: number; y: number; moved: number } | null>(null), ptrs = useRef(new Map<number, [number, number]>()), pinch = useRef(0);
  const local = (e: { clientX: number; clientY: number }): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const pick = (i: number | null) => { const n = i == null ? null : nodes[i]!; if (n) touched.current = true; setPicked(n?.id ?? null); onPick?.(n); };
  const centre = (id: string) => { const i = idx.get(id); if (i == null) return; const p = lay.nodes[i]!; touched.current = true; setView((v) => ({ ...v, x: -p.x, y: -p.y, k: Math.max(v.k, 1) })); };
  const zoomBy = (f: number, at?: [number, number]) => { touched.current = true; zoomTo(f, at); };
  const zoomTo = (f: number, at?: [number, number]) => setView((v) => {
    const k = Math.max(0.1, Math.min(6, v.k * f)); if (!at) return { ...v, k };
    const X = at[0], Y = at[1], px = (X - w / 2) / v.k - v.x, py = (Y - height / 2) / v.k - v.y;
    return { x: (X - w / 2) / k - px, y: (Y - height / 2) / k - py, k };
  });
  const down = (e: React.PointerEvent) => {
    cv.current?.setPointerCapture(e.pointerId); const at = local(e); ptrs.current.set(e.pointerId, at); pinch.current = 0;
    if (ptrs.current.size === 1) { touched.current = true; const n = hit(at[0], at[1]); drag.current = { id: e.pointerId, node: n, x: at[0], y: at[1], moved: 0 }; if (n != null) lay.nodes[n]!.fixed = true; }
  };
  const move = (e: React.PointerEvent) => {
    const at = local(e);
    if (!ptrs.current.has(e.pointerId)) { const n = hit(at[0], at[1]); setHover(n == null ? null : nodes[n]!.id); return; }
    ptrs.current.set(e.pointerId, at);
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()] as [[number, number], [number, number]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch.current) zoomBy(d / pinch.current, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); pinch.current = d; if (drag.current) drag.current.moved += 10; return;
    }
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const dx = at[0] - d.x, dy = at[1] - d.y; d.moved += Math.abs(dx) + Math.abs(dy); d.x = at[0]; d.y = at[1];
    if (d.node != null) { const p = lay.nodes[d.node]!; p.x = lx(at[0]); p.y = ly(at[1]); lay.heat = Math.max(lay.heat, 0.3); kick(); }
    else setView((v) => ({ ...v, x: v.x + dx / v.k, y: v.y + dy / v.k }));
  };
  const up = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId); const d = drag.current;
    if (d && d.id === e.pointerId) { if (d.node != null) lay.nodes[d.node]!.fixed = d.moved > 6; if (d.moved < 6) pick(d.node); drag.current = null; }
    if (ptrs.current.size < 2) pinch.current = 0;
  };
  const running = useRef(false);
  const kick = () => {
    if (running.current) return; running.current = true;
    const run = () => { let more = false; for (let i = 0; i < 2; i++) more = step(lay) || more; setTick((x) => x + 1); if (more) requestAnimationFrame(run); else running.current = false; };
    requestAnimationFrame(run);
  };
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const wheel = (e: WheelEvent) => { if (!focused && !e.ctrlKey) return; e.preventDefault(); const r = c.getBoundingClientRect(); zoomBy(Math.exp(-e.deltaY * 0.0025), [e.clientX - r.left, e.clientY - r.top]); };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  }, [focused, w]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (e: React.KeyboardEvent) => {
    const s = 50 / view.k, m: Record<string, () => void> = {
      ArrowLeft: () => { touched.current = true; setView((v) => ({ ...v, x: v.x + s })); }, ArrowRight: () => { touched.current = true; setView((v) => ({ ...v, x: v.x - s })); },
      ArrowUp: () => { touched.current = true; setView((v) => ({ ...v, y: v.y + s })); }, ArrowDown: () => { touched.current = true; setView((v) => ({ ...v, y: v.y - s })); },
      "+": () => zoomBy(1.4), "=": () => zoomBy(1.4), "-": () => zoomBy(1 / 1.4), "0": fit, Escape: () => pick(null),
    };
    const f = m[e.key]; if (f) { e.preventDefault(); f(); }
  };
  const searchGo = () => { const first = nodes.find((n) => matches?.has(n.id) && shown(n)); if (first) { pick(idx.get(first.id)!); centre(first.id); } };
  const p = picked ? nodes[idx.get(picked) ?? -1] ?? null : null;
  const links = p ? edges.filter((e) => e.from === p.id || e.to === p.id).map((e) => ({ e, other: nodes[idx.get(e.from === p.id ? e.to : e.from) ?? -1] })).filter((x) => x.other) : [];
  const said = `${label}: ${t("kit.graph.said", { n: nodes.length, m: edges.length })}`;
  return (
    <figure className={`graph${className ? ` ${className}` : ""}`} data-k="graph" data-picked={picked ?? undefined} data-zoom={view.k.toFixed(2)}>
      <div className="graph-bar">
        <span className="graph-types" role="group" aria-label={t("kit.graph.types")}>
          {typeIds.map((ty) => (
            <button key={ty} type="button" className="graph-type" aria-pressed={!hidden.has(ty)} onClick={() => setHidden((h) => { const s = new Set(h); if (s.has(ty)) s.delete(ty); else s.add(ty); return s; })}>
              <i style={{ background: `var(${TONE[toneOf(ty)]})` }} />{types[ty]?.label ?? ty}
            </button>
          ))}
        </span>
        <label className="graph-find">{t("kit.graph.find")} <input type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") searchGo(); }} /></label>
      </div>
      <div className="graph-main">
        <div ref={box} className="graph-box" style={{ height }}>
          <canvas ref={cv} role="img" aria-label={said} tabIndex={0} style={{ width: "100%", height }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setHover(null)} onKeyDown={key} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
          <div className="geo-tools graph-tools">
            <button type="button" className="btn quiet" aria-label={t("kit.geo.in")} title={t("kit.geo.in")} onClick={() => zoomBy(1.5)}>+</button>
            <button type="button" className="btn quiet" aria-label={t("kit.geo.out")} title={t("kit.geo.out")} onClick={() => zoomBy(1 / 1.5)}>−</button>
            <button type="button" className="btn quiet" aria-label={t("kit.graph.fit")} title={t("kit.graph.fit")} onClick={fit}>◯</button>
          </div>
        </div>
        {p ? (
          <aside className="graph-panel" aria-label={p.label}>
            <button type="button" className="geo-x" aria-label={t("kit.geo.close")} onClick={() => pick(null)}>×</button>
            <p className="kicker"><i style={{ background: `var(${TONE[toneOf(p.type)]})` }} />{types[p.type]?.label ?? p.type}</p>
            <h3>{p.href ? <a href={p.href} rel={relFor(p.href)} data-outside={outsideHost(p.href) ?? undefined}>{p.label}{outsideHost(p.href) ? <OutsideEnd host={outsideHost(p.href)!} /> : null}</a> : p.label}</h3>
            {p.sub ? <p className="note">{p.sub}</p> : null}
            <p className="graph-count">{t("kit.graph.links", { n: links.length })}</p>
            <ul>{links.map(({ e, other }, k) => (
              <li key={k}><span className={`graph-verdict ${verdicts[e.verdict ?? ""]?.line ?? "solid"}`} style={{ borderColor: `var(${TONE[verdicts[e.verdict ?? ""]?.tone ?? "grey"]})` }} />
                <span>{verdicts[e.verdict ?? ""]?.label ?? e.verdict ?? ""}{e.label ? ` · ${e.label}` : ""}</span>
                <button type="button" className="btn quiet" onClick={() => { pick(idx.get(other!.id)!); centre(other!.id); }}>{other!.label}</button></li>
            ))}</ul>
          </aside>
        ) : null}
      </div>
      <figcaption className="graph-legend">
        {Object.entries(verdicts).map(([k, vd]) => <span key={k}><i className={`graph-verdict ${vd.line ?? "solid"}`} style={{ borderColor: `var(${TONE[vd.tone ?? "grey"]})` }} />{vd.label}</span>)}
        <span className="note">{t(focused ? "kit.graph.keys" : "kit.graph.hint")}</span>
      </figcaption>
      <details className="geo-list graph-list">
        <summary>{t("kit.graph.list", { n: nodes.length })}</summary>
        <ul>{nodes.filter(shown).map((n) => <li key={n.id}><button type="button" className="btn quiet" onClick={() => { pick(idx.get(n.id)!); centre(n.id); }}>{n.label}<small>{types[n.type]?.label ?? n.type}</small></button></li>)}</ul>
      </details>
    </figure>
  );
}
