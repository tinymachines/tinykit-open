// A part of a page a reader opens: its name on a line, what it holds under it when opened. The browser's own details,
// so it opens by a press, by Enter and by Space, and a search in the page finds what is inside.
import type { ReactNode } from "react";

export function Fold({ label, open = false, children }: { label: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="fold" open={open || undefined}>
      <summary>{label}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
