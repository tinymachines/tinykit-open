// Panels the reader arranges: a grid of panels, each a section of the page, that can be dragged into another order
// and resized by columns and rows. From an app's page builder, made a kit component so a dashboard in any app works
// the same way. The layout is plain data, made for a preference:
//
//   const IDS = ["pages", "now"];
//   const where = definePref<PanelLayout>({ key: "home.panels", scope: "app", fallback: [{ id: "pages", w: 2, h: 2 }, { id: "now", w: 1, h: 1 }],
//                                           check: layoutCheck(IDS, 4, 4) });   // lib/panels
//   const [layout, setLayout] = usePref(where);
//   <Panels layout={layout} onChange={setLayout} edit={arranging} cols={4} rows={4}
//           panels={{ pages: { title: "Pages", body: <ul>…</ul> }, now: { title: "Now", body: <p>{time}</p> } }} />
//
// Reading, a panel is a .pane with its title and body. Arranging (`edit`), the grid's columns show faintly behind the
// panels and each panel gets a bar: a handle to drag it over another panel (a finger or a mouse; the drop happens on
// release, so the grid never reflows under the pointer), and a grip in its corner that drags its width and height a
// column or a row at a time. Without dragging: a tap on the handle picks the panel up, every other panel becomes a
// place to put it, and a tap on one puts it there (a tap on itself, or Escape, puts it down where it was); a slot
// after the last panel takes it to the end. Arrow keys do both without a pointer: on the handle they move the panel
// earlier or later (Home and End to the ends), on the grip they make it wider, narrower, taller or shorter; a live
// line says what changed. On a phone the grid is one column and every panel is as tall as what it holds, so the order
// is all that shows there; the sizes wait for a wider screen.
//
// `tray`: the panels the layout does not name wait in a tray under the grid while arranging, rather than being added
// at the end; one is put on the page by a tap and then a tap on a place (or the end slot), or dragged onto the grid,
// and a panel on the page has Take off, back to the tray. Its preference's check is layoutCheck(…, { fill: false }).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fitLayout, type PanelLayout } from "../lib/panels";

export type { PanelLayout, PanelPlace } from "../lib/panels";

/** what a panel shows: its title, its body, and anything more for its bar while arranging (a Set up button) */
export interface PanelSpec { title: string; body: ReactNode; tools?: ReactNode;
  /** before the title and after it: a mark, a state's tag. The title's words stay the panel's name */
  mark?: ReactNode; tag?: ReactNode }

const sameLayout = (a: PanelLayout, b: PanelLayout) => a.length === b.length && a.every((p, i) => p.id === b[i].id && p.w === b[i].w && p.h === b[i].h);
/** under this many pixels of travel a press and release is a tap, not a drag */
const TAP = 8;

export function Panels({ layout, onChange, panels, edit = false, tray = false, cols = 4, rows = 4, row = 150, className }: {
  layout: PanelLayout;
  onChange: (layout: PanelLayout) => void;
  /** the panels by id; one the layout does not name is added at the end (or, with `tray`, waits in the tray) */
  panels: Record<string, PanelSpec>;
  /** arranging: the bars, handles and grips are shown */
  edit?: boolean;
  /** panels off the page wait in a tray while arranging, and a panel on the page can be taken off */
  tray?: boolean;
  /** columns in the grid at a desk's width (one on a phone) */
  cols?: number;
  /** the most rows one panel may span */
  rows?: number;
  /** a row's height in pixels at a desk's width */
  row?: number;
  className?: string;
}) {
  const ids = Object.keys(panels);
  const fit = fitLayout(layout, ids, cols, rows, [], { fill: !tray });
  const spare = tray ? ids.filter((id) => !fit.some((p) => p.id === id)) : [];
  const grid = useRef<HTMLDivElement>(null);
  // a drag in progress: the panel (or a tray item, `from: "tray"`), where it would land, and where the press began
  const [drag, setDrag] = useState<{ id: string; over: number; from: "grid" | "tray"; x: number; y: number; far: boolean } | null>(null);
  // a panel picked up by a tap, waiting for a tap on where it goes
  const [held, setHeld] = useState<{ id: string; from: "grid" | "tray" } | null>(null);
  const [sizing, setSizing] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const size = useRef<{ id: string; x: number; y: number; w: number; h: number; colW: number; rowH: number } | null>(null);
  // a layout the panels no longer fit (a panel added or dropped) is put right once it is being arranged
  useEffect(() => { if (edit && !sameLayout(fit, layout)) onChange(fit); });
  // leaving Arrange, or Escape, puts down whatever is held
  useEffect(() => { if (!edit) setHeld(null); }, [edit]);
  useEffect(() => {
    if (!held) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setHeld(null); setSaid(`${panels[held.id]?.title} put down.`); } };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [held, panels]);

  const change = (next: PanelLayout, what: string) => { onChange(next); setSaid(what); };
  const move = (i: number, to: number) => {
    if (to < 0 || to >= fit.length || to === i) return;
    const next = [...fit]; const [p] = next.splice(i, 1); next.splice(to, 0, p);
    change(next, `${panels[p.id].title} is now ${to + 1} of ${next.length}.`);
  };
  /** a tray panel onto the page at `at` (the end when past the last), one column wide and one row tall */
  const putOn = (id: string, at: number) => {
    const next = [...fit]; const to = Math.max(0, Math.min(at, next.length));
    next.splice(to, 0, { id, w: 1, h: 1 });
    change(next, `${panels[id].title} is on the page, ${to + 1} of ${next.length}.`);
  };
  const takeOff = (id: string) => change(fit.filter((p) => p.id !== id), `${panels[id].title} is off the page, in the tray.`);
  /** where a held or dragged panel goes: onto place `to` (fit.length: the end) */
  const place = (id: string, from: "grid" | "tray", to: number) => {
    if (from === "tray") putOn(id, to);
    else move(fit.findIndex((p) => p.id === id), Math.min(to, fit.length - 1));
  };
  const resize = (i: number, w: number, h: number) => {
    w = Math.min(cols, Math.max(1, w)); h = Math.min(rows, Math.max(1, h));
    const p = fit[i];
    if (p.w === w && p.h === h) return;
    const next = fit.map((q, j) => (j === i ? { ...q, w, h } : q));
    change(next, `${panels[p.id].title} is ${w} wide, ${h} tall.`);
  };

  // drag by the handle: the drop is the panel under the pointer on release (the nearest one when it is over a gap)
  const panesOf = () => [...(grid.current?.querySelectorAll<HTMLElement>(":scope > .pane") ?? [])];
  const overAt = (x: number, y: number) => {
    const ps = panesOf();
    let best = -1, d = Infinity;
    ps.forEach((p, j) => {
      const r = p.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) { best = j; d = -1; return; }
      if (d < 0) return;
      const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), dd = dx * dx + dy * dy;
      if (dd < d) { d = dd; best = j; }
    });
    // from the tray, over the grid but past the last panel (or onto an empty grid): the end
    const g = grid.current?.getBoundingClientRect();
    if (g && x >= g.left && x <= g.right && y >= g.top && y <= g.bottom && (best < 0 || d > 0)) {
      const last = ps.at(-1)?.getBoundingClientRect();
      if (!last || y > last.bottom || (y > last.top && x > last.right)) return ps.length;
    }
    return best;
  };
  const nudge = (y: number) => { const edge = 80; if (y < edge) scrollBy(0, -12); else if (y > innerHeight - edge) scrollBy(0, 12); };
  function dragStart(e: React.PointerEvent, id: string, i: number, from: "grid" | "tray" = "grid") {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id, over: i, from, x: e.clientX, y: e.clientY, far: false });
  }
  function dragMove(e: React.PointerEvent) {
    if (!drag) return;
    const far = drag.far || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= TAP;
    if (!far) return;
    const over = overAt(e.clientX, e.clientY);
    if (over !== drag.over || far !== drag.far) setDrag({ ...drag, over: over >= 0 ? over : drag.over, far });
    nudge(e.clientY);
  }
  function dragEnd() {
    if (!drag) return;
    setDrag(null);
    if (!drag.far) {
      // a tap: pick it up, or put down what is held (the same handle again)
      if (held?.id === drag.id) { setHeld(null); setSaid(`${panels[drag.id].title} put down.`); return; }
      setHeld({ id: drag.id, from: drag.from });
      setSaid(`${panels[drag.id].title} picked up. Tap where it goes${drag.from === "grid" ? ", or tap it again to put it down" : ""}; Escape puts it down.`);
      return;
    }
    setHeld(null);
    if (drag.over < 0) return;
    place(drag.id, drag.from, drag.over);
  }
  /** a tap on a panel (or the end slot) while one is held: it goes there */
  function tapPlace(e: React.MouseEvent, to: number, id?: string) {
    if (!held) return;
    e.preventDefault(); e.stopPropagation();
    if (id === held.id) { setHeld(null); setSaid(`${panels[held.id].title} put down.`); return; }
    const h = held; setHeld(null);
    place(h.id, h.from, to);
  }

  // resize by the grip: a column or a row of travel changes the span by one
  function sizeStart(e: React.PointerEvent, id: string, i: number) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const g = grid.current!, cs = getComputedStyle(g), gapX = parseFloat(cs.columnGap) || 0, gapY = parseFloat(cs.rowGap) || 0;
    const ncols = Math.max(1, cs.gridTemplateColumns.split(" ").length);
    const colW = (g.getBoundingClientRect().width - gapX * (ncols - 1)) / ncols + gapX;
    size.current = { id, x: e.clientX, y: e.clientY, w: fit[i].w, h: fit[i].h, colW, rowH: row + gapY };
    setSizing(id);
  }
  function sizeMove(e: React.PointerEvent) {
    const s = size.current;
    if (!s) return;
    const i = fit.findIndex((p) => p.id === s.id);
    if (i >= 0) resize(i, s.w + Math.round((e.clientX - s.x) / s.colW), s.h + Math.round((e.clientY - s.y) / s.rowH));
    nudge(e.clientY);
  }
  function sizeEnd() { size.current = null; setSizing(null); }

  const onHandleKey = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "Home" ? 0 : e.key === "End" ? fit.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    move(i, to);
  };
  const onGripKey = (e: React.KeyboardEvent, i: number) => {
    const p = fit[i];
    const [w, h] = e.key === "ArrowRight" ? [p.w + 1, p.h] : e.key === "ArrowLeft" ? [p.w - 1, p.h] : e.key === "ArrowDown" ? [p.w, p.h + 1] : e.key === "ArrowUp" ? [p.w, p.h - 1] : [null, null];
    if (w === null || h === null) return;
    e.preventDefault();
    resize(i, w, h);
  };
  const dropAtEnd = drag?.far && drag.over === fit.length;

  return (
    <>
      <div className={`panels${className ? ` ${className}` : ""}`} ref={grid} style={{ "--cols": cols, "--row": `${row}px` } as React.CSSProperties}
        data-edit={edit || undefined} data-holding={held ? "" : undefined}>
        {fit.map((p, i) => {
          const spec = panels[p.id];
          const cls = ["pane", drag?.far && drag.id === p.id ? "dragging" : "", drag?.far && drag.over === i && drag.id !== p.id ? "drop" : "",
            sizing === p.id ? "sizing" : "", held?.id === p.id ? "held" : "", held && held.id !== p.id ? "target" : ""].filter(Boolean).join(" ");
          return (
            <section key={p.id} className={cls} data-id={p.id} style={{ "--w": p.w, "--h": p.h } as React.CSSProperties} aria-label={spec.title}
              onClickCapture={held ? (e) => { if (!(e.target as HTMLElement).closest(".handle")) tapPlace(e, i, p.id); } : undefined}>
              {edit ? (
                <div className="pane-bar">
                  <button type="button" className="handle" aria-label={`Move ${spec.title}, ${i + 1} of ${fit.length}`} aria-pressed={held?.id === p.id}
                    title="Tap to pick it up, then tap where it goes; or drag it; arrow keys move it too"
                    onPointerDown={(e) => dragStart(e, p.id, i)} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={() => setDrag(null)} onKeyDown={(e) => onHandleKey(e, i)}>⠿</button>
                  {spec.mark}<b>{spec.title}</b>{spec.tag}
                  <span className="size">{p.w} wide, {p.h} tall</span>
                  {spec.tools || tray ? (
                    <span className="tools">
                      {spec.tools}
                      {tray ? <button type="button" className="take-off" aria-label={`Take ${spec.title} off the page`} title="Take it off the page, into the tray" onClick={() => takeOff(p.id)}>×</button> : null}
                    </span>
                  ) : null}
                </div>
              ) : <h3 className={spec.mark || spec.tag ? "marked" : undefined}>{spec.mark}{spec.title}{spec.tag}</h3>}
              <div className="pane-body">{spec.body}</div>
              {edit ? (
                <button type="button" className="grip" aria-label={`Resize ${spec.title}: ${p.w} wide, ${p.h} tall`} title="Drag to resize; arrow keys resize it too"
                  onPointerDown={(e) => sizeStart(e, p.id, i)} onPointerMove={sizeMove} onPointerUp={sizeEnd} onPointerCancel={sizeEnd} onKeyDown={(e) => onGripKey(e, i)}>◢</button>
              ) : null}
            </section>
          );
        })}
        {edit && (held || drag?.far) ? (
          <button type="button" className={`pane-slot${dropAtEnd ? " drop" : ""}`} onClick={(e) => tapPlace(e, fit.length)}>
            {held ? `Put ${panels[held.id].title} here, at the end` : "At the end"}
          </button>
        ) : null}
        {edit ? <p className="sr-only" aria-live="polite">{said}</p> : null}
      </div>
      {edit && tray ? (
        <div className="pane-tray" aria-label="Panels not on the page" role="group">
          <b>Not on the page</b>
          {spare.length ? spare.map((id) => (
            <button key={id} type="button" className={`tray-item${held?.id === id ? " held" : ""}${drag?.far && drag.id === id ? " dragging" : ""}`} data-id={id}
              aria-pressed={held?.id === id} title="Tap it, then tap where it goes on the page; or drag it onto the page"
              onPointerDown={(e) => dragStart(e, id, -1, "tray")} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); putOn(id, fit.length); } }}>
              <span aria-hidden="true">⠿</span> {panels[id].title}
            </button>
          )) : <span className="note">Every panel is on the page.</span>}
        </div>
      ) : null}
    </>
  );
}
