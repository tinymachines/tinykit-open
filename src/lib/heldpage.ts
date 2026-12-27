// A list the page holds whole, shown a page at a time and in an order, with the page and the order kept wherever the
// page keeps them (the address, as a rule): the shape lib/serverpage.ts reads from a server, worked out here from the
// rows in hand. components/Table takes it as `server`, so its column heads become sort buttons and components/Pages
// is the line under it (Previous, Page 2 of 4, Next, the count), with nothing read from anywhere.
//
//   const page = parsePage(search.get("page")), sort = search.get("sort") ?? "-time";
//   const held = heldPage(rows, { per: 10, page, sort,
//     onPage: (n) => navigate(withQuery({ page: n === 1 ? null : n }), { scroll: false }),
//     onSort: (s) => navigate(withQuery({ sort: s === "-time" ? null : s, page: null }), { scroll: false }) });
//   <Table server={held} rowKey={(r) => r.id} cols={[{ key: "time", head: "When", sort: true, cell: ... }]} />
//
// The app language's compiled pages use it for a table whose paging and sort are state (lib/pagerun.ts).
import { lang } from "./copy";
import { pagesOf, parseSort, sortParam, type ServerPage } from "./serverpage";

/** less than 0, 0 or more: numbers by size, words in the reader's language */
function byValue(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), lang(), { numeric: true });
}

export function heldPage<T>(rows: T[], from: {
  per?: number;
  /** the page asked for, from 1; one past the end is the last page */
  page: number;
  /** the order asked for: "-mag" is mag, high to low; "mag" low to high; "" the rows' own order */
  sort: string;
  onPage: (page: number) => void;
  /** a column's head pressed: the order to keep ("mag", then "-mag" on the same head again) */
  onSort: (sort: string) => void;
  /** a row's value under a sort key; the row's own field of that name when left out */
  value?: (row: T, key: string) => unknown;
}): ServerPage<T> {
  const { per = 25, page, sort, onPage, onSort, value } = from;
  const { sort: key, dir } = parseSort(sort);
  const read = value ?? ((r: T, k: string) => (r != null && typeof r === "object" && Object.prototype.hasOwnProperty.call(r, k) ? (r as Record<string, unknown>)[k] : undefined));
  const ordered = key
    ? rows.map((r, i) => [r, i] as const).sort((a, b) => {
      const x = read(a[0], key), y = read(b[0], key);
      if (x == null || y == null) return x == null && y == null ? a[1] - b[1] : x == null ? 1 : -1;   // nothing is last, whichever way the order runs
      const c = byValue(x, y);
      return (dir === "desc" ? -c : c) || a[1] - b[1];
    }).map((x) => x[0])
    : rows;
  const size = Math.max(1, Math.floor(per)), pages = pagesOf(rows.length, size), at = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return {
    rows: ordered.slice((at - 1) * size, at * size), total: rows.length, pages, page: at, per: size, sort: key, dir, busy: false, error: null, read: true,
    go: (n: number) => { const to = Math.min(Math.max(1, Math.round(n)), pages); if (to !== at) onPage(to); },
    sortBy: (k: string) => onSort(sortParam(k, k === key && dir === "asc" ? "desc" : "asc")),
    again: () => {},
    holding: (is) => { const i = ordered.findIndex(is); return i < 0 ? null : heldPage(rows, { ...from, page: Math.floor(i / size) + 1 }); },
  };
}
