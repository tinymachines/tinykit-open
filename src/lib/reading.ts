// Text for the reader (widgets/tc-reader): a heading, a kicker and plain paragraphs. `fromMarkdown` turns a Markdown
// file (an app's README, a guide) into one: the first heading is the title, lower headings and list items (with
// their wrapped lines) are paragraphs of their own, code blocks, tables and HTML are left out, inline marks are stripped.
export interface ReadingText { title: string; kicker?: string; paragraphs: string[] }

const clean = (s: string) => s.replace(/`([^`]*)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1")
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

export function fromMarkdown(md: string, kicker?: string): ReadingText {
  let title = "", fence = false, buf: string[] = [];
  const out: string[] = [];
  const flush = () => { if (buf.length) { const t = clean(buf.join(" ")); if (t) out.push(t); buf = []; } };
  for (const raw of md.replace(/\r/g, "").split("\n")) {
    const l = raw.trimEnd();
    if (/^\s*```/.test(l)) { flush(); fence = !fence; continue; }
    if (fence) continue;
    const h = /^(#+)\s+(.*)$/.exec(l);
    if (h) { flush(); if (!title && h[1].length === 1) title = clean(h[2]); else buf.push(h[2]); flush(); continue; }
    if (!l.trim()) { flush(); continue; }
    if (/^\s*[|<]/.test(l)) continue;
    const item = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(l);
    if (item) { flush(); buf.push(item[1]); continue; }   // an item is a paragraph; its wrapped lines join it
    buf.push(l.trim());
  }
  flush();
  return { title: title || "Untitled", kicker, paragraphs: out };
}
