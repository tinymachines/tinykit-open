// The telemetry box's workings, with no page in them: when it shows, how frames are counted, what memory a browser
// will tell, how many Cel Engine characters are on the page. The box itself is components/Telemetry.tsx, which
// SiteFooter carries, so every app on the kit has it with nothing to do. 
//
// When it shows: in debug or dev mode, and on the Experimental pages. The kit
// had no debug or dev switch, so the smallest one:
//   dev           the dev server (Vite's import.meta.env.DEV, which lib/pwa already reads)
//   debug         a flag kept on this device: open any page with ?debug=1 to set it, ?debug=0 to clear it
//   experimental  the page is in the Menu's door whose id is "experimental"

export type Why = "dev" | "debug" | "experimental";
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
interface DoorLike { id: string; pages: { href: string }[] }

/** Reads ?debug= from an address's search (1, on, true set the flag; 0, off, false clear it) and says where the flag stands. */
export function debugFlag(search: string, store: Store | null, key: string): boolean {
  const said = new URLSearchParams(search).get("debug")?.toLowerCase();
  try {
    if (said != null && ["1", "on", "true", ""].includes(said)) store?.setItem(key, "1");
    else if (said != null && ["0", "off", "false"].includes(said)) store?.removeItem(key);
    return store?.getItem(key) === "1";
  } catch { return said != null && ["1", "on", "true", ""].includes(said); }   // storage refused (a private window): the address alone
}

/** Is this address one of the Menu's Experimental pages. */
export function inExperimental(path: string, doors: DoorLike[]): boolean {
  return doors.some((d) => d.id === "experimental" && d.pages.some((p) => p.href === path));
}

/** Why the box shows on this page, or null when it does not. */
export function telemetryWhy(o: { dev: boolean; path: string; search: string; store: Store | null; key: string; doors: DoorLike[] }): Why | null {
  const debug = debugFlag(o.search, o.store, o.key);           // read first: ?debug=0 clears the flag on any page
  return o.dev ? "dev" : debug ? "debug" : inExperimental(o.path, o.doors) ? "experimental" : null;
}

export interface Frames { fps: number; ms: number; worst: number }
/** Counts frames: give it the time of every frame (requestAnimationFrame's), read the last second back. */
export class FrameMeter {
  private last = 0;
  private gaps: { at: number; ms: number }[] = [];
  private span: number;
  constructor(span = 1000) { this.span = span; }
  tick(now: number): void {
    if (this.last) this.gaps.push({ at: now, ms: now - this.last });
    this.last = now;
    while (this.gaps.length && this.gaps[0]!.at <= now - this.span) this.gaps.shift();
  }
  /** after a pause that was not a slow frame (the tab was hidden) */
  reset(): void { this.last = 0; this.gaps = []; }
  /** frames a second, the mean time between frames and the longest, over the last second; null until there are two */
  read(): Frames | null {
    const n = this.gaps.length;
    if (n < 2) return null;
    const sum = this.gaps.reduce((s, g) => s + g.ms, 0);
    return { fps: (1000 * n) / sum, ms: sum / n, worst: Math.max(...this.gaps.map((g) => g.ms)) };
  }
}

export interface Memory { usedMB: number | null; limitMB: number | null; deviceGB: number | null }
/** What the browser will say about memory. Chrome says the page's script heap (performance.memory, not a standard)
 *  and the device's memory in GB, rounded down and capped (navigator.deviceMemory). Safari and Firefox say neither. */
export function readMemory(perf: unknown, nav: unknown): Memory {
  const m = (perf as { memory?: { usedJSHeapSize?: number; jsHeapSizeLimit?: number } } | null)?.memory;
  const d = (nav as { deviceMemory?: number } | null)?.deviceMemory;
  const mb = (v: number | undefined) => (typeof v === "number" && v > 0 ? v / 1048576 : null);
  return { usedMB: mb(m?.usedJSHeapSize), limitMB: mb(m?.jsHeapSizeLimit), deviceGB: typeof d === "number" && d > 0 ? d : null };
}

export interface CelCount { characters: number; parts: number; shown: number }
/** The Cel Engine's characters on the page and their parts, read off what it drew (its overlay), so no page has to report. */
export function celCount(root: { querySelectorAll(sel: string): ArrayLike<{ getAttribute(n: string): string | null }> }): CelCount {
  const parts = Array.from(root.querySelectorAll(".cel-overlay g[data-pivot]"));
  return { characters: root.querySelectorAll(".cel-overlay .cel-char").length, parts: parts.length, shown: parts.filter((g) => g.getAttribute("display") !== "none").length };
}
