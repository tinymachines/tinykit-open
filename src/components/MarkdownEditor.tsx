// A Markdown editor for a form: a labelled textarea with a toolbar (bold, italic, a heading, a list, a numbered list,
// a link, code, a quote; Ctrl or Cmd with B, I and K too) and a preview through the kit's Markdown in its safe mode
// (the text is a reader's: its HTML is shown as text and a link goes only to an http, https, mailto or in-site
// address). On a wide screen the text and the preview sit side by side; on a phone, Write and Preview take turns.
// Each edit goes through the browser's own editing where it can, so Undo takes it back. The textarea is a real form
// field (`name`), so a plain form posts it.
//
//   <MarkdownEditor id="notes" label="Notes" name="notes" value={notes} onChange={setNotes} hint="Markdown: **bold**, - a list, [a link](https://...)" />
//
// The toolbar is one Tab stop, not eight before the field. Tab comes to the tool last used (Bold at first), the arrow
// keys move along the tools and round the ends, Home and End go to the first and the last, and Tab goes on to Write
// and Preview and the field (the toolbar pattern: one stop, arrows inside).
import { useRef, useState } from "react";
import { useCopy } from "../lib/copy";
import { link, prefixLines, wrap, type Edit } from "../lib/mdedit";
import { Markdown } from "./Markdown";

export function MarkdownEditor({ id, label, value, onChange, name, rows = 10, hint, maxLength, placeholder, math = false }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** the form field's name, for a plain form */
  name?: string;
  rows?: number;
  /** a line under the label */
  hint?: string;
  maxLength?: number;
  placeholder?: string;
  /** the preview sets $TeX$ as mathematics (components/Markdown's math) */
  math?: boolean;
}) {
  const t = useCopy();
  const ta = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  // the one tool Tab comes to; the arrow keys move it
  const [tool, setTool] = useState(0);
  const bar = useRef<HTMLSpanElement>(null);
  const apply = (f: (text: string, s: number, e: number) => Edit) => {
    const el = ta.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const next = f(el.value, s, e);
    // the browser's own editing, so Undo takes it back: replace the whole text as one insert where it allows it
    el.focus();
    el.setSelectionRange(0, el.value.length);
    const done = typeof document.execCommand === "function" && document.execCommand("insertText", false, next.text);
    if (!done || el.value !== next.text) { el.value = next.text; onChange(next.text); }
    el.setSelectionRange(next.start, next.end);
  };
  const tools: { k: string; label: string; key?: string; run: () => void }[] = [
    { k: "bold", label: t("kit.mdedit.bold"), key: "b", run: () => apply((x, s, e) => wrap(x, s, e, "**", t("kit.mdedit.boldWord"))) },
    { k: "italic", label: t("kit.mdedit.italic"), key: "i", run: () => apply((x, s, e) => wrap(x, s, e, "_", t("kit.mdedit.italicWord"))) },
    { k: "heading", label: t("kit.mdedit.heading"), run: () => apply((x, s, e) => prefixLines(x, s, e, "## ")) },
    { k: "list", label: t("kit.mdedit.list"), run: () => apply((x, s, e) => prefixLines(x, s, e, "- ")) },
    { k: "numbered", label: t("kit.mdedit.numbered"), run: () => apply((x, s, e) => prefixLines(x, s, e, "", true)) },
    { k: "link", label: t("kit.mdedit.link"), key: "k", run: () => apply((x, s, e) => link(x, s, e, t("kit.mdedit.linkWords"))) },
    { k: "code", label: t("kit.mdedit.code"), run: () => apply((x, s, e) => wrap(x, s, e, "`", t("kit.mdedit.codeWord"))) },
    { k: "quote", label: t("kit.mdedit.quote"), run: () => apply((x, s, e) => prefixLines(x, s, e, "> ")) },
  ];
  const ICON: Record<string, string> = { bold: "B", italic: "I", heading: "H", list: "•", numbered: "1.", link: "↗", code: "</>", quote: "❝" };
  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const tool = tools.find((x) => x.key === e.key.toLowerCase());
    if (tool) { e.preventDefault(); tool.run(); }
  };
  const along = (e: React.KeyboardEvent<HTMLSpanElement>) => {
    const n = tools.length;
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (tool + 1) % n : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (tool + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (to == null || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    setTool(to);
    bar.current?.querySelectorAll<HTMLButtonElement>("button.md-tool")[to]?.focus();
  };
  const count = maxLength ? t("kit.mdedit.left", { n: Math.max(0, maxLength - value.length) }) : "";
  return (
    <div className={`md-editor show-${tab}`} data-k="md-editor">
      <label htmlFor={id} className="md-label">{label}</label>
      {hint ? <p className="md-hint" id={`${id}-hint`}>{hint}</p> : null}
      <div className="md-bar">
        <span ref={bar} className="md-tools" role="toolbar" aria-label={t("kit.mdedit.tools", { label })} aria-controls={id} aria-orientation="horizontal" onKeyDown={along}>
          {tools.map((x, i) => <button key={x.k} type="button" className={`md-tool ${x.k}`} title={x.key ? `${x.label} (Ctrl+${x.key.toUpperCase()})` : x.label} aria-label={x.label}
            tabIndex={i === tool ? 0 : -1} onFocus={() => setTool(i)}
            onMouseDown={(e) => e.preventDefault()} onClick={x.run} disabled={tab === "preview"}>{ICON[x.k]}</button>)}
        </span>
        <span className="seg md-tabs" role="group" aria-label={t("kit.mdedit.view")}>
          <button type="button" aria-pressed={tab === "write"} onClick={() => setTab("write")}>{t("kit.mdedit.write")}</button>
          <button type="button" aria-pressed={tab === "preview"} onClick={() => setTab("preview")}>{t("kit.mdedit.preview")}</button>
        </span>
      </div>
      <div className="md-panes">
        <textarea ref={ta} id={id} name={name} rows={rows} value={value} maxLength={maxLength} placeholder={placeholder} spellCheck
          aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} onKeyDown={keys} />
        <div className="md-preview" aria-label={t("kit.mdedit.preview")} role="region" aria-live="off">
          {value.trim() ? <Markdown md={value} safe math={math} /> : <p className="note">{t("kit.mdedit.nothing")}</p>}
        </div>
      </div>
      {count ? <p className="md-count note">{count}</p> : null}
    </div>
  );
}
