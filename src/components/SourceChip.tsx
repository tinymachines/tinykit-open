// A source chip: a number's source, right beside the number, so where it came from is said where it is read and not
// only in the source line at the page's end (the chip links there). From an app widget zoo by way of an app's dex
// pages. The ▤ glyph is decorative and lives in the CSS (.src-chip::before); the words carry the meaning. A licence,
// when given, shows in its short form (lib/licence shortLicence) and whole as the tooltip; pass the source's own
// text, never one typed by hand. On a phone the chip takes its own line.
//
//   <p className="headline"><span className="n">{n}</span> slots <SourceChip source="NOAA SPC" licence={m.licence_basis} href="#provenance" /></p>
import { ago } from "../lib/ago";
import { shortLicence } from "../lib/licence";
import { outsideHost, relFor } from "../lib/addressrule";
import { OutsideEnd } from "./OutsideEnd";

export function SourceChip({ source, licence, href, at }: {
  /** who measured it, or where it was read */
  source: string;
  /** the licence as the source states it; shown short, whole on hover */
  licence?: string;
  /** where the page says more (its provenance block or source line); without one the chip is plain text */
  href?: string;
  /** when it was read: an ISO time ("read 3 hours ago") or a day, YYYY-MM-DD ("read on Nov 4, 2026");, from
   * an app's own chip */
  at?: string | null;
}) {
  const short = licence ? shortLicence(licence) : "";
  const when = at ? (at.length > 10 ? ago(at) : `on ${new Date(at + "T12:00:00Z").toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`) : null;
  const body = <>{source}{short && <small>{short}</small>}{when ? <small>read {when}</small> : null}</>;
  const out = outsideHost(href);
  return href
    ? <a className="src-chip" href={href} rel={relFor(href)} data-outside={out ?? undefined} title={licence}>{body}{out ? <OutsideEnd host={out} /> : null}</a>
    : <span className="src-chip" title={licence}>{body}</span>;
}
