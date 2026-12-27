// What ends a link that leaves this site: one arrow, which a screen reader is not given, and the words it is given in
// its place, "leaves this site for earthquake.usgs.gov". lib/pagerun's `outside` writes the same two for a table's
// cell; a chip, a band, a snapshot's file, a map point and a graph node draw theirs with this.
import { useCopy } from "../lib/copy";

export function OutsideEnd({ host }: { host: string }) {
  const t = useCopy();
  return <><span aria-hidden="true">{" \u2197"}</span><span className="sr-only">{` (${t("kit.link.outside", { host })})`}</span></>;
}
