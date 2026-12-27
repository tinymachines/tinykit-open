// The Menu. One definition an app gives, and a look that says how it is drawn:
//
//   - the definition is what the app already gives the kit: `doors` (the Menu's groups and their pages), `menu.useKeys`
//     and `menu.usePinned`, and the header's three buttons (the app pad's, the theme mode's, the Menu's). Nothing new
//     to write for an app that keeps the flat look.
//   - the look: "flat", the header's buttons and the Menu exactly as they were before this release, and the default;
//     or "roller", the same buttons on the first face of a thumbwheel (components/Roller, from an app's prototype of
//     2026-12-08), with more faces under it: the text size, the glossary helper, and the Macros row.
//   - the app says its look (`menu.look`) and which looks a reader may pick (`menu.looks`); the reader's pick is a
//     preference of the app's own in the kit's store (lib/roller menuLookPref: this browser, and the account once
//     signed in), set on the kit's Widgets page. Signed out it is kept in the browser.
//   - the roller's layout is the kit's standard (ROLLER_STANDARD below) unless the app says what differs
//     (`menu.roller`): a row's cells replaced, a row taken out, a row of its own added, or the order changed.
//
// This file is plain data and pure functions, so the tests hold it without a browser; components/MenuRoller draws it.
import { SERVICES } from "../services";

/** how the Menu is drawn */
export type MenuLook = "flat" | "roller";
export const LOOKS: readonly MenuLook[] = ["flat", "roller"];

/** a cell the kit draws: the header's three buttons, the text size's three, the glossary helper's switch and count */
export type KitCell = "apps" | "mode" | "menu" | "smaller" | "percent" | "larger" | "explain" | "count";
export const KIT_CELLS: readonly KitCell[] = ["apps", "mode", "menu", "smaller", "percent", "larger", "explain", "count"];
/** a macro: a jump to an app of the kit's registry (its mark, from the build's /fleet.json), or one of the app's own
 *  macros (lib/macros: `defineMacros`), so a Macros cell can be any action */
export type MacroCell = { app: string } | { macro: string; set?: string };
export type RollerCell = KitCell | MacroCell;
/** one face of the wheel: its id (the reader's last face is kept by it) and its cells, left to right */
export interface RollerRow { id: string; cells: RollerCell[] }
export interface RollerLayout { rows: RollerRow[] }

/** The kit's standard wheel . The rows in order: the header's buttons, the text size, the glossary helper, the Macros. A row whose
 *  cells the app cannot fill is left out where it is drawn: no glossary, no help row; no registry, no Macros. */
export const ROLLER_STANDARD: RollerLayout = deepFreeze({
  rows: [
    { id: "buttons", cells: ["apps", "mode", "menu"] },
    { id: "size", cells: ["smaller", "percent", "larger"] },
    { id: "help", cells: ["explain", "count"] },
    { id: "macros", cells: SERVICES.macros.map((app) => ({ app })) },
  ],
});
/** the standard is shared by every app: frozen, so no app's code can change another's wheel */
function deepFreeze<T>(x: T): T {
  if (x && typeof x === "object") { for (const v of Object.values(x)) deepFreeze(v); Object.freeze(x); }
  return x;
}

/** What an app says of its wheel: only what differs from the standard.
 *  - `rows`: by a row's id, its cells (in place of the standard's), or false to leave the row out. An id the standard
 *    has not is a row of the app's own, put after the standard's in the order given here.
 *  - `order`: the rows' ids in the order wanted; a row not named keeps its place after those named. */
export interface RollerOverride { rows?: Record<string, RollerCell[] | false>; order?: string[] }

/** The Menu as an app may say it in defineApp (AppConfig.menu, beside useKeys and usePinned). */
export interface MenuLookConfig {
  /** the look a new reader sees: "flat" (the default) or "roller" */
  look?: MenuLook;
  /** the looks a reader may pick on the Widgets page; unsaid, both when the look is "roller", else "flat" only (so an
   *  app that says nothing offers no choice and draws exactly as before) */
  looks?: MenuLook[];
  /** the wheel's layout: the standard, with what differs */
  roller?: RollerOverride;
}

const ROW_ID = /^[a-z][a-z0-9-]{0,23}$/;
const APP_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MACRO_ID = /^[a-z][a-z0-9.-]{0,39}$/;
/** a row is at most this many cells wide: the header's corner has room for four 48 px cells on a phone */
export const MAX_COLS = 4;

/** how wide a cell is, in cells: Explain words' switch carries a word and takes two */
export const cellWidth = (c: RollerCell): number => (c === "explain" ? 2 : 1);
export const rowWidth = (r: RollerRow): number => r.cells.reduce((n, c) => n + cellWidth(c), 0);

/** What is wrong with a cell, or null. */
export function cellProblem(c: unknown): string | null {
  if (typeof c === "string") return (KIT_CELLS as readonly string[]).includes(c) ? null : `"${c}" is not a cell the kit draws (${KIT_CELLS.join(", ")})`;
  if (!c || typeof c !== "object") return `a cell is a kit cell's name, { app } or { macro }, not ${JSON.stringify(c)}`;
  const o = c as Record<string, unknown>;
  if ("app" in o) return typeof o.app === "string" && APP_ID.test(o.app) && Object.keys(o).length === 1 ? null : `{ app: ${JSON.stringify(o.app)} } is not an app id of the registry`;
  if ("macro" in o) {
    if (typeof o.macro !== "string" || !MACRO_ID.test(o.macro)) return `{ macro: ${JSON.stringify(o.macro)} } is not a macro id`;
    if (o.set !== undefined && (typeof o.set !== "string" || !o.set)) return `{ macro: "${o.macro}" }'s set is not a name`;
    return Object.keys(o).every((k) => k === "macro" || k === "set") ? null : `{ macro: "${o.macro}" } has a field it does not take`;
  }
  return `${JSON.stringify(c)} is neither { app } nor { macro }`;
}

/** The wheel's layout: the standard with the app's override. Throws on a cell, row id or order the kit does not take,
 *  so an app's mistake stops its check, never its readers' page. */
export function resolveRoller(over?: RollerOverride, base: RollerLayout = ROLLER_STANDARD): RollerLayout {
  const rows: RollerRow[] = base.rows.map((r) => ({ id: r.id, cells: [...r.cells] }));
  const said = over?.rows ?? {};
  for (const [id, cells] of Object.entries(said)) {
    if (!ROW_ID.test(id)) throw new Error(`menu.roller: "${id}" is not a row id (lower case, digits and dashes)`);
    const i = rows.findIndex((r) => r.id === id);
    if (cells === false) { if (i >= 0) rows.splice(i, 1); continue; }
    if (!Array.isArray(cells) || !cells.length) throw new Error(`menu.roller: row "${id}" needs its cells, or false to leave it out`);
    for (const c of cells) { const p = cellProblem(c); if (p) throw new Error(`menu.roller: row "${id}": ${p}`); }
    if (i >= 0) rows[i] = { id, cells: [...cells] }; else rows.push({ id, cells: [...cells] });
  }
  let out = rows;
  if (over?.order) {
    const seen = new Set<string>();
    for (const id of over.order) {
      if (!rows.some((r) => r.id === id)) throw new Error(`menu.roller: order names "${id}", which is not a row`);
      if (seen.has(id)) throw new Error(`menu.roller: order names "${id}" twice`);
      seen.add(id);
    }
    out = [...over.order.map((id) => rows.find((r) => r.id === id)!), ...rows.filter((r) => !seen.has(r.id))];
  }
  if (!out.length) throw new Error("menu.roller: no row is left");
  for (const r of out) {
    if (rowWidth(r) > MAX_COLS) throw new Error(`menu.roller: row "${r.id}" is ${rowWidth(r)} cells wide; ${MAX_COLS} at most`);
  }
  if (!out.some((r) => r.cells.includes("menu"))) throw new Error('menu.roller: no row has the "menu" cell, so the Menu could not be opened');
  return { rows: out };
}

/** The looks an app offers, and the one a new reader sees. */
export function looksOf(cfg: MenuLookConfig | undefined): { look: MenuLook; looks: MenuLook[] } {
  const look: MenuLook = cfg?.look === "roller" ? "roller" : "flat";
  const asked = cfg?.looks?.filter((l) => (LOOKS as readonly string[]).includes(l));
  const looks = asked?.length ? [...new Set(asked)] : look === "roller" ? ["roller", "flat"] as MenuLook[] : ["flat"] as MenuLook[];
  return { look: looks.includes(look) ? look : looks[0]!, looks };
}

/** The look drawn for this reader: their pick when the app offers it, else the app's. */
export function lookFor(cfg: MenuLookConfig | undefined, pick: unknown): MenuLook {
  const { look, looks } = looksOf(cfg);
  return typeof pick === "string" && (looks as string[]).includes(pick) ? (pick as MenuLook) : look;
}

/** The Menu's one definition, as the kit reads it from defineApp: its groups (the doors), its looks and its wheel. */
export interface MenuDefinition {
  groups: { id: string; title: string; pages: { href: string; title: string }[] }[];
  look: MenuLook; looks: MenuLook[];
  roller: RollerLayout;
}
export function menuDefinition(a: { doors?: { id: string; title: string; pages: { href: string; title: string }[] }[]; menu?: MenuLookConfig }): MenuDefinition {
  const { look, looks } = looksOf(a.menu);
  return {
    groups: (a.doors ?? []).map((d) => ({ id: d.id, title: d.title, pages: d.pages.map((p) => ({ href: p.href, title: p.title })) })),
    look, looks,
    roller: resolveRoller(a.menu?.roller),
  };
}

/** The columns a layout needs: its widest row, and three at least (the header's three buttons). */
export const colsOf = (l: RollerLayout): number => Math.max(3, ...l.rows.map(rowWidth));
