import "../widgets/jsx";
// /scan: read a QR code with the camera or from a photo (widgets/tc-scan.js; lib/qrscan.ts where the phone has no
// reader of its own, iPhone first), and say what it holds before doing anything with it: a link shows where it goes
// (the host, plainly, so a link that pretends is seen) and opens only on a press; a Wi-Fi code shows the network and
// its password; an email, a phone number, a contact, plain text. The last few reads are kept on this device only.
import { useEffect, useRef, useState } from "react";
import { app, key } from "../app";
import { useDeviceCapabilitiesStore } from "../stores/deviceCapabilitiesStore";
import { t as words, useCopy } from "../lib/copy";
import "../widgets/tc-scan.js";

type ScanEl = HTMLElement & { start: () => Promise<void> };
interface Read { text: string; at: number }
const KEY = () => key("scans");
const KEEP = 8;

function kept(): Read[] { try { const v = JSON.parse(localStorage.getItem(KEY()) ?? "[]"); return Array.isArray(v) ? v.filter((r) => typeof r?.text === "string").slice(0, KEEP) : []; } catch { return []; } }
function keep(list: Read[]) { try { localStorage.setItem(KEY(), JSON.stringify(list.slice(0, KEEP))); } catch { /* private window: not kept */ } }

/** The fields of a WIFI: or MECARD-style code, with its backslash escapes undone. */
function fields(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  let k = "", v = "", inKey = true;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === "\\" && i + 1 < body.length) { if (inKey) k += body[++i]; else v += body[++i]; continue; }
    if (inKey && c === ":") { inKey = false; continue; }
    if (!inKey && c === ";") { if (k) out[k.toUpperCase()] = v; k = ""; v = ""; inKey = true; continue; }
    if (inKey) k += c; else v += c;
  }
  if (k && !inKey) out[k.toUpperCase()] = v;
  return out;
}

type What =
  | { kind: "link"; url: URL }
  | { kind: "wifi"; name: string; password: string; security: string; hidden: boolean }
  | { kind: "email"; to: string; href: string }
  | { kind: "phone"; number: string; href: string }
  | { kind: "text-message"; number: string; href: string }
  | { kind: "place"; lat: number; lon: number }
  | { kind: "contact"; name: string }
  | { kind: "text" };

function whatIsIt(text: string): What {
  const t = text.trim();
  if (/^https?:\/\//i.test(t)) { try { return { kind: "link", url: new URL(t) }; } catch { /* not a real address: text */ } }
  if (/^WIFI:/i.test(t)) {
    const f = fields(t.slice(5));
    return { kind: "wifi", name: f.S ?? "", password: f.P ?? "", security: (f.T ?? "").toUpperCase() || "none", hidden: /^true$/i.test(f.H ?? "") };
  }
  const mail = /^mailto:([^?]+)/i.exec(t) ?? /^MATMSG:TO:([^;]+)/i.exec(t);
  if (mail) return { kind: "email", to: decodeURIComponent(mail[1]), href: /^mailto:/i.test(t) ? t : `mailto:${mail[1]}` };
  const tel = /^tel:(.+)$/i.exec(t);
  if (tel) return { kind: "phone", number: tel[1], href: `tel:${tel[1].replace(/[^\d+#*]/g, "")}` };
  const sms = /^(?:sms|smsto):([^:?]+)/i.exec(t);
  if (sms) return { kind: "text-message", number: sms[1], href: `sms:${sms[1].replace(/[^\d+]/g, "")}` };
  const geo = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(t);
  if (geo) return { kind: "place", lat: Number(geo[1]), lon: Number(geo[2]) };
  if (/^BEGIN:VCARD/i.test(t)) return { kind: "contact", name: /^FN[^:]*:(.*)$/im.exec(t)?.[1]?.trim() || /^N[^:]*:(.*)$/im.exec(t)?.[1]?.split(";").filter(Boolean).reverse().join(" ") || words("kit.scan.noName") };
  if (/^MECARD:/i.test(t)) return { kind: "contact", name: (fields(t.slice(7)).N ?? words("kit.scan.noName")).split(",").reverse().join(" ").trim() };
  return { kind: "text" };
}

const ago = (ms: number) => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const short = (t: string) => (t.length > 70 ? `${t.slice(0, 68)}…` : t);

function Copy({ text, label }: { text: string; label?: string }) {
  const t = useCopy();
  const [said, setSaid] = useState("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setSaid(t("kit.scan.copied")); } catch { setSaid(t("kit.scan.noCopy")); }
  }
  return <><button type="button" className="btn quiet" onClick={() => void copy()}>{label ?? t("kit.scan.copy")}</button>{said && <span className="note" role="status">{said}</span>}</>;
}

function Result({ text }: { text: string }) {
  const t = useCopy();
  const w = whatIsIt(text);
  return (
    <section className="sheet" id="scanned" aria-live="polite">
      {w.kind === "link" && (
        <>
          <h2>{t("kit.scan.linkTo")}<span className="scan-host">{w.url.hostname}</span></h2>
          <p className="scan-text">{text}</p>
          {w.url.username || w.url.password ? <p className="note" role="alert">{t("kit.scan.pretends", { host: w.url.hostname })}</p> : null}
          <p className="controls"><a className="btn" href={w.url.href} target="_blank" rel="noopener noreferrer">{t("kit.scan.open", { host: w.url.hostname })}</a><Copy text={text} /></p>
        </>
      )}
      {w.kind === "wifi" && (
        <>
          <h2>{t("kit.scan.wifi")}</h2>
          <dl className="kv">
            <dt>{t("kit.scan.network")}</dt><dd className="scan-text">{w.name || t("kit.scan.unnamed")}{w.hidden ? t("kit.scan.hidden") : ""}</dd>
            <dt>{t("kit.scan.password")}</dt><dd className="scan-text">{w.password || t("kit.scan.none")}</dd>
            <dt>{t("kit.scan.security")}</dt><dd>{w.security === "NOPASS" || w.security === "none" ? t("kit.scan.none") : w.security}</dd>
          </dl>
          <p className="note">{w.name ? t("kit.scan.join", { name: w.name }) : t("kit.scan.joinIt")}</p>
          <p className="controls">{w.password && <Copy text={w.password} label={t("kit.scan.copyPassword")} />}</p>
        </>
      )}
      {w.kind === "email" && (<><h2>{t("kit.scan.email")}</h2><p className="scan-text">{w.to}</p><p className="controls"><a className="btn" href={w.href}>{t("kit.scan.writeTo", { to: w.to })}</a><Copy text={w.to} /></p></>)}
      {w.kind === "phone" && (<><h2>{t("kit.scan.phone")}</h2><p className="scan-text">{w.number}</p><p className="controls"><a className="btn" href={w.href}>{t("kit.scan.call", { number: w.number })}</a><Copy text={w.number} /></p></>)}
      {w.kind === "text-message" && (<><h2>{t("kit.scan.sms")}</h2><p className="scan-text">{w.number}</p><p className="controls"><a className="btn" href={w.href}>{t("kit.scan.text", { number: w.number })}</a><Copy text={text} /></p></>)}
      {w.kind === "place" && (<><h2>{t("kit.scan.place")}</h2><p className="scan-text">{w.lat.toFixed(5)}, {w.lon.toFixed(5)}</p><p className="controls"><a className="btn" href={`geo:${w.lat},${w.lon}`}>{t("kit.scan.map")}</a><Copy text={`${w.lat}, ${w.lon}`} /></p></>)}
      {w.kind === "contact" && (<><h2>{t("kit.scan.contact", { name: w.name })}</h2><pre className="scan-text">{text}</pre><p className="controls"><Copy text={text} /></p></>)}
      {w.kind === "text" && (<><h2>{t("kit.scan.plain")}</h2><p className="scan-text">{text}</p><p className="controls"><Copy text={text} /></p></>)}
    </section>
  );
}

export default function ScanPage() {
  const t = useCopy();
  const prefs = useDeviceCapabilitiesStore((s) => s.userPreferences);
  const scan = useRef<ScanEl>(null);
  const [now, setNow] = useState<string | null>(null);
  const [list, setList] = useState<Read[]>(kept);
  useEffect(() => {
    const el = scan.current; if (!el) return;
    const on = (e: Event) => {
      const text = (e as CustomEvent<{ text: string }>).detail.text;
      setNow(text);
      setList((l) => { const next = [{ text, at: Date.now() }, ...l.filter((r) => r.text !== text)].slice(0, KEEP); keep(next); return next; });
    };
    el.addEventListener("scan", on);
    return () => el.removeEventListener("scan", on);
  }, []);
  const cameraOff = prefs.camera === false ? t("kit.scan.cameraOff") : undefined;

  return (
    <article className="scan">
      <p className="kicker">{app().name} · <b>{t("kit.scan.kicker")}</b></p>
      <h1>{t("kit.scan.title")}</h1>
      <p className="lede">{t("kit.scan.lede")}</p>

      <section className="sheet" id="scanner">
        <tc-scan ref={scan} off={cameraOff} />
        {now && <p className="controls"><button type="button" className="btn quiet" onClick={() => { setNow(null); void scan.current?.start(); }}>{t("kit.scan.another")}</button></p>}
      </section>

      {now && <Result text={now} />}

      {list.length > 0 && (
        <section className="sheet" id="lately">
          <h2>{t("kit.scan.lately")}</h2>
          <ul className="scan-list">
            {list.map((r) => (
              <li key={r.at + r.text}>
                <button type="button" className="linkish" onClick={() => setNow(r.text)}>{short(r.text)}</button> <span className="note">{ago(r.at)}</span>
              </li>
            ))}
          </ul>
          <p className="note">{t("kit.scan.kept", { n: KEEP })}</p>
          <p className="controls"><button type="button" className="btn quiet" onClick={() => { keep([]); setList([]); }}>{t("kit.scan.forget")}</button></p>
        </section>
      )}
    </article>
  );
}
