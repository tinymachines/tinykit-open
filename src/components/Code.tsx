// Words set as they are written, in the code face: a command, a file's lines, a value as JSON. It wraps and never
// scrolls sideways (pre.code), and what is in it is words: nothing in it is markup.
import type { ReactNode } from "react";

export function Code({ children, label }: { children: ReactNode; label?: string }) {
  return <pre className="code" aria-label={label}>{children}</pre>;
}
