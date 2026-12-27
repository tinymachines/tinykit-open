// A fault in a page file (the app language v0): the file, the line, what is wrong and, where the page named
// something the language does not have, what it does have. `kit gen` prints it as "file:line: words".
export class PageFault extends Error {
  constructor(public file: string, public line: number, public what: string) { super(`${file}:${line}: ${what}`); }
}
/** "a, b or c" for a list of what is allowed */
export const allowed = (names: readonly string[]) => (names.length ? names.join(", ") : "nothing");
