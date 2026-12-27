// A health tag: how something is doing, in a word and a glyph, so colour is never the only signal. live: as it should
// be. warn: answering, but something is off. fail: down, or a test failed. quiet: a fact with no verdict. From an
// app's Tag, where it says whether the Geiger box answers, its logger runs and its health tests pass; beside
// components/StatusTag, which says what kind of thing is on screen, and with the same look (the kit's .tag). The
// words are the app's: say what is true ("logger running"), not only "OK". Read-only: a thing to press is a button.
//
//   <HealthTag state={h.healthy ? "live" : "warn"} title="the daemon's own verdict">{h.healthy ? "healthy" : "not healthy"}</HealthTag>
export type Health = "live" | "warn" | "fail" | "quiet";

const GLYPH: Record<Health, string> = { live: "●", warn: "▲", fail: "✕", quiet: "○" };
const WORD: Record<Health, string> = { live: "Working", warn: "Needs a look", fail: "Not working", quiet: "No verdict" };

export function HealthTag({ state, children, title, small }: {
  state: Health;
  /** what is true, in the app's words; the state's own word when left out */
  children?: React.ReactNode;
  /** more on hover, such as who gave the verdict */
  title?: string;
  /** the compact size, for a table cell or a heading */
  small?: boolean;
}) {
  return (
    <span className={`tag health ${state}${small ? " small" : ""}`} title={title}>
      <span aria-hidden="true">{GLYPH[state]}</span>{children ?? WORD[state]}
    </span>
  );
}
