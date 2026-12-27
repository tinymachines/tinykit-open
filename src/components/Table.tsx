// A data table over rows the page already holds: the kit's table.data in a .scroll, a page of rows at a time (Show
// more, All), numbers right-aligned, long text that may break. On a phone every row is a card: the first column is
// its title and every other cell is a line labelled by its column (data-k, read by base.css), so a table of seven
// columns never folds every cell to a letter a line. The same markup at every width; CSS does the turning. With
// cards="always" every row is a card at every width, in a grid of as many columns as fit: for a table of many columns
// that would scroll sideways on a desktop, or whose rows read better as records than as a grid of cells.
//
//   <Table cols={[
//       { key: "site", head: "Site", cell: (r) => <a href={...}>{r.site}</a> },
//       { key: "requests", head: "Requests", num: true, cell: (r) => n(r.requests) },
//       { key: "path", head: "Path", wrap: true, cell: (r) => r.path },
//     ]} rows={rows} rowKey={(r) => r.site} page={25} unit={["site", "sites"]} />
//
// `usePaged` (lib/paged.ts) and `Paging` are the paging on their own, for a list of records (ul.records) that grows the same way.
//
// A list too long to hold is read a page at a time from the server: give the table `server` (lib/serverpage.ts
// useServerPage) in place of `rows`. A column with `sort` then has its head as a button (aria-sort says the order),
// and the line under the table is components/Pages: Previous, Page 7 of 445, Next, a jump to a page, the count. The
// page and the sort are kept in the address.
//
//   const p = useServerPage("/api/v1/slots?kind=eq", { sort: "-time" });
//   <Table server={p} rowKey={(r) => r.id} unit={["quake", "quakes"]} cols={[
//       { key: "time", head: "When", sort: true, cell: (r) => r.time },
//       { key: "mag", head: "Magnitude", num: true, sort: true, cell: (r) => r.mag }]} />
import { useEffect, useRef, type ReactNode } from "react";
import { useCopy } from "../lib/copy";
import { usePaged, type Paged } from "../lib/paged";
import { useRowLanding, useRowPlace } from "../lib/rowplace";
import type { ServerPage } from "../lib/serverpage";
import { Pages } from "./Pages";

export interface Column<T> {
  /** unique in the table; the card's label for the cell when `head` is not plain text and `label` is not given */
  key: string;
  /** the header cell */
  head: ReactNode;
  /** the cell for one row */
  cell: (row: T, i: number) => ReactNode;
  /** a number: right-aligned, tabular, never wrapped */
  num?: boolean;
  /** long text (a path, an agent string): may break anywhere, and the column keeps 14em */
  wrap?: boolean;
  /** the label on a card; default: `head` when it is a string, else `key` */
  label?: string;
  /** leads the card (bold, no label); default: the first column */
  lead?: boolean;
  /** with `server`: the head is a sort button; true sorts by `key`, a string by that key of the server's */
  sort?: boolean | string;
}

/** The line under a paged list: how many of how many, Show N more, All. Nothing when the whole list fits one page. */
export function Paging({ p, unit = ["row", "rows"] }: { p: Paged<unknown>; unit?: [string, string] }) {
  if (p.total <= p.page) return null;
  const name = (k: number) => (k === 1 ? unit[0] : unit[1]);
  return (
    <p className="controls paging" role="navigation" aria-label={`More ${unit[1]}`}>
      <span>{p.left ? `${p.shown.length} of ${p.total} ${name(p.total)}.` : `All ${p.total} ${name(p.total)}.`}</span>
      {p.left > 0 && <button type="button" className="btn quiet" onClick={p.more}>Show {Math.min(p.left, p.page)} more</button>}
      {p.left > p.page && <button type="button" className="btn quiet" onClick={p.all}>All {p.total}</button>}
    </p>
  );
}

function cls(c: Column<unknown>, lead: boolean) {
  const out = [];
  if (c.num) out.push("num");
  if (c.wrap) out.push("wrap");
  if (lead) out.push("lead");
  return out.length ? out.join(" ") : undefined;
}

export function Table<T>({ cols, rows: held, server: asked, rowKey, rowId, rowClass, page = 25, caption, captionHidden = false, empty = "Nothing to show.", cards = true, className, unit }: {
  cols: Column<T>[];
  /** the rows, held whole by the page; or `server` */
  rows?: T[];
  /** a list read from the server a page at a time (lib/serverpage.ts useServerPage) */
  server?: ServerPage<T>;
  rowKey: (row: T, i: number) => string;
  /** a row's own address: its id, so a link to #split opens the table at that row (lib/rowplace), on the
   *  page of the list it is on. Rows that share an id: the first has it. None for a row that gives none */
  rowId?: (row: T) => string | undefined;
  /** a class for a row of its own */
  rowClass?: (row: T, i: number) => string | undefined;
  /** rows a page; 0 shows every row */
  page?: number;
  caption?: ReactNode;
  /** the caption names the table to a screen reader and is not drawn: where the heading above says the same */
  captionHidden?: boolean;
  /** said in place of the table when there are no rows */
  empty?: ReactNode;
  /** a card a row on a phone (default); "always" a card a row at every width, in a grid; false keeps the table and scrolls it sideways */
  cards?: boolean | "always";
  className?: string;
  /** what one row is, singular and plural, for the paging line: ["site", "sites"] */
  unit?: [string, string];
}) {
  const t = useCopy();
  const place = useRowPlace(!!rowId), body = useRef<HTMLTableSectionElement>(null);
  const isIt = (r: T) => !!place.id && rowId?.(r) === place.id;
  // the page the named row is on, while the address names it; a press that goes elsewhere in the list leaves the row
  const found = place.id ? asked?.holding?.(isIt) ?? null : null;
  const server = found ? { ...found, go: (n: number) => { place.leave(); (n === asked!.page ? asked! : found).go(n); }, sortBy: (k: string) => { place.leave(); found.sortBy(k); } } : asked;
  const rows = server ? server.rows : held ?? [];
  const p = usePaged(rows, server ? Math.max(1, rows.length) : page > 0 ? page : Math.max(1, rows.length), (r) => rowKey(r, 0));
  // A table that shows every row it is given (page 0, or a server's page) shows them, however many there were at first.
  // The paging keeps its place in a list that grows at its end, and "every row" was held as the first count: a table
  // opened on a filter and then cleared showed 2 of 10 with no button to show the rest (QA-4 found it in a page the app
  // language compiled; a hand-written page had the same).
  const shown = server || page <= 0 ? rows : p.shown;
  const there = shown.some(isIt), below = !there && !server && rows.some(isIt), all = p.all;
  // a row under Show more: the whole list is shown, once
  useEffect(() => { if (below) all(); }, [below]);   // eslint-disable-line react-hooks/exhaustive-deps
  useRowLanding(body, place, there);
  const ids = new Set<string>(), idOf = (r: T) => { const id = rowId?.(r); if (!id || ids.has(id)) return undefined; ids.add(id); return id; };
  if (server && !server.read && !server.error) return <p className="note busy-line" role="status">{t("kit.paging.reading")}</p>;
  if (!rows.length && !(server && server.total > 0)) return <>{<p className="note">{empty}</p>}{server?.error ? <Pages p={server as ServerPage<unknown>} unit={unit} /> : null}</>;
  const lead = cols.find((c) => c.lead) ?? cols[0];
  const label = (c: Column<T>) => c.label ?? (typeof c.head === "string" ? c.head : c.key);
  const head = (c: Column<T>) => {
    if (!server || !c.sort) return <th key={c.key} scope="col" className={cls(c as Column<unknown>, false)}>{c.head}</th>;
    const k = typeof c.sort === "string" ? c.sort : c.key;
    const on = server.sort === k;
    return (
      <th key={c.key} scope="col" className={cls(c as Column<unknown>, false)} aria-sort={on ? (server.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className="sorter" onClick={() => server.sortBy(k)}
          aria-label={typeof c.head === "string" ? undefined : label(c)}
          title={t(on ? (server.dir === "asc" ? "kit.paging.sortedUp" : "kit.paging.sortedDown") : "kit.paging.sortBy", { col: label(c) })}>
          {c.head}<span className="arrow" aria-hidden="true">{on ? (server.dir === "asc" ? "▲" : "▼") : "↕"}</span>
        </button>
      </th>
    );
  };
  // on cards (a phone, or cards="always") the heads are hidden: the same sort as a choice above the cards
  const sortable = server ? cols.filter((c) => c.sort) : [];
  const keyOf = (c: Column<T>) => (typeof c.sort === "string" ? c.sort : c.key);
  return (
    <>
      {server && sortable.length > 0 && cards ? (
        <p className={`controls sort-cards${cards === "always" ? " always" : ""}`}>
          <label>{t("kit.paging.sortLabel")} <select value={server.sort} onChange={(e) => server.sortBy(e.target.value)}>
            {sortable.some((c) => keyOf(c) === server.sort) ? null : <option value={server.sort}>{t("kit.paging.ownOrder")}</option>}
            {sortable.map((c) => <option key={c.key} value={keyOf(c)}>{label(c)}</option>)}
          </select></label>
          {server.sort ? <button type="button" className="btn quiet" onClick={() => server.sortBy(server.sort)}>{t(server.dir === "asc" ? "kit.paging.lowFirst" : "kit.paging.highFirst")}</button> : null}
        </p>
      ) : null}
      <div className="scroll">
        <table className={`data${cards ? " cards" : ""}${cards === "always" ? " always" : ""}${className ? ` ${className}` : ""}`} aria-busy={server?.busy || undefined}>
          {caption ? <caption className={captionHidden ? "sr-only" : undefined}>{caption}</caption> : null}
          <thead><tr>{cols.map(head)}</tr></thead>
          <tbody ref={body}>
            {shown.map((r, i) => (
              <tr key={rowKey(r, i)} id={idOf(r)} aria-current={isIt(r) ? "location" : undefined} className={rowClass?.(r, i)}>
                {cols.map((c) => <td key={c.key} className={cls(c as Column<unknown>, c === lead)} data-k={c === lead ? undefined : label(c)}>{c.cell(r, i)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {server ? <Pages p={server as ServerPage<unknown>} unit={unit} /> : page > 0 ? <Paging p={p} unit={unit} /> : null}
    </>
  );
}
