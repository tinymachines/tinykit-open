// Numbers as a reader says them, the same in every app. A count with thousands separated; a share of a whole as a
// whole percent; bytes in the decimal units a phone's settings use; a distance in metres, then kilometres; a span of
// seconds as the largest units that matter. None of them throws on a missing value: they say "none". In the reader's
// language: the number's own separators ("1,2 MB" in Spanish) and the words (kit.units.*); the unit symbols are the
// same everywhere.
import { lang, t } from "./copy";

const loc = () => (lang() === "en" ? "en-US" : lang());
const dec = (v: number, d: number) => v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
const none = () => t("kit.units.none");

/** 12,345 */
export const count = (v: number | null | undefined): string => (v == null ? none() : v.toLocaleString(loc()));

/** "42%" of a whole; "" when the whole is nothing */
export const pct = (part: number, whole: number): string => (whole ? `${Math.round((100 * part) / whole)}%` : "");

/** "980 B", "1.2 MB", "34 GB" (powers of 1000, one decimal under ten) */
export function bytes(n: number | null | undefined): string {
  if (n == null) return none();
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0, v = n;
  while (Math.abs(v) >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return `${i === 0 ? v : Math.abs(v) < 10 ? dec(v, 1) : Math.round(v)} ${u[i]}`;
}

/** "45 m", "1.2 km", "37 km" */
export function metres(m: number | null | undefined): string {
  if (m == null) return none();
  if (Math.abs(m) < 1000) return `${Math.round(m)} m`;
  const km = m / 1000;
  return `${Math.abs(km) < 10 ? dec(km, 1) : Math.round(km)} km`;
}

/** "40 s", "3 min 20 s", "2 h 5 min", "3 days 4 h": the two largest units that matter */
export function span(seconds: number | null | undefined): string {
  if (seconds == null) return none();
  const s = Math.max(0, Math.round(seconds));
  const parts: [number, string][] = [[Math.floor(s / 86400), "days"], [Math.floor((s % 86400) / 3600), "h"], [Math.floor((s % 3600) / 60), "min"], [s % 60, "s"]];
  const first = parts.findIndex(([n]) => n > 0);
  if (first < 0) return "0 s";
  return parts.slice(first, first + 2).filter(([n]) => n > 0).map(([n, u]) => (u === "days" ? t("kit.units.days", { n }) : `${n} ${u}`)).join(" ");
}
