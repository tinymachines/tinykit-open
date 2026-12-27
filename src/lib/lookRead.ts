// tc-look's words in levels: the widget's one string is the facing sentence, then "In view: " (kit.w.look.inView) and
// the labels the page gave it, joined by ", ", and a label may hold commas of its own. So the list is read back by
// matching the page's labels in order, the longest first; each is a row, its name (up to its first ", ") and the rest
// kept together. A list that does not match comes back whole as `raw`. The ReadPanel draws the parts.
import { t } from "./copy";

export interface ReadParts { head: string; key: string; rows: [string, string][]; raw: string }

export function lookReadParts(words: string, labels: string[]): ReadParts {
  const MARK = "\u0001", [pre, post = ""] = t("kit.w.look.inView", { list: MARK }).split(MARK);
  const at = pre ? words.indexOf(` ${pre.trim()}`) : -1;
  if (at < 0) return { head: words, key: "", rows: [], raw: "" };
  const head = words.slice(0, at).trim(), key = pre.replace(/[:\s]+$/, "");
  let list = words.slice(at + 1 + pre.trim().length).trim();
  if (post.trim() && list.endsWith(post.trim())) list = list.slice(0, -post.trim().length);
  const known = [...new Set(labels)].filter(Boolean).sort((a, b) => b.length - a.length), rows: [string, string][] = [];
  for (let i = 0; i < list.length;) {
    const hit = known.find((l) => list.startsWith(l, i));
    if (!hit) return { head, key, rows: [], raw: list };
    const cut = hit.indexOf(", ");
    rows.push(cut < 0 ? [hit, ""] : [hit.slice(0, cut), hit.slice(cut + 2)]);
    i += hit.length;
    if (list.startsWith(", ", i)) i += 2;
  }
  return { head, key, rows, raw: "" };
}
