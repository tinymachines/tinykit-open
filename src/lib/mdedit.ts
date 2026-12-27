// The Markdown editor's edits, as plain functions over the text and the selection, so a test can hold them: each
// returns the new text and the selection to put back. components/MarkdownEditor applies them through the browser's
// own editing (so Undo takes them back) where it can.

export interface Edit { text: string; start: number; end: number }

/** wrap the selection in `mark` (**bold**, _italic_, `code`); with nothing selected, a placeholder word, selected; a
 *  selection already wrapped is unwrapped */
export function wrap(text: string, start: number, end: number, mark: string, placeholder: string): Edit {
  const sel = text.slice(start, end);
  const before = text.slice(start - mark.length, start), after = text.slice(end, end + mark.length);
  if (sel && before === mark && after === mark) {
    return { text: text.slice(0, start - mark.length) + sel + text.slice(end + mark.length), start: start - mark.length, end: end - mark.length };
  }
  const inner = sel || placeholder;
  return { text: text.slice(0, start) + mark + inner + mark + text.slice(end), start: start + mark.length, end: start + mark.length + inner.length };
}

/** the start of the line `at` is on, and the end of the line `to` is on */
function lines(text: string, start: number, end: number): [number, number] {
  const a = text.lastIndexOf("\n", start - 1) + 1;
  const e = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  return [a, e < 0 ? text.length : e];
}

/** each line of the selection begun with `prefix` ("- ", "> ", "## "), or "1. ", "2. " for `numbered`; lines that all
 *  have it already lose it. A heading replaces another heading's #s. */
export function prefixLines(text: string, start: number, end: number, prefix: string, numbered = false): Edit {
  const [a, e] = lines(text, start, end);
  const block = text.slice(a, e).split("\n");
  const has = (l: string, i: number) => (numbered ? new RegExp(`^${i + 1}\\. `).test(l) : l.startsWith(prefix));
  const all = block.every((l, i) => has(l, i) || !l.trim());
  const out = block.map((l, i) => {
    if (!l.trim() && block.length > 1) return l;
    if (all) return numbered ? l.replace(/^\d+\. /, "") : l.slice(prefix.length);
    const bare = prefix.startsWith("#") ? l.replace(/^#{1,6} /, "") : l;
    return (numbered ? `${i + 1}. ` : prefix) + bare;
  }).join("\n");
  const t = text.slice(0, a) + out + text.slice(e);
  return { text: t, start: a, end: a + out.length };
}

/** a link: [selection](address), the address selected to type over; with no selection, [text](address) */
export function link(text: string, start: number, end: number, words: string, address = "https://"): Edit {
  const sel = text.slice(start, end) || words;
  const ins = `[${sel}](${address})`;
  const at = start + sel.length + 3;
  return { text: text.slice(0, start) + ins + text.slice(end), start: at, end: at + address.length };
}
