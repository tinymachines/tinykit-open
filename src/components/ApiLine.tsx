// The line the kit draws for an api source of a page file while it is not simply answered (lib/pageapi.ts): reading,
// slow, failed with Try again, limited with the seconds until it is asked again. Answered, it draws nothing. A
// compiled page puts one above the first block that reads the source, so no page writes these states itself and every
// page says them the same way.
//
// Try again keeps the reader's place. The button goes when it is pressed, and focus went to the top of the page with
// it; now the line itself takes the focus and stays, unseen, until the reader moves on. And a countdown is said to a
// screen reader once, not every second. Once the read that was asked again works, the focus goes to the page's
// heading (its h1, or the first heading of the part the line stands in where there is none). It was left on a line
// that was no longer shown, so a keyboard rested on nothing that could be seen. While the read waits or fails, the
// line keeps it as before. A members-only source (`members`) that answers 401, or that nobody signed in may ask, is
// the sign-in notice in the line's place; one that answers 403 says the reader's account may not see it. Neither has
// Try again.
import { useEffect, useRef, useState, type FocusEvent } from "react";
import { useCopy } from "../lib/copy";
import { noRows, refused, type ApiRead } from "../lib/pageapi";

export function ApiLine({ read, what, empty = false, lists, members }: { read: ApiRead;
  /** a 403 says the source is not open to this reader, with no Try again */
  members?: boolean | { what?: string; why?: string };
  /** the lists the page reads inside this source, by their pointers: when none of them holds a row the
   *  line says so, where the page has no words of its own for it */
  lists?: readonly string[];
  /** what is being read, in the page's own words ("the roster"); "the page's data" when left out */
  what?: string;
  /** say so when the answer's list holds no rows: where no block that reads it has words of its own for
   *  that, so the page is never left blank */
  empty?: boolean }) {
  const t = useCopy();
  const w = what || t("kit.source.what"), line = useRef<HTMLParagraphElement>(null), [held, setHeld] = useState(false);
  const place = { ...(held ? { tabIndex: -1 } : {}), onFocus: () => setHeld(true), onBlur: (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false); } };
  // a read made on a timer may take the line away while the reader is on its button: the place is kept too
  const part = useRef<Element | null>(null);
  useEffect(() => {
    if (line.current) part.current = line.current.closest("section, article, [role=region], main");
    if (!held) return;
    if (read.state === "answered") { setHeld(false); toHeading(part.current); return; }   // read: the heading, never a hidden line
    if (document.activeElement === document.body) line.current?.focus({ preventScroll: true });
  }, [held, read.state]);
  if (read.state === "waiting" || read.state === "off") return null;   // nothing is asked, and the source it waits on has its own line
  if (read.state === "answered") return (empty && read.empty) || (lists && noRows(read, lists)) ? <p ref={line} {...place} className="note api-line" role="status" data-read="empty">{t("kit.source.empty", { what: w })}</p>
    : null;
  if (read.state === "reading") return <p ref={line} {...place} className="note busy-line api-line" role="status" data-read="reading">{t("kit.source.reading", { what: w })}</p>;
  if (read.state === "slow") return <p ref={line} {...place} className="note busy-line api-line" role="status" data-read="slow">{t("kit.source.slow", { what: w })}</p>;
  if (read.state === "limited") {
    const said = (n: number) => t(read.has ? "kit.source.limitedOld" : "kit.source.limited", { what: w, n });
    return <p ref={line} {...place} className="note api-line" role="status" data-read="limited"><span aria-hidden="true">{said(read.retryIn)}</span><span className="sr-only">{said(read.retryOf ?? read.retryIn)}</span></p>;
  }
  if (members && refused(read)) return <p ref={line} className="offline api-line" role="alert" data-read="refused">{t("kit.source.refused", { what: w })}</p>;
  const why = read.why?.code === "status" ? t(read.why.status === 404 ? "kit.source.why.notFound" : "kit.source.why.status", { status: read.why.status ?? 0 }) : t(`kit.source.why.${read.why?.code ?? "network"}`);
  return (
    <p ref={line} {...place} className="offline api-line" role="alert" data-read="failed" data-why={read.why?.code}>
      {t(read.has ? "kit.source.failedOld" : "kit.source.failed", { what: w, why })}{" "}
      {/* an address that cannot be asked cannot be asked again: the button would do nothing */}
      {read.why?.code === "address" ? null : <button type="button" className="btn quiet" data-k="read-again" onClick={() => { const l = line.current; if (l) { l.tabIndex = -1; l.focus({ preventScroll: true }); setHeld(true); } read.again(); }}>{t("kit.source.again")}</button>}
    </p>
  );
}

/** the focus to the page's heading: its h1, else the first heading of the part the line stood in; one that is shown */
function toHeading(part: Element | null) {
  const shown = (e: Element | null | undefined): e is HTMLElement => e instanceof HTMLElement && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest(".sr-only, [hidden], [aria-hidden=true]");
  const main = part?.closest("main") ?? document.querySelector("main");
  const h = [...(main?.querySelectorAll("h1") ?? [])].find(shown) ?? [...(part?.querySelectorAll("h1, h2, h3, h4, h5, h6") ?? [])].find(shown);
  if (!h) return;
  if (!h.hasAttribute("tabindex")) h.tabIndex = -1;
  h.focus();
}
