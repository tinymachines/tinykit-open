// The glossary helper at work: the part that reads a page's text for the terms of a glossary, marks them, and shows a
// term's definition under it when it is pressed. lib/glossary.ts finds the terms, lib/glossarypage.ts reads the page
// and marks them without changing it, lib/glossarystate.ts says whether it is on, and components/GlossaryToggle is
// the button. The frame mounts <GlossaryHost> for an app that names a glossary (APP.glossary), and only once the
// reader has turned the helper on: nothing here is loaded before that.
//
// The definition's box. It opens under the word, over the page (nothing moves), with the term, what it means and,
// when the glossary gives one, where to read more. The keyboard is put in it, so a screen reader reads it; Escape, a
// press anywhere else, or its own Close (44 px) shuts it, and the keyboard goes back to where it was. What it shows:
// the definition as plain text, or, for a glossary that says format: markdown, as the HTML the app's reader makes of
// it. The reader is the app's to name (`markdown`: a function that loads it), and the kit's own is lib/glossarymd
// (Markdown held to the kit's rule for Markdown from data: a tag shown as typed, a link only into this site or to a
// host the app listed, a picture only from this site). This file does not bring the Markdown reader itself: the frame
// loads it for every app with a glossary, and one whose definitions are plain text should ship none of it. The
// reader is loaded when a definition is first shown; until then, and with no reader named, Markdown is shown as its
// plain words. The link to read more is held by the address rule (lib/addressrule): a path of this site, or
// an https address of a listed host; any other is not shown.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { app } from "../app";
import { ownAddress, outsideHost } from "../lib/addressrule";
import { lang, onLang, useCopy } from "../lib/copy";
import { compile, readGlossary, type Glossary } from "../lib/glossary";
import { markNow, watchGlossary, type Opened } from "../lib/glossarypage";
import { scopeOf } from "../lib/glossarystate";
import { onLink } from "../lib/router";

/** where the reader for definitions written in Markdown is: a function that loads lib/glossarymd (or a file of the
 *  app's with the same glossaryMarkdown), written in the app's own src/app.ts */
export type MarkdownReader = () => Promise<{ glossaryMarkdown: (hosts?: readonly string[]) => (def: string) => string }>;

/** a glossary read from an address, once for the address */
const read = new Map<string, Promise<{ glossary: Glossary | null; problem: string }>>();
function load(src: string): Promise<{ glossary: Glossary | null; problem: string }> {
  let p = read.get(src);
  if (!p) {
    p = fetch(src, { credentials: "same-origin", headers: { accept: "application/json" } })
      .then(async (r) => { if (!r.ok) return { glossary: null, problem: `${src}: ${r.status}` }; const g = readGlossary(await r.json()); return { glossary: g.glossary, problem: g.problems[0]?.message ?? "" }; })
      .catch((e: unknown) => { read.delete(src); return { glossary: null, problem: String(e instanceof Error ? e.message : e) }; });
    read.set(src, p);
  }
  return p;
}

/** Reads a part of the page for a glossary's terms while its scope is on. name: the scope ("app" unless said). src:
 *  the glossary's address (JSON), or data: the glossary itself, as its file has it. root: the element whose text is
 *  read, or a function that gives it (the page's <main> unless said). hosts: the outside hosts a term's link may go
 *  to (none unless said). markdown: where the reader for definitions written in Markdown is (MarkdownReader). */
export function GlossaryScope({ name = "app", src, data, root, hosts, markdown }: { name?: string; src?: string; data?: unknown; root?: Element | null | (() => Element | null); hosts?: readonly string[]; markdown?: MarkdownReader }) {
  const s = scopeOf(name), on = useSyncExternalStore(s.subscribe, () => s.get().on, () => false), language = useSyncExternalStore(onLang, lang, () => "en");
  const [got, setGot] = useState<{ glossary: Glossary | null; problem: string } | null>(null);
  const [open, setOpen] = useState<Opened | null>(null);
  // the glossary: read when the helper is first on, and not before
  useEffect(() => {
    if (!on) return;
    let live = true;
    if (data !== undefined) { const g = readGlossary(data); setGot({ glossary: g.glossary, problem: g.problems[0]?.message ?? "" }); return; }
    if (src) void load(src).then((g) => { if (live) setGot(g); });
    return () => { live = false; };
  }, [on, src, data]);
  const matcher = useMemo(() => (got?.glossary ? compile(got.glossary, language) : null), [got, language]);
  useEffect(() => { if (got?.problem) s.publish({ problem: got.problem }); }, [got, s]);
  // the page, read while it is on
  useEffect(() => {
    const el = typeof root === "function" ? root() : root === undefined ? document.querySelector("main") : root;
    if (!on || !matcher || !el) return;
    const w = watchGlossary(el, matcher, {
      found: (found, stats) => { s.publish({ found, stats, ready: true, problem: "" }); setOpen((o) => (o && !o.range.startContainer.isConnected ? null : o)); },
      open: setOpen,
    });
    s.shower = w.show;
    return () => { w.stop(); s.shower = null; s.publish({ found: [], stats: null, ready: false }); setOpen(null); };
  }, [on, matcher, root, s]);
  return open && matcher ? createPortal(<Definition o={open} markdown={matcher.format === "markdown" ? markdown : undefined} hosts={hosts ?? []} onClose={() => setOpen(null)} />, document.body) : null;
}

/** a term's definition, in a box under the term */
function Definition({ o, markdown, hosts, onClose }: { o: Opened; markdown?: MarkdownReader; hosts: readonly string[]; onClose: () => void }) {
  const t = useCopy(), box = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  const before = useRef<HTMLElement | null>(null);
  /** shut by the reader from inside it (Escape, Close, its link): the keyboard goes back to where it was before the
   *  box took it, when that place is still there. Done before the box goes, while the keyboard is still in it. */
  const shut = () => {
    const el = box.current, to = before.current;
    if (el?.contains(document.activeElement) && to && to !== document.body && to.isConnected) to.focus({ preventScroll: true });
    onClose();
  };
  const { entry } = o, own = ownAddress(entry.link), host = own ? null : outsideHost(entry.link), more = own ?? (host && hosts.includes(host) && /^https:/i.test(entry.link!.trim()) ? entry.link!.trim() : null);
  // under the word, inside the page's width
  useLayoutEffect(() => {
    const r = o.range.getBoundingClientRect(), wide = document.documentElement.clientWidth, width = Math.min(360, wide - 16);
    setAt({ left: Math.max(8, Math.min(r.left, wide - width - 8)) + window.scrollX, top: r.bottom + window.scrollY + 6, width });
  }, [o]);
  // Markdown, when the glossary is written in it and the app named its reader: loaded when a definition is first
  // shown; its plain words until then, and if the reader cannot be had
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    setHtml(null);
    if (!markdown) return;
    let live = true;
    void markdown().then((m) => { if (live) setHtml(m.glossaryMarkdown(hosts)(entry.def)); }).catch(() => { /* its plain words stay */ });
    return () => { live = false; };
  }, [markdown, hosts, entry.def]);
  useEffect(() => {
    if (!at) return;
    const el = box.current;
    if (!el?.contains(document.activeElement)) before.current = document.activeElement as HTMLElement | null;
    markNow(window, o.range);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest" });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); shut(); } };
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    const size = () => onClose();
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", size);
    return () => {
      document.removeEventListener("keydown", key, true); document.removeEventListener("pointerdown", away, true); window.removeEventListener("resize", size);
      markNow(window, null);
    };
    // shut reads the box and the place the keyboard was through refs: it need not start this again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, o, onClose]);
  return (
    <div ref={box} className="gl-pop" data-k="glossary-pop" data-term={entry.id} data-glossary="off" role="dialog" aria-modal="false" aria-label={entry.term} tabIndex={-1}
      style={{ left: at?.left ?? 0, top: at?.top ?? 0, width: at?.width, visibility: at ? "visible" : "hidden" }}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) onClose(); }}>
      <p className="gl-term">{entry.term}</p>
      {html !== null ? <div className="gl-def md" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="gl-def">{entry.def}</p>}
      {more ? <p className="gl-more"><a href={more} {...(own ? { onClick: (e: React.MouseEvent<HTMLAnchorElement>) => { shut(); onLink(e); } } : { rel: "noopener noreferrer" })}>{t("kit.glossary.more")}</a></p> : null}
      <button type="button" className="gl-close" aria-label={t("kit.glossary.close")} onClick={shut}>
        <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M2 2L10 10M10 2L2 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}

/** The app's own helper, for the frame: the glossary the app names (APP.glossary), read over the page's <main> (or
 *  the element its root names). */
export default function GlossaryHost() {
  const g = app().glossary, cfg = typeof g === "string" ? { src: g } : g;
  const root = useMemo(() => (cfg?.root ? () => document.querySelector(cfg.root!) : undefined), [cfg?.root]);
  if (!cfg?.src) return null;
  return <GlossaryScope name="app" src={cfg.src} root={root} hosts={cfg.hosts} markdown={cfg.markdown} />;
}
