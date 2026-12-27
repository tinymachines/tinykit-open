// What is kept on this device for one tool (lib/shelf.ts), for every tool that keeps things: how many and how big,
// how many are kept under another account (a count, never names), how much room this browser gives and whether it
// has agreed to keep them, that anyone on this browser can read them; the list, each a link to open it and a Delete
// that asks for a hold; a filter once there are six or more; a backup as one file and bringing one back; and a hold to
// delete them all. Nothing here reaches the network: the shelf never does, and a backup is made and read on the device.
//
//   <DeviceShelf shelf="youtube-transcript" unit={["transcript", "transcripts"]} hrefOf={(h) => `/osint/youtube?v=${h.id}`}
//     empty="Nothing kept on this device yet." backupName="myapp-transcripts" />
import "../widgets/jsx";
import "../widgets/tc-hold.js";
import "../widgets/tc-pick.js";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { app } from "../app";
import { shelf as shelfOf, useShelf, usage, ShelfFull, type ImportCounts, type ShelfHead, type Usage } from "../lib/shelf";
import { download } from "../lib/download";
import { fold } from "../lib/typeahead";
import { usePaged } from "../lib/paged";
import { onLink } from "../lib/router";
import { ago } from "../lib/ago";
import { Paging } from "./Table";
import { WorkButton } from "./WorkButton";
import { t as copy, useCopy } from "../lib/copy";

/** bytes in the words people read: 412 KB, 1.2 GB */
const shelfBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(1)} GB`);

/** the local date, YYYY-MM-DD, for a backup's name */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** The title with what the filter matched marked, as the type-ahead marks it (when folding kept the letters in place). */
/** what bringing a backup back refused, by reason, in words; empty when nothing was */
const whyNot = (r: Pick<ImportCounts, "refused" | "unreadable">) => [
  r.refused ? copy("kit.files.shelf.refused", { n: r.refused }) : "",
  r.unreadable ? copy("kit.files.shelf.unreadable", { n: r.unreadable }) : "",
].filter(Boolean).join(" ");

function Marked({ text, q }: { text: string; q: string }) {
  const f = fold(text), at = q ? f.indexOf(fold(q)) : -1;
  if (at < 0 || f.length !== text.length) return <>{text}</>;
  const end = at + fold(q).length;
  return <>{text.slice(0, at)}<mark>{text.slice(at, end)}</mark>{text.slice(end)}</>;
}

interface Said { text: string; alert?: boolean }

export function DeviceShelf<M>(p: {
  shelf: string;
  /** default "Kept on this device" */
  heading?: string;
  /** what one record is, singular and plural: ["transcript", "transcripts"] */
  unit: [string, string];
  /** an in-app href (followed through onLink) */
  hrefOf: (h: ShelfHead<M>) => string;
  /** the id of the one open now: its link is aria-current="page" */
  current?: string;
  /** the line under a title; default "{sub}. Kept {ago}." (each row's bytes are in its data-size, and the count line
   *  above gives the total) */
  lineOf?: (h: ShelfHead<M>) => ReactNode;
  /** what an empty shelf says */
  empty: string;
  /** a backup's name before its date: "myapp-transcripts" makes myapp-transcripts-2026-10-24.json */
  backupName: string;
  headingLevel?: 2 | 3;
  /** what the filter looks in, for its "none" line; default "its title or the line under it" */
  filterWhat?: string;
  /** said after "Deleted from this device.": what a delete does not touch */
  afterDelete?: string;
}) {
  const t = useCopy();
  const { heads, hidden, open, error } = useShelf<M>(p.shelf);
  // the limits the app gave shelf(name) stay with the name (lib/shelf), so bringing a backup back keeps to them
  const s = useMemo(() => shelfOf<unknown, M>(p.shelf), [p.shelf]);
  const [use, setUse] = useState<Usage | null>(null);
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // a new word on the status line clears what the last import refused, so that alert never outlives its moment
  const say = (x: Said | null) => { setSaid(x); setRefused(null); };
  const root = useRef<HTMLElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const focusAfter = useRef<{ gone: string | null; next: string | null } | null>(null);
  const keptIt = useRef<string | null>(null);
  const [one, many] = p.unit;
  const name = (n: number) => (n === 1 ? one : many);

  useEffect(() => { let dead = false; void usage(p.shelf).then((u) => { if (!dead) setUse(u); }).catch(() => {}); return () => { dead = true; }; }, [p.shelf, heads]);
  // after a delete, the focus goes to the next row's link, or the heading when there is none
  useEffect(() => {
    const f = focusAfter.current;
    if (!f || !heads || (f.gone && heads.some((h) => h.id === f.gone))) return;
    focusAfter.current = null;
    const a = f.next ? [...(root.current?.querySelectorAll<HTMLAnchorElement>("ul.records a[data-id]") ?? [])].find((x) => x.dataset.id === f.next) : null;
    (a ?? head.current)?.focus();
  }, [heads]);

  // Delete reveals the hold in its place: the focus goes to the hold; Keep it puts it back on that row's Delete
  useEffect(() => {
    const rowOf = (id: string) => [...(root.current?.querySelectorAll<HTMLLIElement>("ul.records li[data-id]") ?? [])].find((li) => li.dataset.id === id);
    if (asking) { rowOf(asking)?.querySelector("tc-hold")?.shadowRoot?.querySelector("button")?.focus(); return; }
    const back = keptIt.current;
    keptIt.current = null;
    if (back) rowOf(back)?.querySelector<HTMLButtonElement>("button.shelf-del")?.focus();
  }, [asking]);

  const all = heads ?? [];
  const total = all.reduce((n, h) => n + (h.size || 0), 0);
  const term = all.length >= 6 ? q.trim() : "";
  const rows = term ? all.filter((h) => fold(`${h.title} ${h.sub ?? ""}`).includes(fold(term))) : all;
  const paged = usePaged(rows, 25, (h) => h.id);
  const H = p.headingLevel === 3 ? "h3" : "h2";

  const remove = async (h: ShelfHead<M>) => {
    const i = paged.shown.findIndex((x) => x.id === h.id);
    const next = paged.shown[i + 1]?.id ?? paged.shown[i - 1]?.id ?? null;
    try {
      focusAfter.current = { gone: h.id, next };
      await s.remove(h.id);
      setAsking(null);
      say({ text: `${t("kit.files.shelf.deleted")}${p.afterDelete ? ` ${p.afterDelete}` : ""}` });
    } catch (e) { focusAfter.current = null; say({ text: e instanceof Error ? e.message : String(e), alert: true }); }
  };
  const clearAll = async () => {
    try {
      focusAfter.current = { gone: null, next: null };
      await s.clear();
      setQ(""); setAsking(null);
      say({ text: t("kit.files.shelf.cleared") });
    } catch (e) { focusAfter.current = null; say({ text: e instanceof Error ? e.message : String(e), alert: true }); }
  };
  const backup = async () => {
    const file = `${p.backupName}-${today()}.json`;
    try {
      download(await s.exportAll(), file, "application/json");
      say({ text: t("kit.files.shelf.saved", { file }) });
    } catch (e) { say({ text: e instanceof Error ? e.message : String(e), alert: true }); }
  };
  const bringBack = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    say(null);
    try {
      const r = await s.importAll(f);
      const n = r.added + r.replaced;
      const here = r.same ? t("kit.files.shelf.alreadyHere", { n: r.same }) : "";
      say({ text: n ? (here ? t("kit.files.shelf.restoredAnd", { n, unit: name(n), here }) : t("kit.files.shelf.restored", { n, unit: name(n) }))
        : here ? t("kit.files.shelf.nothingNew", { here }) : t("kit.files.shelf.nothingIn", { file: f.name }) });
      const why = whyNot(r);
      if (why) setRefused(why);
    } catch (e) {
      say({ text: e instanceof Error ? e.message : String(e), alert: true });
      // the shelf filled partway: what it refused before then is said too, so no part of the file goes unmentioned
      const why = e instanceof ShelfFull && e.sofar ? whyNot(e.sofar) : "";
      if (why) setRefused(why);
    }
  };

  // iOS and iPadOS (which says it is a Mac, but has a touch screen), in Safari and not from the Home Screen
  const ios = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
    && (navigator as Navigator & { standalone?: boolean }).standalone === false;

  return (
    <section className="shelf" ref={root} aria-labelledby={`shelf-${p.shelf}`}>
      <H id={`shelf-${p.shelf}`} ref={head} tabIndex={-1}>{p.heading ?? t("kit.files.shelf.heading")}</H>
      {!open ? (
        <p className="offline" role="alert">{error ?? t("kit.files.shelf.closed")}</p>
      ) : (
        <>
          {heads === null ? null : all.length ? (
            <p className="note shelf-count">{t("kit.files.shelf.count", { n: all.length, unit: name(all.length), size: shelfBytes(total) })}</p>
          ) : (
            <p className="note shelf-count">{p.empty}</p>
          )}
          {hidden > 0 && <p className="note shelf-hidden">{t("kit.files.shelf.hidden", { n: hidden })}</p>}
          {use && (
            <p className="note shelf-room">
              {use.quota ? `${t("kit.files.shelf.using", { mine: shelfBytes(use.mine), quota: shelfBytes(use.quota) })} ` : ""}
              {use.persisted ? t("kit.files.shelf.persisted")
                : ios ? t("kit.files.shelf.mayClearIos", { app: app().name }) : t("kit.files.shelf.mayClear")}
            </p>
          )}
          <p className="note">{t("kit.files.shelf.anyone")}</p>
          {error && <p className="offline" role="alert">{error}</p>}

          {all.length >= 6 && (
            <>
              <form className="controls filters" role="search" onSubmit={(e) => e.preventDefault()}>
                <label>{t("kit.files.shelf.find")} <input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
              </form>
              <p className="note" role="status">{term ? (rows.length ? t("kit.files.shelf.matched", { n: rows.length, all: all.length, unit: many }) : t("kit.files.shelf.noMatch", { unit: one, q: term, where: p.filterWhat ?? t("kit.files.shelf.filterWhat") })) : ""}</p>
            </>
          )}

          {paged.shown.length > 0 && (
            <ul className="records">
              {paged.shown.map((h) => (
                <li key={h.id} data-id={h.id} data-size={h.size}>
                  <a href={p.hrefOf(h)} onClick={onLink} data-id={h.id} aria-current={p.current === h.id ? "page" : undefined}><b><Marked text={h.title} q={term} /></b></a>
                  <small>{p.lineOf ? p.lineOf(h) : <>{h.sub ? `${h.sub}. ` : ""}{t("kit.files.shelf.kept")} <time dateTime={h.at} title={h.at}>{ago(h.at)}</time>{t("kit.files.shelf.keptEnd")}</>}</small>
                  <span className="controls shelf-row">
                    {asking === h.id ? (
                      <>
                        <tc-hold duration="1200" onconfirm={() => void remove(h)}>{t("kit.files.shelf.holdDelete")}</tc-hold>
                        <button type="button" className="btn solid" onClick={() => { keptIt.current = h.id; setAsking(null); }}>{t("kit.files.shelf.keep")}</button>
                      </>
                    ) : (
                      <button type="button" className="btn quiet shelf-del" aria-label={t("kit.files.shelf.deleteLabel", { title: h.title })} onClick={() => setAsking(h.id)}>{t("kit.files.shelf.delete")}</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Paging p={paged} unit={p.unit} />

          {/* the status line is always there, so a screen reader hears each change of its words */}
          <p className="note shelf-said" role="status">{said && !said.alert ? said.text : ""}</p>
          {said?.alert && <p className="offline" role="alert">{said.text}</p>}
          {refused && <p className="offline" role="alert">{refused}</p>}

          {all.length > 0 && (
            <div className="controls shelf-acts">
              <tc-hold key={all.length} duration="2000" onconfirm={() => void clearAll()}>{t("kit.files.shelf.holdDeleteAll", { n: all.length })}</tc-hold>
            </div>
          )}
          <div className="shelf-backup" role="group" aria-labelledby={`shelf-${p.shelf}-backup`}>
            <p className="note" id={`shelf-${p.shelf}-backup`}><b>{t("kit.files.shelf.backup")}</b> {t("kit.files.shelf.backupNote")}</p>
            <div className="controls shelf-acts">
              {all.length > 0 && <WorkButton label={t("kit.files.shelf.save")} working={t("kit.files.shelf.saving")} done="" onPress={backup} />}
            </div>
            <tc-pick label={t("kit.files.shelf.restore")} accept=".json" onpick={(e) => void bringBack(e.detail.files)} />
          </div>
        </>
      )}
    </section>
  );
}
