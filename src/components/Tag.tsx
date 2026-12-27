// A word in a small box with a tone: a note's kind, a mail's intent, a label's state. The shape of StatusTag and
// HealthTag (a bar of the tone at the left, the word in ink on the panels), with the tone one of the validated chart
// series or the tint, so a theme reaches it and the word is always ink on the panels (7:1 by the theme checks): the
// tone is never the only sign, the word says it. Not a chip: a tag cannot be pressed. From an app's .tag, an app's
// .chip and an app's span.tag.
import type { ReactNode } from "react";

export type Tone = "blue" | "ochre" | "teal" | "grey" | "deep" | "tint";

export function Tag({ tone = "grey", small = false, title, children }: { tone?: Tone; small?: boolean; title?: string; children: ReactNode }) {
  return <span className={`tag tone ${tone}${small ? " small" : ""}`} title={title}>{children}</span>;
}
