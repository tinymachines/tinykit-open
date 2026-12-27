// The line under a list read from the server a page at a time (lib/serverpage.ts): Previous, Page 7 of 445, Next, a
// jump to a page, and how many rows there are in all. components/Table puts it under a table given `server`; a list
// of records (ul.records) puts it under itself:
//
//   const p = useServerPage("/api/v1/slots?kind=eq");
//   <ul className="records">{p.rows.map(...)}</ul>
//   <Pages p={p} unit={["quake", "quakes"]} />
//
// Every button is 44px; the jump takes a number and goes on Enter or Go; a read that failed says why, with Try again.
import { useState } from "react";
import { lang, useCopy } from "../lib/copy";
import type { ServerPage } from "../lib/serverpage";

export function Pages({ p, unit }: { p: ServerPage<unknown>; unit?: [string, string] }) {
  const t = useCopy();
  const [to, setTo] = useState("");
  const nf = new Intl.NumberFormat(lang());
  const u = unit ?? [t("kit.paging.row"), t("kit.paging.rows")];
  const jump = () => { const n = Number(to); if (Number.isFinite(n) && n >= 1) { p.go(n); setTo(""); } };
  return (
    <nav className="controls pages" aria-label={t("kit.paging.label", { unit: u[1] })} aria-busy={p.busy || undefined}>
      <button type="button" className="btn quiet" disabled={p.page <= 1} onClick={() => p.go(p.page - 1)}>{t("kit.paging.previous")}</button>
      <span className="where" aria-live="polite">{t("kit.paging.of", { page: nf.format(p.page), pages: nf.format(p.pages) })}</span>
      <button type="button" className="btn quiet" disabled={p.page >= p.pages} onClick={() => p.go(p.page + 1)}>{t("kit.paging.next")}</button>
      {p.pages > 2 && (
        <span className="jump">
          <label>{t("kit.paging.jump")} <input type="number" inputMode="numeric" min={1} max={p.pages} value={to} onChange={(e) => setTo(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") jump(); }} /></label>
          <button type="button" className="btn quiet" onClick={jump} disabled={!to}>{t("kit.paging.go")}</button>
        </span>
      )}
      <span className="count">{p.read ? t("kit.paging.count", { n: nf.format(p.total), unit: p.total === 1 ? u[0] : u[1] }) : ""}</span>
      {p.error && <span className="note" role="alert">{t("kit.paging.failed", { why: p.error })} <button type="button" className="btn quiet" onClick={p.again}>{t("kit.paging.again")}</button></span>}
    </nav>
  );
}
