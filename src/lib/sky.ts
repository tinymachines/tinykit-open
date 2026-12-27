// Where the sun and the moon are in this reader's sky, worked out from the time and where they stand: nothing is
// fetched. Azimuth is degrees clockwise from true north, altitude degrees above the horizon. The sun is the
// almanac's low-precision formula (good to about 0.01 degrees from 1950 to 2050); the moon its main terms only, with
// the parallax for a reader on the earth's surface (good to about a degree, which is two moon-widths). For the look
// page's view (widgets/tc-look.js), where a compass is good to five or ten degrees, both are more than enough.
export interface Place { lat: number; lon: number }
export interface SkyPos { az: number; alt: number }
export interface Moon extends SkyPos { lit: number; waxing: boolean; phase: string; km: number }

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);
const norm = (d: number) => ((d % 360) + 360) % 360;
/** Days since 2000 January 1.5 UT (J2000). */
const days = (t: Date) => t.getTime() / 86_400_000 + 2440587.5 - 2451545.0;
const obliquity = (d: number) => 23.439 - 0.0000004 * d;

function toSky(ra: number, dec: number, d: number, at: Place): SkyPos {
  const ha = norm(280.46061837 + 360.98564736629 * d + at.lon - ra);   // the local hour angle
  const alt = Math.asin(sin(at.lat) * sin(dec) + cos(at.lat) * cos(dec) * cos(ha)) / RAD;
  const az = norm(Math.atan2(-cos(dec) * sin(ha), sin(dec) * cos(at.lat) - cos(dec) * cos(ha) * sin(at.lat)) / RAD);
  return { az, alt };
}

function sunLon(d: number): number {
  const g = 357.529 + 0.98560028 * d;
  return norm(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g));
}

export function sun(t: Date, at: Place): SkyPos {
  const d = days(t), L = sunLon(d), e = obliquity(d);
  return toSky(norm(Math.atan2(cos(e) * sin(L), cos(L)) / RAD), Math.asin(sin(e) * sin(L)) / RAD, d, at);
}

export function moon(t: Date, at: Place): Moon {
  const d = days(t), e = obliquity(d);
  const M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d, D = 297.85 + 12.190749 * d, Ms = 357.529 + 0.98560028 * d;
  const lon = norm(218.316 + 13.176396 * d + 6.289 * sin(M) - 1.274 * sin(M - 2 * D) + 0.658 * sin(2 * D) - 0.186 * sin(Ms) - 0.059 * sin(2 * M - 2 * D));
  const lat = 5.128 * sin(F);
  const km = 385001 - 20905 * cos(M);
  const ra = norm(Math.atan2(sin(lon) * cos(e) - Math.tan(lat * RAD) * sin(e), cos(lon)) / RAD);
  const dec = Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / RAD;
  const p = toSky(ra, dec, d, at);
  p.alt -= Math.asin(6371 / km) / RAD * cos(p.alt);   // seen from the surface, not the earth's centre
  const elong = norm(lon - sunLon(d));
  const lit = (1 - cos(elong)) / 2, waxing = elong < 180;
  const phase = lit < 0.03 ? "new" : lit > 0.97 ? "full" : Math.abs(lit - 0.5) < 0.07 ? (waxing ? "first quarter" : "last quarter")
    : `${waxing ? "waxing" : "waning"} ${lit < 0.5 ? "crescent" : "gibbous"}`;
  return { ...p, lit, waxing, phase, km: Math.round(km) };
}

/** When the sun's top edge crosses the horizon today (local day), as the almanac counts it (-0.833 degrees: the
 *  sun's radius and the air's bending). Null for a day it does not rise or set (the poles). */
export function sunTimes(day: Date, at: Place): { rise: Date | null; set: Date | null; noon: Date } {
  const start = new Date(day); start.setHours(0, 0, 0, 0);
  const at_ = (m: number) => new Date(start.getTime() + m * 60_000);
  const h = (m: number) => sun(at_(m), at).alt + 0.833;
  let rise: Date | null = null, set: Date | null = null, noon = start, best = -99;
  for (let m = 0; m < 1440; m += 10) {
    const a = h(m), b = h(m + 10);
    if (a + 0.833 > best) { best = a + 0.833; noon = at_(m); }
    if ((a < 0) !== (b < 0)) {
      let lo = m, hi = m + 10;   // halve the ten minutes down to a few seconds
      for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if ((h(mid) < 0) === (a < 0)) lo = mid; else hi = mid; }
      if (a < 0) rise ??= at_(hi); else set ??= at_(hi);
    }
  }
  return { rise, set, noon };
}

/** The sun's path across today's sky, one point an hour while it is up (and the hour it is at). */
export function sunPath(day: Date, at: Place): (SkyPos & { hour: number })[] {
  const start = new Date(day); start.setHours(0, 0, 0, 0);
  const out: (SkyPos & { hour: number })[] = [];
  for (let hr = 0; hr < 24; hr++) { const p = sun(new Date(start.getTime() + hr * 3_600_000), at); if (p.alt > -2) out.push({ ...p, hour: hr }); }
  return out;
}

const NAMES = ["north", "north-northeast", "northeast", "east-northeast", "east", "east-southeast", "southeast", "south-southeast",
  "south", "south-southwest", "southwest", "west-southwest", "west", "west-northwest", "northwest", "north-northwest"];
/** A direction in words: "east-northeast". */
export const compassName = (az: number) => NAMES[Math.round(norm(az) / 22.5) % 16];

/** The bearing (degrees from true north) and distance (metres) from one place to another, on the sphere. */
export function bearing(from: Place, to: Place): { az: number; m: number } {
  const dl = (to.lon - from.lon) * RAD, p1 = from.lat * RAD, p2 = to.lat * RAD;
  const az = norm(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / RAD);
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return { az, m: 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(a))) };
}
