// Which commits need no deploy. `kit live` holds the API to the live commit when every file changed past it is of a
// kind that never reaches the built site or the API: the docs, deploy/ (the nginx templates and unit files, applied
// to the host by hand, never by `kit deploy`), and the check's own code (scripts/check-*.ts). `kit deploy` is
// unchanged: it always deploys HEAD.
const KINDS: [string, (f: string) => boolean][] = [
  [".md files", (f) => f.endsWith(".md")],
  ["deploy/", (f) => f.startsWith("deploy/")],
  ["the check's own scripts", (f) => /^scripts\/check-[^/]+\.ts$/.test(f)],
];

/** The kinds of file changed, in words, when none of them ships; null when any file does (or none changed). */
export function shipsNothing(files: string[]): string | null {
  if (!files.length) return null;
  const seen = new Set<string>();
  for (const f of files) {
    const kind = KINDS.find(([, is]) => is(f));
    if (!kind) return null;
    seen.add(kind[0]);
  }
  const names = KINDS.map(([n]) => n).filter((n) => seen.has(n));
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The changed files as the app's folder sees them: git names them from the repository's top, so
 *  an app in site/ saw site/scripts/check-site.ts, which is no check script by the kinds above, and was never excused.
 *  `prefix` is the app's folder from the top ("site/", or "" at the top, `git rev-parse --show-prefix`); a file inside
 *  it is read from there. A file outside it keeps its whole path: it may still ship (an API that imports the
 *  repository's own package), so it is held to the kinds as it is. */
export function inApp(files: string[], prefix: string): string[] {
  const p = prefix && !prefix.endsWith("/") ? `${prefix}/` : prefix;
  return p ? files.map((f) => (f.startsWith(p) ? f.slice(p.length) : f)) : files;
}

