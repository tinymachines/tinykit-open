// /theme: how an app looks on this device. Pick a theme, set the text size and the reading font, build your own with
// a live contrast check, save it, share it as a link. A link someone shared (/theme?t=…) shows its theme on the spot,
// to keep or not. Everything goes through lib/theme.ts, which checks every value and refuses a theme whose text would
// be too faint to read.
import { app } from "../app";
import { here } from "../lib/vignette";
import { useEffect, useRef, useState } from "react";
import {
  pair, BUILT_IN, CREST, builtIn, MAX_CUSTOM, TOKENS, byId, checks, current, fromShare, newId, readable, setPreview, setTheme, shareUrl, themeEdge, useTheme,
  type Edge, type Read, type Theme, type TokenId,
  defaultZoom,
} from "../lib/theme";
import { useAccount } from "../lib/account";
import { ShareButton } from "../components/ShareButton";
import { tc, useCopy } from "../lib/copy";

// the words of a colour, a contrast check and a built-in theme in the reader's language; a theme of the reader's own
// keeps its name
const tokLabel = (id: string, en: string) => tc(`kit.theme.tokens.${id}.label`, en);
const themeName = (th: { id: string; name: string }) => tc(`kit.theme.names.${th.id}`, th.name);
import "../widgets/tc-dial.js";
import "../widgets/tc-hold.js";

/** Change the theme state (setTheme carries it to the account, for every app). */
function commit(p: Parameters<typeof setTheme>[0]) {
  setTheme(p);
}

/** A theme in miniature: its page, a panel, text, and the brand. Drawn in its own colours. */
function Swatch({ t }: { t: Theme }) {
  const k = t.colors;
  return (
    <span className="swatch" aria-hidden="true" style={{ background: k.ground }}>
      <span style={{ background: k.sheet, borderTop: `4px solid ${k.brand}` }}>
        <b style={{ color: k.ink }}>Aa</b><i style={{ background: k.mute }} /><i style={{ background: k.line }} />
      </span>
      <em style={{ background: k.brandBg }} />
    </span>
  );
}

function Checks({ t: theme }: { t: Theme }) {
  const t = useCopy();
  const list = checks(theme), bad = list.filter((c) => !c.ok);
  return (
    <div className="checks" aria-live="polite">
      <p className={bad.length ? "offline" : "note"}>{bad.length ? t("kit.theme.faint", { n: bad.length }) : t("kit.theme.allReadable")}</p>
      <ul>
        {list.map((c) => (
          <li key={c.what} className={c.ok ? "ok" : "bad"}>
            <b>{c.ok ? t("kit.theme.passes") : t("kit.theme.tooFaint")}</b><span>{tc(`kit.theme.checks.${c.id}`, c.what)}</span><span className="nowrap">{t("kit.theme.ratio", { ratio: c.ratio.toFixed(1), need: c.need })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ColorRow({ id, t: theme, set }: { id: TokenId; t: Theme; set: (id: TokenId, v: string) => void }) {
  const t = useCopy();
  const info = TOKENS.find((x) => x.id === id)!;
  const [text, setText] = useState(theme.colors[id]);
  useEffect(() => setText(theme.colors[id]), [theme.colors, id]);
  return (
    <div className="color-row">
      <input type="color" value={theme.colors[id]} onChange={(e) => set(id, e.target.value)} aria-label={t("kit.theme.colourOf", { label: tokLabel(id, info.label) })} />
      <label><b>{tokLabel(id, info.label)}</b><small>{tc(`kit.theme.tokens.${id}.what`, info.what)}</small>
        <input type="text" value={text} spellCheck={false} maxLength={7} aria-label={t("kit.theme.hexOf", { label: tokLabel(id, info.label) })}
          onChange={(e) => { setText(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) set(id, e.target.value.toLowerCase()); }} />
      </label>
    </div>
  );
}

/** Where the page meets the footer (Theme.edge): the wave with a crest, a straight line in a colour or plain, or no
 *  line. The colour input is the crest's or the line's; a plain line and no line have none to pick. */
function EdgeRow({ t: theme, set }: { t: Theme; set: (e: Edge | undefined) => void }) {
  const t = useCopy();
  const e = themeEdge(theme);
  const choice = e.kind === "none" ? "none" : e.kind === "line" ? (e.color ? "line-color" : "line") : "wave";
  const color = e.color ?? (e.kind === "line" ? theme.colors.line : CREST);
  // the wave asked for is set outright (before, it was left to the app's default, which stopped being the wave)
  const choose = (v: string) => set(v === "none" ? { kind: "none" } : v === "line" ? { kind: "line" } : v === "line-color" ? { kind: "line", color } : { kind: "wave", ...(e.kind === "wave" && e.color ? { color: e.color } : {}) });
  return (
    <div className="color-row">
      <input type="color" value={color} disabled={choice === "none" || choice === "line"} onChange={(ev) => set({ kind: e.kind === "none" ? "wave" : e.kind, color: ev.target.value })} aria-label={t("kit.theme.edge.colour")} />
      <label><b>{t("kit.theme.edge.label")}</b><small>{t("kit.theme.edge.what")}</small>
        <select value={choice} aria-label={t("kit.theme.edge.label")} onChange={(ev) => choose(ev.target.value)}>
          <option value="wave">{t("kit.theme.edge.wave")}</option>
          <option value="line-color">{t("kit.theme.edge.lineColour")}</option>
          <option value="line">{t("kit.theme.edge.line")}</option>
          <option value="none">{t("kit.theme.edge.none")}</option>
        </select>
      </label>
    </div>
  );
}

export default function ThemePage() {
  const tr = useCopy();
  const st = useTheme();
  const me = useAccount((s) => s.me);
  const [draft, setDraft] = useState<Theme | null>(null);
  const [shared, setShared] = useState<Theme | null>(null);
  const [msg, setMsg] = useState("");
  const dial = useRef<HTMLElement>(null);

  // a shared link: show its theme now; the reader keeps it or not
  useEffect(() => {
    const t = new URLSearchParams(here().search).get("t");
    if (!t) return;
    const theme = fromShare(t);
    if (theme) { setShared(theme); setPreview(theme); }
    else setMsg(tr("kit.theme.damaged"));
  }, [tr]);
  // the builder's draft is on show while it is open
  useEffect(() => { if (draft) setPreview(draft); }, [draft]);
  // leaving the page puts the chosen theme back
  useEffect(() => () => setPreview(null), []);

  // the text size dial reports when let go (a live resize would move the dial under the finger)
  useEffect(() => {
    const d = dial.current as (HTMLElement & { value: number }) | null;
    if (!d) return;
    const on = () => commit({ zoom: d.value / 100 });
    d.addEventListener("change", on);
    return () => d.removeEventListener("change", on);
  }, []);

  const clearLink = () => history.replaceState(null, "", "/theme");
  function keepShared() {
    if (!shared) return;
    if (st.custom.length >= MAX_CUSTOM) { setMsg(tr("kit.theme.full", { max: MAX_CUSTOM })); return; }
    const t = { ...shared, id: newId() };
    setPreview(null);
    commit({ custom: [...st.custom, t], pick: t.id });
    setShared(null); clearLink();
    setMsg(tr("kit.theme.kept", { name: themeName(t) }));
  }
  function dropShared() { setShared(null); setPreview(null); clearLink(); }

  function pick(id: string) { setDraft(null); setPreview(null); commit({ pick: id }); }
  function startDraft(from?: Theme) {
    const base = from ?? current();
    setDraft(from ? { ...from, colors: { ...from.colors } } : { id: newId(), name: tr("kit.theme.myName", { name: themeName(base) }), colors: { ...base.colors } });
    setMsg("");
    setTimeout(() => document.getElementById("build")?.scrollIntoView({ block: "start" }), 0);
  }
  function saveDraft() {
    if (!draft || !readable(draft)) return;
    const exists = st.custom.some((t) => t.id === draft.id);
    if (!exists && st.custom.length >= MAX_CUSTOM) { setMsg(tr("kit.theme.full", { max: MAX_CUSTOM })); return; }
    const custom = exists ? st.custom.map((t) => (t.id === draft.id ? draft : t)) : [...st.custom, draft];
    setPreview(null);
    commit({ custom, pick: draft.id });
    setMsg(tr("kit.theme.saved", { name: draft.name }));
    setDraft(null);
  }
  function remove(id: string) {
    commit({ custom: st.custom.filter((t) => t.id !== id), pick: st.pick === id ? "paper" : st.pick });
    setMsg(tr("kit.theme.removed"));
  }
  const setColor = (id: TokenId, v: string) => setDraft((d) => (d ? { ...d, colors: { ...d.colors, [id]: v } } : d));
  const setEdge = (e: Edge | undefined) => setDraft((d) => { if (!d) return d; const next = { ...d, edge: e }; if (!e) delete next.edge; return next; });

  const all: { id: string; theme: Theme; label: string }[] = [
    { id: "auto", theme: pair()[matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"], label: tr("kit.theme.auto") },
    ...builtIn().map((t) => ({ id: t.id, theme: t, label: themeName(t) })),
    ...st.custom.map((t) => ({ id: t.id, theme: t, label: t.name })),
  ];
  const chosen = byId(st.pick) ?? BUILT_IN[0];

  return (
    <article className="themes">
      <p className="kicker">{app().name} · <b>{tr("kit.theme.kicker")}</b></p>
      <h1>{tr("kit.theme.title")}</h1>
      <p className="lede">{tr("kit.theme.lede", { name: app().name })} {me ? tr("kit.theme.keptAccount") : tr("kit.theme.keptBrowser")}</p>
      {msg && <p className="offline" role="status">{msg}</p>}

      {shared && (
        <section className="sheet shared-theme">
          <h3>{tr("kit.theme.shared.title", { name: shared.name })}</h3>
          {readable(shared) ? <p>{tr("kit.theme.shared.showing")}</p>
            : <p>{tr("kit.theme.shared.faint")}</p>}
          <p className="controls">
            {readable(shared) && <button type="button" className="btn" onClick={keepShared}>{tr("kit.theme.shared.keep")}</button>}
            <button type="button" className="btn quiet" onClick={dropShared}>{tr("kit.theme.shared.drop")}</button>
          </p>
          {!readable(shared) && <Checks t={shared} />}
        </section>
      )}

      <section className="panel app-sec">
        <h2>{tr("kit.theme.pick")}</h2>
        <div className="theme-grid" role="group" aria-label={tr("kit.theme.title")}>
          {all.map(({ id, theme, label }) => (
            <button key={id} type="button" className="theme-pick" aria-pressed={st.pick === id} onClick={() => pick(id)}>
              <Swatch t={theme} /><span>{label}</span>
            </button>
          ))}
        </div>
        <p className="controls">
          <button type="button" className="btn quiet" onClick={() => startDraft()}>{tr("kit.theme.buildFrom")}</button>
          <ShareButton label={tr("kit.theme.shareThis")} url={shareUrl(chosen)} name={tr("kit.theme.shareName", { theme: themeName(chosen), app: app().name })} />
        </p>
      </section>

      <section className="panel app-sec">
        <h2>{tr("kit.theme.size.title")}</h2>
        <p>{tr("kit.theme.size.lede")}</p>
        <div className="row-center">
          <tc-dial ref={dial} min="80" max="200" step="10" value={String(Math.round(st.zoom * 100))} label={tr("kit.theme.size.title")} unit="%" />
          {st.zoom !== defaultZoom() && <button type="button" className="btn quiet" onClick={() => commit({ zoom: defaultZoom() })}>{tr("kit.theme.size.reset")}</button>}
        </div>
      </section>

      <section className="panel app-sec">
        <h2>{tr("kit.theme.font.title")}</h2>
        <div className="seg" role="group" aria-label={tr("kit.theme.font.title")}>
          {(["serif", "sans"] as Read[]).map((r) => (
            <button key={r} type="button" aria-pressed={st.read === r} onClick={() => commit({ read: r })}>{r === "serif" ? tr("kit.theme.font.serif") : tr("kit.theme.font.sans")}</button>
          ))}
        </div>
        <p className="font-sample">{tr("kit.theme.font.sample")}</p>
      </section>

      {st.custom.length > 0 && (
        <section className="panel app-sec">
          <h2>{tr("kit.theme.yours")}</h2>
          <ul className="my-themes">
            {st.custom.map((t) => (
              <li key={t.id}>
                <Swatch t={t} /><b>{themeName(t)}</b>
                <span className="controls">
                  <button type="button" className="btn quiet" onClick={() => startDraft(t)}>{tr("kit.theme.edit")}</button>
                  <ShareButton label={tr("kit.theme.share")} url={shareUrl(t)} name={tr("kit.theme.shareName", { theme: t.name, app: app().name })} />
                  <tc-hold duration="1200" onconfirm={() => remove(t.id)}>{tr("kit.theme.remove")}</tc-hold>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {draft && (
        <section className="panel app-sec" id="build">
          <h2>{tr("kit.theme.build.title")}</h2>
          <p>{tr("kit.theme.build.lede")}</p>
          <label className="name-row"><b>{tr("kit.theme.build.name")}</b>
            <input type="text" value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <div className="colors">{TOKENS.filter((t) => t.core).map((t) => <ColorRow key={t.id} id={t.id} t={draft} set={setColor} />)}<EdgeRow t={draft} set={setEdge} /></div>
          <details className="more"><summary>{tr("kit.theme.build.more")}</summary>
            <div className="colors">{TOKENS.filter((t) => !t.core).map((t) => <ColorRow key={t.id} id={t.id} t={draft} set={setColor} />)}</div>
          </details>
          <Checks t={draft} />
          <p className="controls">
            <button type="button" className="btn" onClick={saveDraft} disabled={!readable(draft)}>{st.custom.some((t) => t.id === draft.id) ? tr("kit.theme.build.saveChanges") : tr("kit.theme.build.save")}</button>
            <button type="button" className="btn quiet" onClick={() => { setDraft(null); setPreview(null); }}>{tr("kit.theme.build.discard")}</button>
          </p>
        </section>
      )}
    </article>
  );
}
