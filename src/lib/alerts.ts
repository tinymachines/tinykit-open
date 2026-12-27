// Alerts from this device's own sensors: what the sensors page raises from their readings. Each
// rule is plain and says what it saw; nothing is predicted. Loud sounds and hard jolts are moments,
// so they stand for 15 seconds after the last time they were seen; the rest last while true.
// With the reader's say-so, a new alert while the app is in the background becomes a notification
// (shown by the service worker, so a tap brings the app back), and the icon badge counts them.
import { setBadge } from "./pwa";
import { app } from "../app";

export type Level = "warning" | "serious";
export interface Alert { id: string; level: Level; title: string; body: string }
export type Readings = Partial<Record<"gps" | "motion" | "sound" | "battery" | "network", Record<string, unknown>>>;

const HOLD = 15_000;
const moments = new Map<string, { alert: Alert; until: number }>();
// A moment counts once per reading: a sensor that has gone quiet leaves its last reading in place, and that must not
// keep re-arming the alert (found).
const counted = new WeakSet<object>();
const fresh = (x: object | undefined): x is object => !!x && !counted.has(x) && (counted.add(x), true);

/** The alerts the latest readings raise, most serious first. */
export function alertsFrom(r: Readings, now = Date.now()): Alert[] {
  const out: Alert[] = [];
  const net = r.network as { online?: boolean } | undefined;
  if (net && net.online === false) out.push({ id: "offline", level: "warning", title: "Offline", body: "The app keeps working on what it last saw." });
  const bat = r.battery as { pct?: number; charging?: boolean } | undefined;
  if (bat && !bat.charging && typeof bat.pct === "number" && bat.pct <= 20)
    out.push({ id: "battery", level: bat.pct <= 10 ? "serious" : "warning", title: `Battery at ${bat.pct}%`, body: "Plug in before the phone gives out." });
  const gps = r.gps as { accFt?: number } | undefined;
  if (gps && typeof gps.accFt === "number" && gps.accFt > 1000)
    out.push({ id: "gps", level: "warning", title: "Position is rough", body: `The GPS fix is only good to ${gps.accFt.toLocaleString()} ft.` });

  const snd = r.sound as { above?: number } | undefined;
  if (fresh(snd) && typeof snd.above === "number" && snd.above >= 25)
    moments.set("loud", { alert: { id: "loud", level: "warning", title: "Loud", body: `${Math.round(snd.above)} dB above this room's quiet.` }, until: now + HOLD });
  const mo = r.motion as { g?: number } | undefined;
  if (fresh(mo) && typeof mo.g === "number" && mo.g >= 1)
    moments.set("jolt", { alert: { id: "jolt", level: "serious", title: "Hard jolt", body: `${mo.g.toFixed(1)} g off still.` }, until: now + HOLD });
  for (const [id, m] of moments) { if (m.until < now) moments.delete(id); else out.push(m.alert); }

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "serious" ? -1 : 1));
}

const shown = new Set<string>();
/** Notify for alerts that are new since last time, only while the app is out of sight. */
export async function notify(alerts: Alert[], allowed: boolean) {
  setBadge(alerts.length);
  const ids = new Set(alerts.map((a) => a.id));
  for (const id of shown) if (!ids.has(id)) shown.delete(id);   // cleared: may alert again later
  const fresh = alerts.filter((a) => !shown.has(a.id));
  fresh.forEach((a) => shown.add(a.id));
  if (!allowed || !fresh.length || document.visibilityState === "visible") return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker?.getRegistration();
  for (const a of fresh) {
    const o = { body: a.body, tag: `tc-${a.id}`, icon: "/pwa-192x192.png", data: { url: "/sensors" } };
    if (reg) await reg.showNotification(`${app().name}: ${a.title}`, o).catch(() => {});
    else new Notification(`${app().name}: ${a.title}`, o);
  }
}
