// Live readings from sensor tiles (widgets/tc-sensors.js) on a page: the latest from each, the peaks
// between checks (so a jolt or a bang between two checks still counts), worked out once a second
// into ticker lines and alerts. The sensors page and the reader's own pages both use it.
import { useEffect, useState, type RefObject } from "react";
import { alertsFrom, type Alert, type Readings } from "./alerts";

export const TAGS: Record<string, keyof Readings | "light" | "clock" | "wake"> = {
  "TC-GPS": "gps", "TC-MOTION": "motion", "TC-SOUND": "sound", "TC-BATTERY": "battery", "TC-NETWORK": "network",
  "TC-CAMERA-LIGHT": "light", "TC-CLOCK": "clock", "TC-WAKE": "wake",
};
type Latest = Record<string, Record<string, unknown>>;

/** One short line per live sensor, for the ticker. */
export function tickerLines(r: Latest): string[] {
  const out: string[] = [];
  const g = r.gps as { lat: number; lon: number; mph: number | null } | undefined;
  if (g) out.push(`${Math.abs(g.lat).toFixed(3)}° ${g.lat >= 0 ? "N" : "S"}, ${Math.abs(g.lon).toFixed(3)}° ${g.lon >= 0 ? "E" : "W"}${g.mph != null && g.mph >= 1 ? ` · ${Math.round(g.mph)} mph` : ""}`);
  const s = r.sound as { db: number; above: number } | undefined;
  if (s) out.push(`Sound ${Math.round(s.db)} dB, ${Math.round(s.above)} above the quiet`);
  const m = r.motion as { g: number } | undefined;
  if (m) out.push(`Motion ${m.g.toFixed(2)} g`);
  const l = r.light as { pct: number } | undefined;
  if (l) out.push(`Light ${Math.round(l.pct)}%`);
  const b = r.battery as { pct: number; charging: boolean } | undefined;
  if (b) out.push(`Battery ${b.pct}%${b.charging ? ", charging" : ""}`);
  const n = r.network as { online: boolean; type: string | null } | undefined;
  if (n) out.push(n.online ? `Online${n.type ? `, ${n.type.toUpperCase()}` : ""}` : "Offline");
  const t = r.clock as { at: string } | undefined;
  if (t) out.push(`${t.at.slice(11, 16)} UTC`);
  return out;
}


/** Watch the sensor tiles inside `box`: their readings, as ticker lines and alerts, once a second. */
export function useReadings(box: RefObject<HTMLElement | null>): { lines: string[]; alerts: Alert[] } {
  const [lines, setLines] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  useEffect(() => {
    const g = box.current;
    if (!g) return;
    const latest: Latest = {};
    let peaks: Latest = {};
    const on = (e: Event) => {
      const key = TAGS[(e.target as HTMLElement).tagName];
      if (!key) return;
      const d = (e as CustomEvent).detail as Record<string, number>;
      latest[key] = d;
      const field = key === "motion" ? "g" : key === "sound" ? "above" : null;
      if (field && !((peaks[key]?.[field] as number) >= d[field])) peaks[key] = d;
    };
    // a tile that stops takes its reading with it
    const mo = new MutationObserver((ms) => ms.forEach((m) => {
      const el = m.target as HTMLElement, key = TAGS[el.tagName];
      if (key && m.attributeName === "state" && el.getAttribute("state") !== "live") delete latest[key];
    }));
    mo.observe(g, { subtree: true, attributes: true, attributeFilter: ["state"] });
    g.addEventListener("reading", on);
    const t = setInterval(() => {
      setLines(tickerLines(latest));
      setAlerts(alertsFrom({ ...latest, ...peaks } as Readings));
      peaks = {};
    }, 1000);
    return () => { g.removeEventListener("reading", on); mo.disconnect(); clearInterval(t); };
  }, [box]);
  return { lines, alerts };
}
