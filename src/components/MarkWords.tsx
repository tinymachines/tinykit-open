// Free text with every place one of several words is found marked (lib/typeahead wordRanges: case and accents
// ignored, the text's own letters kept), in the transcript's hit style (mark.tr-hit: bold and underlined, the
// system's Mark colours in forced colours). For a search's snippets, where every word must be there but in any order.
// From an app's channel search.
//   <MarkWords text={hit.snippet} words={q.split(/\s+/)} />
import { useMemo } from "react";
import { wordRanges } from "../lib/typeahead";

export function MarkWords({ text, words, className = "tr-hit" }: { text: string; words: string[]; className?: string }) {
  const key = words.join("\u0000");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const spans = useMemo(() => wordRanges(text, words), [text, key]);
  if (!spans.length) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let pos = 0;
  for (const [a, b] of spans) {
    if (a > pos) out.push(text.slice(pos, a));
    out.push(<mark key={a} className={className}>{text.slice(a, b)}</mark>);
    pos = b;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return <>{out}</>;
}
