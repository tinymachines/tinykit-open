// `bun audit` in kit check: a measurement, never a gate. The check prints one count line, and a NOTE
// for a high or critical finding in a package the app names in `dependencies` (what ships to the browser, like events'
// maplibre-gl), so one like that is seen on the next check, not on a sweep. Build-time findings (devDependencies and
// what they pull in) are counted and left to `bun audit fix`.

export type Advisory = { severity: string; title: string; url: string; vulnerable_versions?: string };
const ORDER = ["critical", "high", "moderate", "low"] as const;

/** The count line and the notes, from `bun audit --json` and the app's package.json `dependencies`. */
export function auditSummary(report: Record<string, Advisory[]>, deps: Record<string, string> = {}): { line: string; notes: string[] } {
  const count: Record<string, number> = {};
  const notes: string[] = [];
  let total = 0;
  for (const [pkg, list] of Object.entries(report)) {
    if (!Array.isArray(list)) continue;
    for (const a of list) {
      total++;
      count[a.severity] = (count[a.severity] ?? 0) + 1;
      if ((a.severity === "critical" || a.severity === "high") && pkg in deps)
        notes.push(`NOTE ${pkg} ${deps[pkg]} ships to the browser and has a ${a.severity} advisory: ${a.title} (${a.url})`);
    }
  }
  if (!total) return { line: "bun audit: no known advisories", notes };
  const parts = ORDER.filter((s) => count[s]).map((s) => `${count[s]} ${s}`);
  const other = Object.keys(count).filter((s) => !(ORDER as readonly string[]).includes(s)).map((s) => `${count[s]} ${s}`);
  return { line: `bun audit: ${total} finding${total === 1 ? "" : "s"} (${[...parts, ...other].join(", ")}), a measurement, not a gate`, notes };
}
