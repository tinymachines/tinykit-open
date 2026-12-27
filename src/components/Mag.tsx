// A magnitude as a badge: the number in an ink block that grows with its band (low, medium, high, critical; unscored
// grey), so a list reads like a quake map; the band is said in words to a screen reader and on hover, never by size
// alone. From an app's advisories; an app's dex wants it for an EF rating or a quake's magnitude.
export type Band = "low" | "medium" | "high" | "critical" | "unscored";

export function Mag({ value, band, small = false }: { value: number | string | null; band: Band; small?: boolean }) {
  const said = band === "unscored" ? "unscored" : `${band}, ${value}`;
  return <span className={`mag m-${band}${small ? " small" : ""}`} role="img" aria-label={said} title={said}>{band === "unscored" || value == null ? "–" : value}</span>;
}
