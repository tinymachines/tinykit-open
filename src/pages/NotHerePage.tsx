// The page for an address the app does not have. Every app wrote its own (nine of them in the alignment sweep, three
// wordings); this is the one. The words agree with lib/seo's head for an unknown address: "There is no page at
// <path>." and the app's notHere (defineApp; the tagline when unset) after "Start from the home page:". The tab's
// title follows from lib/seo (Not here · <name>). `more` adds the app's own doors after Home (tinykit's widget zoo).
//
// A vignette link (/vignette/<id>, lib/vignette.ts) is not a page of the app until the engine says which page it
// stands for, so every app's router sends it here meanwhile, and this page says what is happening: the shared page
// opening, the link ended or taken down, a link this site never made, or the engine away, with Try again. Never a
// redirect, and the address bar keeps the link's address.
import { app } from "../app";
import { onLink } from "../lib/router";
import { tc, useCopy } from "../lib/copy";
import { askAgain, useLook } from "../lib/vignette";

export default function NotHerePage({ path, more = [] }: { path: string; more?: { href: string; label: string }[] }) {
  const a = app(), t = useCopy();
  const look = useLook(path);
  const line = a.notHere ? tc("app.notHere", a.notHere) : tc("app.tagline", a.tagline);
  const home = <a className="btn" href="/" onClick={onLink}>{t("kit.notHere.home")}</a>;
  if (look) {
    const [k, title, lede] = look.state === "asking" || look.state === "open" ? ["vignette-opening", t("kit.vignette.opening"), t("kit.vignette.openingLede")]
      : look.state === "away" ? ["vignette-away", t("kit.vignette.awayTitle"), t("kit.vignette.awayLede")]
      : look.why === "none" ? ["vignette-none", t("kit.vignette.noneTitle"), t("kit.vignette.noneLede", { path, line })]
      : ["vignette-gone", t("kit.vignette.goneTitle"), t("kit.vignette.goneLede", { line })];
    return (
      <article data-k={k} aria-busy={look.state === "asking" || undefined}>
        <p className="kicker">{a.name} · <b>{t("kit.vignette.kicker")}</b></p>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
        {look.state === "asking" || look.state === "open" ? null : (
          <p className="controls">
            {look.state === "away" ? <button type="button" className="btn solid" onClick={() => askAgain(path)}>{t("kit.vignette.again")}</button> : null}
            {home}
          </p>
        )}
      </article>
    );
  }
  return (
    <article data-k="not-here">
      <p className="kicker">{a.name} · <b>{t("kit.notHere.kicker")}</b></p>
      <h1>{t("kit.notHere.title")}</h1>
      <p className="lede">{t("kit.notHere.lede", { path, line })}</p>
      <p className="controls">
        {home}
        {more.map((m) => <a key={m.href} className="btn quiet" href={m.href} onClick={onLink}>{m.label}</a>)}
      </p>
    </article>
  );
}
