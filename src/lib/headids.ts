// The addresses of a Markdown document's headings. A heading has:
//   - the id written on it, `## Tiles {#tiles}`, where there is one: it is taken off the words, and is the only one. A
//     translation writes the same id, so one link works in every language;
//   - else the id the kit has always given (GitHub's way: marks dropped, "an app's bus" is 6502s-bus, a second "Why" is
//     why-1), so no link that works today stops working;
//   -, beside it, the id a site that keeps every letter gives (marks become one hyphen, "6502's bus" is 6502-s-bus,
//     a second "Why" is why-2), as a place of its own at the same heading. Where the first way leaves nothing, as in
//     Japanese, whose headings had no address at all, this one is the heading's id.
// An id is never given twice in a document: a heading's own comes before another's second. Plain, with no DOM.

/** an id written on a heading, at its end: `{#tiles}` */
export const WRITTEN = /\s*\{#([A-Za-z0-9][A-Za-z0-9_-]*)\}\s*$/;
export const kitSlug = (s: string): string => s.toLowerCase().replace(/[`*_]/g, "").replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");
export const letterSlug = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

export interface Head { level: number; text: string; said?: string }
export interface HeadId { id: string; also?: string }
/** the ids of a document's headings, in its order */
export function headIds(heads: readonly Head[]): HeadId[] {
  const count = (seen: Map<string, number>, s: string) => { const n = seen.get(s) ?? 0; seen.set(s, n + 1); return n; };
  const kit = new Map<string, number>(), letters = new Map<string, number>(), used = new Set(heads.flatMap((h) => (h.said ? [h.said] : [])));
  const first = heads.map((h) => {
    if (h.said) return h.said;
    const s = h.level <= 4 ? kitSlug(h.text) : "";
    if (!s || /^-+$/.test(s)) return "";
    let id = "";
    do { const n = count(kit, s); id = n ? `${s}-${n}` : s; } while (used.has(id));
    used.add(id);
    return id;
  });
  return heads.map((h, i) => {
    const id = first[i]!;
    if (h.said) return { id };
    const s = letterSlug(h.text), n = s ? count(letters, s) : 0, also = n ? `${s}-${n + 1}` : s;
    if (!also || also === id || used.has(also)) return { id };
    used.add(also);
    return id ? { id, also } : { id: also };
  });
}
