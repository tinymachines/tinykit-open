// The shape of the kit's atlas: every app on the kit as tinykit's scripts/data.ts writes it to apps.json at build
// time (its manifest, its git log, the theme it opens in, its family), read by tinykit's Home and world's map, which
// each declared it themselves. Real data only: every field comes from a checkout or a manifest.
/** a theme in miniature: what a chip of it needs */
export interface Swatch { id: string; name: string; ground: string; sheet: string; ink: string; brand: string; dark: boolean }
/** the app's place in a family of sites, with its hue */
export interface Family { hue: string; name: string; hex: string; page: string; mark: string | null }
export interface AtlasApp {
  id: string; name: string; site?: string; what: string;
  /** the kit tag the app pins; null for a project not on the kit yet */
  kit: string | null;
  commits60: number;
  /** the day of its last commit, YYYY-MM-DD */
  last: string | null;
  logo: string | null; logoDark: string | null;
  theme: Swatch | null; family: Family | null;
  /** the words of the app's station card as its live site publishes it (/card.json, lib/card): its line
   * for the oriole, its kicker, when it was written, the kit it was built on; null on a site without one */
  card?: { line?: string; kicker?: string; generated: string; kit?: string } | null;
}
export interface Atlas { generated: string; kit: string | null; apps: AtlasApp[] }

/** read an atlas file (tinykit's /data/apps.json, or a copy of it) */
export async function readAtlas(url = "/data/apps.json"): Promise<Atlas> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`the atlas answered ${r.status}`);
  return (await r.json()) as Atlas;
}
