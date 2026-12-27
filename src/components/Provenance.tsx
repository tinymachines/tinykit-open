// Where a page's numbers come from, at its foot: who measured them, on what licence, who organised them, the snapshot
// they were read from (its day, rows, size and a link to the file), the span they cover, the snapshot's sha256, and a
// line on what kind of numbers they are. Rendered from the data's own manifest, never typed by hand. id="provenance",
// so a SourceChip's href="#provenance" lands here. From an app's dex pages (src/components/Provenance.tsx); an app's
// ballot pages wrote their own "Where this comes from".
import { outsideHost, relFor } from "../lib/addressrule";
import { OutsideEnd } from "./OutsideEnd";

export function Provenance({ sources, licence, organizedBy, snapshot, span, sha256, note, title = "Where these numbers come from" }: {
  sources: string[];
  /** left out for numbers that are the app's own and carry none */
  licence?: string;
  organizedBy?: string;
  snapshot?: { date: string; rows?: number; bytes?: number; url?: string; unit?: [string, string] };
  span?: { start: string; end: string } | null;
  sha256?: string;
  /** what kind of numbers they are: "Measured data only: ..." */
  note?: string;
  title?: string;
}) {
  const s = snapshot, unit = s?.unit ?? ["row", "rows"];
  return (
    <section id="provenance" className="provenance" data-k="provenance">
      <h2>{title}</h2>
      <dl className="kv">
        <dt>Measured by</dt><dd>{sources.join(", ")}</dd>
        {licence ? <><dt>Licence</dt><dd>{licence}</dd></> : null}
        {organizedBy ? <><dt>Organised by</dt><dd>{organizedBy}</dd></> : null}
        {s ? <><dt>Snapshot</dt><dd>{s.date}{s.rows != null ? ` · ${s.rows.toLocaleString("en-US")} ${s.rows === 1 ? unit[0] : unit[1]}` : ""}{s.bytes != null ? ` · ${s.bytes.toLocaleString("en-US")} bytes` : ""}{s.url ? <> · <a className="standalone" href={s.url} rel={relFor(s.url)} data-outside={outsideHost(s.url) ?? undefined}>the file{outsideHost(s.url) ? <OutsideEnd host={outsideHost(s.url)!} /> : null}</a></> : null}</dd></> : null}
        {span?.start && span?.end ? <><dt>Span</dt><dd>{span.start.slice(0, 10)} to {span.end.slice(0, 10)}</dd></> : null}
        {sha256 ? <><dt>sha256</dt><dd className="sha" title={sha256}>{sha256}</dd></> : null}
      </dl>
      {note ? <p className="note">{note}{sha256 ? ` Build ${sha256.slice(0, 12)}.` : ""}</p> : null}
    </section>
  );
}
