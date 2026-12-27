// A callout: a short passage set apart from the page in a tone, info, warn or alert. The tone is never told by colour
// alone: each has its own glyph, its own border, and its word said first ("Note", "Warning", "Alert", in the reader's
// language), which a screen reader hears too. An alert is a role "note", not "alert": it is part of the page as it
// loads, not news that interrupts. A title is optional.
//
//   <Note tone="warn" title="Before you start">The gauge reads low in frost.</Note>
import type { ReactNode } from "react";
import { useCopy } from "../lib/copy";

const GLYPH = { info: "i", warn: "!", alert: "×" } as const;

export function Note({ tone = "info", title, children }: { tone?: "info" | "warn" | "alert"; title?: string; children: ReactNode }) {
  const t = useCopy();
  return (
    <aside className={`callout callout-${tone}`} role="note" data-k="note" data-tone={tone}>
      <span className="callout-glyph" aria-hidden="true">{GLYPH[tone]}</span>
      <div className="callout-words">
        <p className="callout-head"><b className="callout-tone">{t(`kit.note.${tone}`)}</b>{title ? <span className="callout-title">{title}</span> : null}</p>
        <div className="callout-text">{children}</div>
      </div>
    </aside>
  );
}
