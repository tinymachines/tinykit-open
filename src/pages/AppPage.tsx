// /app: this app on this device. Whether it is installed, which version is running and whether a new
// one is waiting, what it keeps offline, and which app features this browser gives it. Every line is
// read live from the browser; nothing here is assumed.
import { useEffect, useState } from "react";
import { onLink } from "../lib/router";
import { app } from "../app";
import { ago } from "../lib/ago";
import { ask, checkForUpdate, refreshOn, registerRefresh, setBadge, standalone, usePwa, applyUpdate } from "../lib/pwa";
import { readInbox } from "../lib/inbox";
import { PWAInstallButton } from "../components/PWAInstallButton";
import { WorkButton } from "../components/WorkButton";
import { useCopy } from "../lib/copy";

const MB = (b: number) => `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`;

type Nav = Navigator & Record<string, unknown>;
/** What this browser offers an installed app. Checked by presence, never by browser name. */
function features(t: ReturnType<typeof useCopy>): [string, boolean, string][] {
  const n = navigator as Nav, rf = app().refresh;
  const w = window as unknown as Record<string, unknown>;
  // through window: a browser with no service workers (plain http, some private windows) has no such global at all,
  // and a bare name that was never declared throws even behind ?.
  const reg = (w.ServiceWorkerRegistration as { prototype?: Record<string, unknown> } | undefined)?.prototype;
  return [
    [t("kit.app.feat.offline.name"), "serviceWorker" in navigator, rf ? t("kit.app.feat.offline.withData", { noun: rf.noun }) : t("kit.app.feat.offline.what")],
    [t("kit.app.feat.share.name"), "share" in n, t("kit.app.feat.share.what")],
    [t("kit.app.feat.badge.name"), "setAppBadge" in n, t("kit.app.feat.badge.what")],
    [t("kit.app.feat.notify.name"), "Notification" in w, t("kit.app.feat.notify.what")],
    [t("kit.app.feat.push.name"), "PushManager" in w, t("kit.app.feat.push.what")],
    [t("kit.app.feat.refresh.name"), !!reg && "periodicSync" in reg, rf ? t("kit.app.feat.refresh.withData", { noun: rf.noun }) : t("kit.app.feat.refresh.what")],
    [t("kit.app.feat.send.name"), !!reg && "sync" in reg, t("kit.app.feat.send.what")],
    [t("kit.app.feat.files.name"), "launchQueue" in w, app().filesPage ? t("kit.app.feat.files.withPage", { name: app().name }) : t("kit.app.feat.files.what", { name: app().name })],
    [t("kit.app.feat.wake.name"), "wakeLock" in n, t("kit.app.feat.wake.what")],
    [t("kit.app.feat.storage.name"), !!navigator.storage?.persist, t("kit.app.feat.storage.what")],
    [t("kit.app.feat.gpu.name"), "gpu" in n, t("kit.app.feat.gpu.what")],
  ];
}

export default function AppPage() {
  const t = useCopy();
  const { reg, waiting, checking } = usePwa();
  const [sw, setSw] = useState<{ version: string; files: number } | null>(null);
  const [store, setStore] = useState<{ used: number; quota: number; persisted: boolean } | null>(null);
  const [kept, setKept] = useState<{ shell: number; data: number } | null>(null);
  const [refresh, setRefresh] = useState<string>("…");
  const [msg, setMsg] = useState("");
  const [now] = useState(Date.now);

  async function read() {
    setSw(await ask<{ version: string; files: number }>("VERSION"));
    try {
      const [e, p] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted()]);
      setStore({ used: e.usage ?? 0, quota: e.quota ?? 0, persisted: p });
    } catch { setStore(null); }
    try {
      const count = async (n: string) => (await caches.has(n)) ? (await (await caches.open(n)).keys()).length : 0;
      setKept({ shell: await count(`${app().prefix}-shell`), data: await (async (r) => (r ? count(r.cache) : 0))(app().refresh) });
    } catch { setKept(null); }
    setRefresh((await refreshOn()) ? "on" : "off");
  }
  useEffect(() => {
    void read();
    // on a first visit the worker takes control a moment after the page opens; read again then
    const on = () => void read();
    navigator.serviceWorker?.addEventListener("controllerchange", on);
    return () => navigator.serviceWorker?.removeEventListener("controllerchange", on);
  }, [reg]);

  // each press is a working button: what these return is the line it shows beside itself
  async function check() {
    setMsg("");
    return (await checkForUpdate()) ? t("kit.app.check.ready") : t("kit.app.check.newest");
  }
  async function keep() {
    const ok = await navigator.storage.persist();
    void read();
    return ok ? t("kit.app.keep.yes") : t("kit.app.keep.no");
  }
  async function refreshNow() {
    const r = await ask<{ refreshed: number }>("REFRESH", 30_000);
    if (!r) throw new Error(t("kit.app.refresh.noAnswer"));
    const thing = r.refreshed === 1 ? refreshable?.one : refreshable?.noun;
    return thing ? t("kit.app.refresh.done", { n: r.refreshed, thing }) : t("kit.app.refresh.doneFiles", { n: r.refreshed });
  }
  async function turnOnRefresh() {
    const r = await registerRefresh();
    setRefresh(r === "on" ? "on" : "off");
    return r === "on" ? t("kit.app.refresh.on") : r === "not supported" ? t("kit.app.refresh.unsupported") : t("kit.app.refresh.notAllowed");
  }
  async function tryBadge() {
    setBadge(readInbox().length || 1);
    setTimeout(() => setBadge(0), 10_000);
    return t("kit.app.badge.look");
  }
  const say = (r: unknown) => String(r);

  const installed = standalone();
  const refreshable = app().refresh;
  const exact = `${app().build.date.slice(0, 16).replace("T", " ")} UTC`;
  return (
    <article>
      <p className="kicker">{app().name} · <b>{t("kit.app.kicker")}</b></p>
      <h1>{t("kit.app.title")}</h1>
      <p className="lede">{t("kit.app.lede", { name: app().name })}</p>
      {msg && <p className="offline" role="status">{msg}</p>}

      <section className="panel app-sec">
        <h2>{t("kit.app.installed.title")}</h2>
        <p>{installed ? t("kit.app.installed.yes") : t("kit.app.installed.no", { name: app().name })}</p>
        {!installed && <PWAInstallButton />}
      </section>

      <section className="panel app-sec">
        <h2>{t("kit.app.version.title")}</h2>
        <dl className="kv">
          <dt>{t("kit.app.version.running")}</dt><dd>v{app().build.version} · {app().build.commit} · {t("kit.app.version.built")} <time dateTime={app().build.date} title={exact}>{ago(app().build.date, now)}</time></dd>
          <dt>{t("kit.app.version.offline")}</dt><dd>{sw ? t("kit.app.version.offlineFiles", { version: sw.version, n: sw.files }) : reg ? t("kit.app.version.starting") : t("kit.app.version.noCopy")}</dd>
          <dt>{t("kit.app.version.update")}</dt><dd>{waiting ? t("kit.app.version.waiting") : t("kit.app.version.noneWaiting")}</dd>
        </dl>
        <p className="controls">
          {waiting ? <button type="button" className="btn" onClick={applyUpdate}>{t("kit.app.version.reload")}</button>
            : <WorkButton quiet label={t("kit.app.check.label")} working={t("kit.app.check.working")} onPress={check} done={say} resultFor={8000} disabled={!reg || checking} />}
        </p>
      </section>

      <section className="panel app-sec">
        <h2>{t("kit.app.kept.title")}</h2>
        <dl className="kv">
          <dt>{t("kit.app.kept.files")}</dt><dd>{kept ? kept.shell : "…"}</dd>
          {refreshable && <><dt>{refreshable.noun}</dt><dd>{kept ? `${kept.data}, ${refreshable.what}` : "…"}</dd></>}
          <dt>{t("kit.app.kept.space")}</dt><dd>{store ? t("kit.app.kept.spaceOf", { used: MB(store.used), quota: MB(store.quota) }) : t("kit.app.kept.spaceUnknown")}</dd>
          <dt>{t("kit.app.kept.forGood")}</dt><dd>{store ? (store.persisted ? t("kit.app.kept.persisted") : t("kit.app.kept.notPersisted")) : "…"}</dd>
          {refreshable && <><dt>{t("kit.app.kept.refresh")}</dt><dd>{refresh === "on" ? t("kit.app.kept.on") : refresh === "off" ? t("kit.app.kept.off") : refresh}</dd></>}
          <dt>{t("kit.app.kept.shared")}</dt><dd><a className="standalone" href="/share" onClick={onLink}>{t("kit.app.kept.inbox", { n: readInbox().length })}</a></dd>
        </dl>
        <p className="controls">
          {store && !store.persisted && <WorkButton quiet label={t("kit.app.keep.label")} working={t("kit.app.asking")} onPress={keep} done={say} resultFor={8000} />}
          {refreshable && <WorkButton quiet label={t("kit.app.refresh.label", { noun: refreshable.noun })} working={t("kit.app.refresh.working")} onPress={refreshNow} done={say} resultFor={8000} disabled={!sw} />}
          {refreshable && refresh === "off" && <WorkButton quiet label={t("kit.app.refresh.turnOn")} working={t("kit.app.asking")} onPress={turnOnRefresh} done={say} resultFor={8000} disabled={!reg} />}
        </p>
      </section>

      <section className="panel app-sec">
        <h2>{t("kit.app.feats")}</h2>
        <ul className="feats">
          {features(t).map(([name, ok, what]) => (
            <li key={name} className={ok ? "yes" : "no"}>
              <b>{ok ? t("kit.app.yes") : t("kit.app.no")}</b><span><b>{name}</b><small>{what}</small></span>
            </li>
          ))}
        </ul>
        {"setAppBadge" in navigator && <p className="controls"><WorkButton quiet label={t("kit.app.badge.label")} working={t("kit.app.badge.working")} onPress={tryBadge} done={say} resultFor={10000} /></p>}
      </section>
    </article>
  );
}
