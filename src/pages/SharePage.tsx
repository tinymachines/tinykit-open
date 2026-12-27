// /share: where the phone's Share menu lands when a reader shares a link or some text to an app (manifest
// share_target, GET ?title&text&url). The item goes in this device's inbox, the address drops the query so a reload
// does not add it twice, and the inbox is listed below.
import { app } from "../app";
import { useEffect, useState } from "react";
import { onLink } from "../lib/router";
import { addShared, clearInbox, readInbox, removeShared, type Shared } from "../lib/inbox";
import { ago } from "../lib/ago";
import { takeShared } from "../lib/files";
import { useCopy } from "../lib/copy";

// StrictMode runs effects twice in development; a share must land once.
let taken = "";
function take(): Shared | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("title") && !q.has("text") && !q.has("url") && !q.has("files")) return null;
  if (taken === location.search) return null;
  taken = location.search;
  const files = Number(q.get("files") ?? 0);
  const item = addShared(q.get("title") ?? "", q.get("text") ?? "", q.get("url") ?? "", files);
  history.replaceState(null, "", "/share");   // same page, so no navigation event
  return item;
}

/** The app's own link opens inside the app; anything else in a new tab. */
function Link({ url }: { url: string }) {
  let u: URL | null = null;
  try { u = new URL(url); } catch { return <span>{url}</span>; }
  if (u.host === location.host && !u.pathname.startsWith("/kiosks")) return <a href={u.pathname + u.search} onClick={onLink}>{url}</a>;
  return <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>;
}

export default function SharePage() {
  const t = useCopy();
  const [fresh] = useState(take);
  const [items, setItems] = useState(readInbox);
  const [moved, setMoved] = useState<number | null>(null);
  const mine = app().yourFiles;
  // in an app with Your files, shared files go there (and to the account, signed in)
  useEffect(() => { if (mine) void takeShared().then(setMoved).catch(() => setMoved(0)); }, [mine]);
  const now = Date.now();
  const where = mine ? t("kit.share.yourFiles") : t("kit.share.files");
  const name = app().name;
  const filesHref = mine ?? "/files?in=shared";
  return (
    <article>
      <p className="kicker">{name} · <b>{t("kit.share.kicker", { app: name })}</b></p>
      <h1>{t("kit.share.heading", { app: name })}</h1>
      <p className="lede">{t("kit.share.lede", { app: name })} {mine ? <>{t("kit.share.toFilesBefore")} <a href={mine} onClick={onLink}>{t("kit.share.yourFiles")}</a>{t("kit.share.toFilesAfter")}</> : t("kit.share.local")}</p>
      {fresh && <p className="offline" role="status">{t("kit.share.added", { what: fresh.title || fresh.url || fresh.text.slice(0, 80) || t("kit.share.addedFiles", { n: fresh.files ?? 0, where }) })}</p>}
      {mine && fresh?.files ? <p><a className="btn" href={mine} onClick={onLink}>{t(moved === null ? "kit.share.keeping" : "kit.share.openIn", { n: fresh.files })}</a></p> : null}
      {items.length === 0 ? (
        <section className="sheet"><h3>{t("kit.share.empty.title")}</h3><p>{t("kit.share.empty.before")} <b>{name}</b> {t("kit.share.empty.after")}</p></section>
      ) : (
        <>
          <ul className="inbox">
            {items.map((s) => (
              <li key={s.at} className="sheet">
                {s.title && <b>{s.title}</b>}
                {s.text && <p>{s.text}</p>}
                {s.url && <p className="inbox-url"><Link url={s.url} /></p>}
                {s.files ? <p><a href={filesHref} onClick={onLink}>{t("kit.share.filesIn", { n: s.files, where })}</a></p> : null}
                <p className="controls">
                  <time className="note" dateTime={s.at} title={s.at}>{ago(s.at, now)}</time>
                  <button type="button" className="btn quiet" onClick={() => { removeShared(s.at); setItems(readInbox()); }}>{t("kit.share.remove")}</button>
                </p>
              </li>
            ))}
          </ul>
          <p><button type="button" className="btn quiet" onClick={() => { clearInbox(); setItems([]); }}>{t("kit.share.removeAll")}</button></p>
        </>
      )}
    </article>
  );
}
