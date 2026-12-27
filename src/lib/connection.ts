// The words for a live stream's state, the same on every page that follows one, shaped for components/HealthTag: a
// state and a word.
//   const c = connection(status, { what: "Stream" });   <HealthTag state={c.state}>{c.word}</HealthTag>
// `stale` is a stream that answers but has said nothing new for a while; its word is the app's.
import type { Health } from "../components/HealthTag";
import { t } from "./copy";

export type Connection = "connecting" | "live" | "stale" | "unreachable" | "offline";

// the words in the reader's language (kit.conn.*); `what` and `stale` given by the app are the app's
export function connection(status: Connection, { what, stale }: { what?: string; stale?: string } = {}): { state: Health; word: string } {
  switch (status) {
    case "live": return { state: "live", word: t("kit.conn.live") };
    case "stale": return { state: "warn", word: stale ?? t("kit.conn.stale") };
    case "unreachable": return { state: "fail", word: t("kit.conn.unreachable", { what: what ?? t("kit.conn.stream") }) };
    case "offline": return { state: "quiet", word: t("kit.conn.offline") };
    default: return { state: "quiet", word: t("kit.conn.connecting") };
  }
}
