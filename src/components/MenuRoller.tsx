// The Menu's roller look (lib/menu): the header's top right corner as a thumbwheel (components/Roller), its faces the
// app's rows (the kit's standard, ROLLER_STANDARD, with what the app says differs). It replaces the header's buttons;
// it does not sit beside them: the kit's three buttons (the app pad's, the theme mode's, the Menu's) are the cells of
// its first face, the same buttons the flat look draws.
//
// The cells (lib/menu KitCell, MacroCell):
//   - apps, mode, menu: the kit's three buttons, handed in by the header. An app with no registry has no app pad: its
//     place is held by the pad's button, off, so the other two stay where the thumb knows them.
//   - smaller, percent, larger: the text size, the Menu's own steps; the percent is a press back to the size the app
//     starts at.
//   - explain, count: the glossary helper (lib/glossarystate), for an app that names a glossary: a switch, and the
//     count of the page's words that have an explanation, which opens their list (the way in for a keyboard and a
//     screen reader, since a marked word in a page's text is no element).
//   - { app }: a jump to an app of the kit's registry, drawn with its mark. While the registry is read, an empty plate
//     holds its place, so the face is there from the first frame. The name, the address and the mark come
//     from the build's own /fleet.json and /fleet/<id>.svg (lib/fleet: tinykit's public listing, copied in at build
//     time), so a private app's cell shows nothing a reader signed out could not already see in the listing. Since
//     v0.3.310 the registry's live list (on the kit's CDN, where the build's list says) replaces it once it answers;
//     an app the build has keeps this site's mark. A list with no live address asks no other site for anything.
//   - { macro, set }: one of the app's macros (lib/macros, defineMacros), its icon or its label: any action.
// A cell that cannot be filled is left out (an app not in the registry, a macro not registered); a row left with no
// cell is no face. The wheel keeps one size whatever the text size: with the roller the header is steady
// (SiteHeader; frame.header.steady).
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { app, key } from "../app";
import { usePath } from "../lib/router";
import { useCopy } from "../lib/copy";
import { defaultZoom, setTheme, useTheme, ZOOM } from "../lib/theme";
import { usePref } from "../lib/prefs";
import { scopeOf } from "../lib/glossarystate";
import { useFleetNow, type FleetApp } from "../lib/fleet";
import { iconMarkup, macroById, runMacro, useMacroTick } from "../lib/macros";
import { colsOf, type KitCell, type RollerCell, type RollerLayout } from "../lib/menu";
import { feelOf, feelPref, rollerRead, sayRoller } from "../lib/roller";
import { GlossaryList } from "./GlossaryToggle";
import { Roller, type RollerFace } from "./Roller";

const STANDARD_FACES = ["buttons", "size", "help", "macros"];

const Grid = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
    {[3, 10, 17].flatMap((y) => [3, 10, 17].map((x) => <rect key={`${x},${y}`} x={x} y={y} width="4.5" height="4.5" rx="1" />))}
  </svg>);
const Lines = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M9 6.5H20M9 12H20M9 17.5H20" /><path d="M4.5 6.5H4.6M4.5 12H4.6M4.5 17.5H4.6" strokeWidth="2.6" />
  </svg>);

/** the kit's three buttons as the header draws them; one the app turned off, or has none of, is null */
export interface KitButtons { apps: ReactNode; mode: ReactNode; menu: ReactNode }

/** An app of the registry as a cell: a link to its site, its mark from this build's copy. */
function AppCell({ a, here }: { a: FleetApp; here: boolean }) {
  return (
    <a className="head-btn rl-app" data-cell={`app:${a.id}`} href={a.site} aria-label={a.name} title={a.name} aria-current={here ? "page" : undefined}>
      {a.logo ? <img src={a.logo} alt="" width={30} height={30} draggable={false} /> : <span aria-hidden="true">{a.name.slice(0, 1)}</span>}
    </a>
  );
}

export function MenuRoller({ kit, layout }: { kit: KitButtons; layout: RollerLayout }) {
  const t = useCopy();
  const path = usePath();
  const { zoom } = useTheme();
  const [pick] = usePref(feelPref);
  const feel = useMemo(() => feelOf(pick), [pick]);
  // the registry: undefined while it is read, then the list or null. While it is read, a face of app cells is there
  // already with its cells waiting: the wheel has its faces and pips from the first frame, and a reader who left it on
  // the Macros face comes back to it, instead of the face arriving a moment after the wheel was drawn (the page's one
  // list, lib/fleet, which the registry's live list replaces once it answers)
  const fleet = useFleetNow();
  useMacroTick();
  const box = useRef<HTMLDivElement>(null);
  // the glossary helper, for an app that names one: on or off, and what the page it reads has
  const glossary = !!app().glossary;
  const words = scopeOf("app"), g = useSyncExternalStore(words.subscribe, words.get, words.get);
  const found = g.found.length, listed = g.on && g.ready && found > 0;
  const count = useRef<HTMLButtonElement>(null);
  const [list, setList] = useState(false);
  useEffect(() => { if (!listed) setList(false); }, [listed]);
  useEffect(() => { sayRoller({ face: box.current?.querySelector<HTMLElement>(".rl")?.dataset.face ?? "" }); }, []);
  const size = (to: number) => setTheme({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round(to * 10) / 10)) });
  const pct = Math.round(zoom * 100), home = defaultZoom(), homePct = Math.round(home * 100);
  const said = !g.on ? "" : g.problem ? t("kit.glossary.failed") : g.ready ? (found ? t("kit.glossary.count", { n: found }) : t("kit.glossary.none")) : "";
  const here = (a: FleetApp) => { try { return new URL(a.site).origin === new URL(app().site).origin; } catch { return false; } };

  const kitCell = (c: KitCell): ReactNode => {
    switch (c) {
      case "apps": return kit.apps ?? <button type="button" className="head-btn" data-cell="no-apps" aria-label={t("kit.header.apps")} disabled><Grid /></button>;
      case "mode": return kit.mode;
      case "menu": return kit.menu;
      case "smaller": return <button type="button" className="head-btn rl-a" data-cell="smaller" aria-label={t("kit.menu.smaller")} title={t("kit.menu.smaller")} disabled={zoom <= ZOOM.min} onClick={() => size(zoom - 0.1)}><span aria-hidden="true">A</span></button>;
      case "percent": return <button type="button" className="head-btn rl-pct" data-cell="percent" aria-label={t("kit.roller.sizeBack", { p: pct, to: homePct })} title={t("kit.roller.sizeBack", { p: pct, to: homePct })} onClick={() => size(home)}><span aria-hidden="true">{pct}%</span></button>;
      case "larger": return <button type="button" className="head-btn rl-a rl-a-big" data-cell="larger" aria-label={t("kit.menu.larger")} title={t("kit.menu.larger")} disabled={zoom >= ZOOM.max} onClick={() => size(zoom + 0.1)}><span aria-hidden="true">A</span></button>;
      case "explain": return glossary ? (
        <button type="button" className="head-btn rl-wide rl-explain" data-cell="explain" aria-pressed={g.on} aria-label={t("kit.glossary.toggle")} title={t("kit.glossary.toggle")} onClick={() => words.turn(!g.on)}>
          <b aria-hidden="true">?</b><span aria-hidden="true">{t("kit.roller.explainShort")}<small>{g.on ? t("kit.roller.on") : t("kit.roller.off")}</small></span></button>) : null;
      case "count": return glossary ? (<>
        <button type="button" ref={count} className="head-btn rl-count" data-cell="count" data-found={found} disabled={!listed} aria-expanded={list} aria-haspopup="dialog"
          aria-label={listed ? t("kit.glossary.count", { n: found }) : t("kit.glossary.list")} title={t("kit.glossary.list")} onClick={() => setList(!list)}>
          {g.on && g.ready ? <span aria-hidden="true">{found}</span> : <Lines />}</button>
        {list && listed ? <GlossaryList scope="app" anchor={count} onClose={() => setList(false)} /> : null}</>) : null;
    }
  };
  const cell = (c: RollerCell, i: number): ReactNode => {
    if (typeof c === "string") return kitCell(c);
    if ("app" in c) {
      if (fleet === undefined) return <span key={`a${i}`} className="head-btn rl-app rl-wait" data-cell={`app:${c.app}`} aria-hidden="true" />;
      const a = fleet?.apps.find((x) => x.id === c.app);
      return a ? <AppCell key={`a${i}`} a={a} here={here(a)} /> : null;
    }
    const m = macroById(c.set ?? "main", c.macro);
    if (!m) return null;
    const icon = iconMarkup(m.icon);
    return (
      <button key={`m${i}`} type="button" className="head-btn rl-macro" data-cell={`macro:${m.id}`} aria-label={m.hint ? `${m.label}: ${m.hint}` : m.label} title={m.label}
        aria-pressed={m.pressed ? m.pressed() : undefined} onClick={() => void runMacro(m)}>
        {icon ? <span className="rl-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} /> : <span aria-hidden="true">{m.label}</span>}
      </button>);
  };
  // a face's name: the kit's words for the standard's rows; a row of the app's own is named by its id
  const named = (id: string) => (STANDARD_FACES.includes(id) ? t(`kit.roller.face.${id}`) : id);
  // each row as a face, its cells as drawn; a row with no cell left is no face
  const faces: RollerFace[] = layout.rows.flatMap((r) => {
    const cells = r.cells.map((c, i) => ({ c, node: cell(c, i) })).filter((x) => x.node != null && x.node !== false);
    if (!cells.length) return [];
    return [{ id: r.id, name: named(r.id), cells: <>{cells.map((x, i) => <Fragment key={i}>{x.node}</Fragment>)}</> }];
  });
  // what was pressed: any click that reaches a button or a link on the drum (a roll's click never gets this far)
  const pressed = (e: React.MouseEvent) => {
    const b = (e.target as Element).closest<HTMLElement>(".rl-face button, .rl-face a");
    if (b) sayRoller({ presses: rollerRead().presses + 1, last: b.getAttribute("aria-label") ?? b.textContent ?? "" });
  };
  return (
    <div ref={box} className="menu-roller" data-k="menu-roller" onClick={pressed}>
      <Roller faces={faces} cols={colsOf(layout)} label={t("kit.roller.label")} say={(name, i, n) => t("kit.roller.say", { name, i, n })} remember={key("roller")} feel={feel} nudge={path}
        onFace={(id) => sayRoller({ face: id })} onRoll={(by) => sayRoller({ rolls: rollerRead().rolls + 1, by })} />
      {/* said to a screen reader when the helper is turned on: how many of the page's words it explains */}
      <span className="sr-only" role="status" data-k="roller-said">{said}</span>
    </div>
  );
}
