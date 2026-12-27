// A notebook: a shelf of documents or dated entries with one open at a time, rendered with components/Markdown, a
// link of its own for each entry (?entry=<name>, so a reader can send one), its figures under the text, and the class
// of what it says where the entry gives one (never blurred). Fed by data, not by files in the app: the list, and a
// `read(name)` that answers the entry's Markdown, so an app hands it its API.
//
// The Markdown is set as HTML (components/Markdown), so it must be the app's own: a lab's notes, a bench's documents,
// never what a visitor typed. marked is the optional peer Markdown needs; an app that uses this installs it.
import { useEffect, useRef, useState } from "react";
import { navigate, useSearch, withQuery } from "../lib/router";
import { useCopy } from "../lib/copy";
import { Markdown } from "./Markdown";

export interface NotebookEntry {
  /** what read() is asked for, and what the entry's link carries */
  name: string;
  /** shown in the list; the name when left out */
  title?: string;
  /** one line about it */
  line?: string;
  /** when it was written, as the app has it (an ISO date sorts and reads well) */
  date?: string;
  /** its size in bytes, said in KB */
  size?: number;
  /** the class of what it says; said beside the title and over the open entry */
  kind?: "measured" | "inferred" | "model";
  /** pictures that belong to it, drawn under its text */
  figures?: { src: string; alt: string; caption?: string }[];
}

export function Notebook({ entries, read, label, param = "entry", link, fromData, outside }: {
  entries: NotebookEntry[];
  /** the entry's Markdown; a rejection is said in the entry's place, with a way to try again */
  read: (name: string) => Promise<string>;
  /** the shelf's name for a screen reader: "The bench's documents" */
  label: string;
  /** the address's key for the open entry; two notebooks on one page take two */
  param?: string;
  /** where a link inside an entry goes (components/Markdown's `link`) */
  link?: (href: string) => { page?: string; url?: string };
  /** the Markdown comes from data and is held as such (components/Markdown's `fromData` and `outside`) */
  fromData?: boolean;
  outside?: string[];
}) {
  const t = useCopy();
  const open = useSearch().get(param);
  const entry = entries.find((e) => e.name === open) ?? null;
  const kept = useRef(new Map<string, string>());
  const [got, setGot] = useState<{ name: string; md?: string; fail?: string } | null>(null);
  const [tries, setTries] = useState(0);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!entry) { setGot(null); return; }
    const name = entry.name, had = kept.current.get(name);
    if (had !== undefined) { setGot({ name, md: had }); return; }
    let gone = false;
    setGot({ name });
    read(name).then((md) => { kept.current.set(name, md); if (!gone) setGot({ name, md }); },
                    (e) => { if (!gone) setGot({ name, fail: e instanceof Error ? e.message : String(e) }); });
    return () => { gone = true; };
  }, [entry?.name, tries]);   // eslint-disable-line react-hooks/exhaustive-deps
  // an entry opened by a press takes the focus at its heading, so a keyboard and a screen reader land on it
  const pressed = useRef(false);
  useEffect(() => { if (pressed.current && got?.md !== undefined) { pressed.current = false; head.current?.focus(); } }, [got]);
  const go = (e: React.MouseEvent, name: string | null) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault(); pressed.current = true;
    navigate(withQuery({ [param]: name }), { scroll: false });
  };
  const kind = (k?: NotebookEntry["kind"]) => (k ? <span className="tc-nb-kind nb-kind" data-kind={k}>{t(`kit.notebook.kind.${k}`)}</span> : null);
  const meta = (e: NotebookEntry) => [e.date ? <time key="d" dateTime={e.date}>{e.date}</time> : null, e.size != null ? <span key="s">{t("kit.notebook.size", { kb: Math.max(1, Math.round(e.size / 1024)) })}</span> : null].filter(Boolean);
  return (
    // tc-nb; the old nb names ride along for this one release (an app's check may still look for them)
    <div className="tc-nb nb" data-k="notebook" data-open={entry?.name ?? ""}>
      <nav className="tc-nb-shelf nb-shelf" aria-label={label}>
        {entries.length === 0 ? <p className="note">{t("kit.notebook.none")}</p> : (
          <ul className="tc-nb-list nb-list">
            {entries.map((e) => (
              <li key={e.name}>
                <a href={withQuery({ [param]: e.name })} aria-current={e.name === entry?.name ? "true" : undefined} data-entry={e.name} onClick={(ev) => go(ev, e.name)}>
                  <b>{e.title ?? e.name}</b>{kind(e.kind)}
                  {e.line ? <span className="tc-nb-line nb-line">{e.line}</span> : null}
                  {meta(e).length ? <small>{meta(e)}</small> : null}
                </a>
              </li>
            ))}
          </ul>
        )}
      </nav>
      <section className="tc-nb-page nb-page" aria-live="polite" data-k="nb-page" data-state={!entry ? "none" : got?.md !== undefined ? "open" : got?.fail ? "failed" : "reading"}>
        {!entry ? <p className="note">{entries.length ? t("kit.notebook.pick") : ""}</p> : (
          <>
            <p className="tc-nb-top nb-top">
              <a className="tc-nb-back nb-back" href={withQuery({ [param]: null })} onClick={(ev) => go(ev, null)}>{t("kit.notebook.all")}</a>
              {kind(entry.kind)}{meta(entry)}
            </p>
            <h2 ref={head} tabIndex={-1} className="tc-nb-title nb-title">{entry.title ?? entry.name}</h2>
            {got?.name === entry.name && got.md !== undefined ? <Markdown md={got.md} link={link} fromData={fromData} outside={outside} />
              : got?.name === entry.name && got.fail ? (
                <p className="offline" role="alert">{t("kit.notebook.failed", { why: got.fail })}{" "}
                  <button type="button" className="btn quiet" onClick={() => setTries(tries + 1)}>{t("kit.notebook.again")}</button></p>
              ) : <p className="note" role="status">{t("kit.notebook.reading")}</p>}
            {entry.figures?.length ? (
              <div className="tc-nb-figs nb-figs" data-k="nb-figs">
                {entry.figures.map((f) => <figure key={f.src}><img src={f.src} alt={f.alt} loading="lazy" />{f.caption ? <figcaption>{f.caption}</figcaption> : null}</figure>)}
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
