// A page's words with their values put in (the app language v0, docs/app-language.md): the one way a pattern is
// filled, for lib/pagerun's words() and lib/pagehead. In a pattern "{0}" or "{id}" is a slot, and "{{" and "}}" are the
// braces themselves, so words that happen to read "{0}" are never taken for one (QA-4: "Write {{0}} to show {0}"
// showed the value twice). One pass over the pattern: a value that itself reads "{1}" is left as it is, never filled
// again (QA-4: a translated string filled its slots twice). Plain, with no DOM and no React.
const PART = /\{\{|\}\}|\{(\w+)\}/g;

/** `pattern` with each slot's value from `vars`; a slot `vars` lacks is left as written */
export function fill(pattern: string, vars?: Readonly<Record<string, string | number>>): string {
  return pattern.replace(PART, (m, k: string | undefined) => (m === "{{" ? "{" : m === "}}" ? "}" : vars && k !== undefined && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m));
}
/** words written so `fill` gives them back as they are: each brace of their own doubled */
export const literal = (words: string): string => words.replace(/[{}]/g, (c) => c + c);
/** the slots a pattern has, in order of their names: "0,1" or "id" */
export const slotsOf = (pattern: string): string => [...new Set([...pattern.matchAll(PART)].map((m) => m[1]).filter((k): k is string => k !== undefined))].sort().join(",");
