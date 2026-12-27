// An event's kind as a badge: the kind's glyph in its colour, the word in ink, and a ring around the glyph for how
// severe (0 none, 1 to 3 a ring heavier each step, said in words to a screen reader). The kinds are the app's
// (defineApp `kinds`: a label, a glyph, a colour for light themes and one for dark, held to 3:1 by lib/kinds.ts on
// every theme the app offers), so the colour is never the only sign and never unreadable.
//
//   <KindBadge kind="quake" severity={2}>M6.1 Tonga</KindBadge>          in a table, a list, a heading
//   <KindBadge kind="quake" time="14:02" chip>M6.1 Tonga</KindBadge>     a pulse chip, on its own ground
//
// In a tc-ticker the same markup is drawn by the ticker's own styles (its items are copied into its shadow root, where
// a page's CSS cannot reach), so a chip reads the same in a ticker as on the page. A kind the app does not name shows
// its id with a dot in --ink2; `def` gives one inline ({ label, glyph, light, dark }), held to the same test.
import type { CSSProperties, ReactNode } from "react";
import { app } from "../app";
import { tc, useCopy } from "../lib/copy";
import { kindColor, type Kind } from "../lib/kinds";
import { current, useTheme } from "../lib/theme";

export function KindBadge({ kind, severity = 0, time, chip = false, small = false, def, children }: {
  kind: string;
  /** 0 to 3 */
  severity?: number;
  /** a clock time before the words (a pulse chip's) */
  time?: string;
  /** a chip: on its own ground with a rounded edge, for a ticker or a row of them */
  chip?: boolean;
  small?: boolean;
  /** a kind the app's config does not name, given here (the zoo's own) */
  def?: Kind;
  /** the words after the glyph; left out, the kind's name */
  children?: ReactNode;
}) {
  const t = useCopy();
  useTheme();
  const k = def ?? app().kinds?.[kind];
  const name = k ? tc(`app.kinds.${kind}`, k.label) : kind;
  const sev = Math.max(0, Math.min(3, Math.round(severity)));
  const color = def ? kindColor(def, current()) : `var(--kind-${kind}, var(--ink2))`;
  const said = [children ? name : "", sev ? t("kit.kinds.severity", { n: sev }) : ""].filter(Boolean).join(", ");
  return (
    <span className={`kind-badge${chip ? " kind-chip" : ""}${small ? " small" : ""}`} data-kind={kind} data-sev={sev || undefined}
      title={said ? `${name}${sev ? `, ${t("kit.kinds.severity", { n: sev })}` : ""}` : name} style={{ "--k": color } as CSSProperties}>
      <span className="glyph" aria-hidden="true">{k?.glyph ?? "•"}</span>
      {time ? <time>{time}</time> : null}
      <span className="word">{children ?? name}</span>
      {said ? <span className="kit-sr">{`, ${said}`}</span> : null}
    </span>
  );
}
