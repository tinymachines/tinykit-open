// A key-and-value sheet: a thing's facts, each a name and its value, with a unit and a link where there is one. Two
// columns even on a phone, the name left and the value right, so a sheet of ten facts is ten short lines, not ten
// cards. Given a second value (`b` on a row) or the two columns' heads (`a` and `b`), it compares two things: the
// name, then each thing's value under its head, still three narrow columns on a phone. A value with a link is a
// standalone link, 44 px tall (docs/buttons.md). A value is words or a number (a number in the reader's locale
// grouping); one that is missing is left empty, not shown as 0.
//
//   <Facts label="The pump" rows={[{ k: "Flow", v: 42, unit: "l/min" }, { k: "Made", v: "2019" }]} />
//   <Facts label="Two pumps" a="Old" b="New" rows={[{ k: "Flow", v: 42, b: 55, unit: "l/min" }]} />
import { onLink } from "../lib/router";

export interface Fact { k: string; v?: string | number | null; b?: string | number | null; unit?: string; href?: string }

const said = (x: string | number | null | undefined) => (x === null || x === undefined ? "" : typeof x === "number" ? x.toLocaleString() : x);

export function Facts({ rows, label, a, b }: {
  rows: { k: string; v?: string | number | null; b?: string | number | null; unit?: string; href?: string }[];
  /** what the sheet is about: its heading for a screen reader, and on the page */
  label?: string;
  /** the first value column's head, when it compares two things */
  a?: string;
  /** the second value column's head */
  b?: string;
}) {
  const two = a !== undefined || b !== undefined || rows.some((r) => r.b !== undefined && r.b !== null);
  const value = (r: Fact, x: string | number | null | undefined) => {
    const words = said(x), whole = words && r.unit ? `${words} ${r.unit}` : words;
    return r.href && whole ? <a className="standalone" href={r.href} onClick={r.href.startsWith("/") ? onLink : undefined}>{whole}</a> : whole;
  };
  if (!two) {
    return (
      <div className="facts" data-k="facts">
        {label ? <h3 className="facts-label">{label}</h3> : null}
        <dl aria-label={label}>
          {rows.map((r, i) => <div className="fact" key={`${r.k}-${i}`}><dt>{r.k}</dt><dd>{value(r, r.v)}</dd></div>)}
        </dl>
      </div>
    );
  }
  return (
    <div className="facts two" data-k="facts">
      <table aria-label={label}>
        {label ? <caption className="facts-label">{label}</caption> : null}
        <thead><tr><td /><th scope="col">{a ?? ""}</th><th scope="col">{b ?? ""}</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={`${r.k}-${i}`}><th scope="row">{r.k}</th><td>{value(r, r.v)}</td><td>{value(r, r.b)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
