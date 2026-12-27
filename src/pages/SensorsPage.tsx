import "../widgets/jsx";
// /sensors: every sensor a web page can reach on this device, as tiles (src/widgets/tc-sensors.js),
// with three spots across the top: alerts raised from the readings (lib/alerts.ts), a ticker of
// what is live, and the reader's shortcuts (lib/shortcuts.ts). Nothing is asked for until the
// reader taps Start on a tile, sensors switched off in the account's device settings stay off, and
// nothing is recorded or sent. These are this phone's own readings, not the lake's data.
import { app } from "../app";
import { useEffect, useRef, useState } from "react";
import { onLink } from "../lib/router";
import { useAccount } from "../lib/account";
import { useDeviceCapabilitiesStore } from "../stores/deviceCapabilitiesStore";
import { notify } from "../lib/alerts";
import { useReadings } from "../lib/readings";
import { useCopy } from "../lib/copy";
import { choices, MAX_SHORTCUTS, setShortcuts, useShortcuts } from "../lib/shortcuts";
import "../widgets/tc-sensors.js";
import "../widgets/tc-compass.js";
import "../widgets/tc-imu.js";
import "../widgets/tc-ticker.js";

const NOTIFY_KEY = "tc:alerts-notify";

function Shortcuts() {
  const t = useCopy();
  const ids = useShortcuts();
  const [editing, setEditing] = useState(false);
  function toggle(id: string, on: boolean) {
    setShortcuts(on ? [...ids, id] : ids.filter((x) => x !== id));
    void useAccount.getState().savePrefs();
  }
  const mine = ids.map((id) => choices().find((c) => c.id === id)!).filter(Boolean);
  return (
    <section className="spot" aria-labelledby="sc-h">
      <header><h2 id="sc-h">{t("kit.sensors.shortcuts")}</h2>
        <button type="button" className="btn quiet" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? t("kit.sensors.done") : t("kit.sensors.edit")}</button>
      </header>
      {mine.length ? (
        <nav className="shortcuts" aria-label={t("kit.sensors.yours")}>
          {mine.map((c) => <a key={c.id} className="card" href={c.href} onClick={c.href.startsWith("/kiosks") ? undefined : onLink}><b>{c.label}</b></a>)}
        </nav>
      ) : <p className="note">{t("kit.sensors.none")}</p>}
      {editing && (
        <fieldset className="pick-shortcuts">
          <legend>{t(useAccount.getState().me ? "kit.sensors.pickAccount" : "kit.sensors.pickDevice", { n: MAX_SHORTCUTS })}</legend>
          {choices().map((c) => {
            const on = ids.includes(c.id);
            return (
              <label key={c.id} className="toggle">
                <input type="checkbox" checked={on} disabled={!on && ids.length >= MAX_SHORTCUTS} onChange={(e) => toggle(c.id, e.target.checked)} />
                <span><b>{c.label}</b></span>
              </label>
            );
          })}
        </fieldset>
      )}
    </section>
  );
}

export default function SensorsPage() {
  const t = useCopy();
  const prefs = useDeviceCapabilitiesStore((s) => s.userPreferences);
  const grid = useRef<HTMLDivElement>(null);
  const { lines, alerts } = useReadings(grid);
  const [notifyOn, setNotifyOn] = useState(() => { try { return localStorage.getItem(NOTIFY_KEY) === "1"; } catch { return false; } });
  const [perm, setPerm] = useState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  const canNotify = prefs.notifications !== false && perm !== "unsupported";
  useEffect(() => { void notify(alerts, notifyOn && canNotify); }, [alerts, notifyOn, canNotify]);
  useEffect(() => () => void notify([], false), []);   // leaving the page clears the badge

  async function toggleNotify() {
    if (notifyOn) { setNotifyOn(false); try { localStorage.setItem(NOTIFY_KEY, "0"); } catch { /* no storage */ } return; }
    const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setPerm(p);
    if (p === "granted") { setNotifyOn(true); try { localStorage.setItem(NOTIFY_KEY, "1"); } catch { /* no storage */ } }
  }

  const off = (id: keyof typeof prefs, what: string) => (prefs[id] === false ? t(what) : undefined);

  return (
    <article className="sensors">
      <p className="kicker">{app().name} · <b>{t("kit.sensors.kicker")}</b></p>
      <h1>{t("kit.sensors.title")}</h1>
      <p className="lede">{t("kit.sensors.lede")}</p>

      <section className="spot alerts" aria-labelledby="al-h">
        <header><h2 id="al-h">{t("kit.sensors.alerts")}</h2>
          {canNotify && <button type="button" className="btn quiet" aria-pressed={notifyOn} onClick={() => void toggleNotify()}>{notifyOn ? t("kit.sensors.notifying") : t("kit.sensors.notify")}</button>}
        </header>
        <div role="status" aria-live="polite">
          {alerts.length === 0 ? <p className="note">{t("kit.sensors.noAlerts")}</p> : (
            <ul>
              {alerts.map((a) => (
                <li key={a.id} className={`alert ${a.level}`}><b>{a.level === "serious" ? t("kit.sensors.serious") : t("kit.sensors.warning")}</b><span><b>{t("kit.sensors.alertTitle", { title: a.title })}</b> {a.body}</span></li>
              ))}
            </ul>
          )}
        </div>
        {perm === "denied" && <p className="note">{t("kit.sensors.blocked")}</p>}
      </section>

      <tc-ticker label={t("kit.sensors.live")}>
        {(lines.length ? lines : [t("kit.sensors.tickerEmpty")]).map((l) => <span key={l.replace(/[\d.]+/g, "#")}>{l}</span>)}
      </tc-ticker>

      <Shortcuts />

      <div className="sensor-grid" ref={grid}>
        <tc-gps off={off("location", "kit.sensors.offLocation")} />
        <tc-sound off={off("microphone", "kit.sensors.offMicrophone")} />
        <tc-motion />
        <tc-camera-light off={off("camera", "kit.sensors.offCamera")} />
        <section className="compass-tile" aria-label={t("kit.sensors.heading")}><h3>{t("kit.sensors.heading")}</h3><tc-compass /></section>
        <section className="compass-tile" aria-label={t("kit.sensors.tilt")}><h3>{t("kit.sensors.tilt")}</h3><tc-level /></section>
        <section className="compass-tile" aria-label={t("kit.sensors.turning")}><h3>{t("kit.sensors.turning")}</h3><tc-gyro /></section>
        <section className="compass-tile" aria-label={t("kit.sensors.push")}><h3>{t("kit.sensors.push")}</h3><tc-accel /></section>
        <tc-battery />
        <tc-network />
        <tc-clock />
        <tc-wake off={off("wakeLock", "kit.sensors.offWake")} />
        <tc-torch off={off("camera", "kit.sensors.offCamera")} />
        <tc-nfc />
      </div>

      <section className="panel app-sec">
        <h2>{t("kit.sensors.cannot")}</h2>
        <p>{t("kit.sensors.cannotBody")}</p>
      </section>
    </article>
  );
}
