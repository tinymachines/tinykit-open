// When the data on a page was read, for a page over an API: "Read 3 minutes ago.", the exact time in the <time>. When
// a later read failed and the page still shows the earlier one, it says so as an alert: "Showing what was read 12
// minutes ago; the latest read failed: <why>." Nothing until there is a time. From an app's own; `failed` for an app.
import { ago } from "../lib/ago";
import { useCopy } from "../lib/copy";

export function Fetched({ at, failed }: { at: string | null | undefined; failed?: Error | string | null }) {
  const t = useCopy();
  if (!at) return null;
  const when = <time dateTime={at} title={new Date(at).toLocaleString()}>{ago(at)}</time>;
  if (failed) return <p className="offline fetched" role="alert">{t("kit.wait.staleBefore")}{when}{t("kit.wait.staleAfter", { why: why(failed) })}</p>;
  return <p className="note fetched">{t("kit.wait.readBefore")}{when}{t("kit.wait.readAfter")}</p>;
}

const why = (err: Error | string) => (typeof err === "string" ? err : err.message).replace(/\.$/, "");
