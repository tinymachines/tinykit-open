// The share panel: every way to send a link, for any page, on any device. One <dialog>, mounted once
// (App.tsx, and /chrome.js for the kiosks) and opened by lib/share.ts's openShare(): from a page's
// Share button or the Menu's "Share this page".
// - the picture the link will show, the same one the server sends to link previews (api/cards.py);
// - the phone's own Share menu, with the picture as a file, so Messages sends it as a picture (MMS),
//   and AirDrop, WhatsApp and the rest get both;
// - Copy link, Copy picture (to paste into a chat on a computer), Save picture;
// - Messages, Email and the social sites, each its own share page (Mastodon asks for your server once);
// - a QR code (lib/qr.ts) for a phone across the room; the link itself, to select by hand. What goes out is a short
//   link on the kit's CDN, one for each way it is sent (lib/share shortLinks), and the picture is the page's own
//   large card, the one a link preview shows: the page's name, its blurb, the app's mark. Where there is no short
//   link to be had, the page's own address goes, as before. The links are one vignette's: a link on the app's own
//   domain, /vignette/<id>, with the channel as a one-letter tag, and its picture the card kept with it. Short links
//   are what goes when the engine will not make one. The Share button itself copies (lib/share copyShare), and the
//   panel is More ways to share and the Menu's Share this page. The panel opens on the links already asked for in
//   this tab, if any, and otherwise asks for them at the first use of a way out (Copy link, the phone's Share menu, a
//   place, the QR code), never on opening, so a panel opened and closed makes no vignette. Until then the picture is
//   the page's own card drawn by the CDN and kept nowhere (lib/share cardOf), and the link shown is the page's own
//   address. A way out that needs the tap itself (the phone's Share menu, a site opened in a new tab) is carried on
//   after the wait where the browser lets it; where it does not, the panel says the link is ready and the next tap
//   sends it at once. The dialog is the browser's own: focus stays inside, Escape closes it, focus goes back after.
import { app } from "../app";
import { useEffect, useRef, useState } from "react";
import { askedLinks, asCardPng, cardOf, channelOf, closeShare, cleanServer, mastodonServer, PLACES, setMastodonServer, shortLinks, shortener, useShare, type Channel, type Place, type Shared, type ShareWhat } from "../lib/share";
import { copyLater } from "../lib/copylater";
import { token } from "../lib/theme";
import { encode, toSvgPath } from "../lib/qr";
import { busyWhile, io } from "../lib/io";
import { postedSays, readStation, shareToWorld, type Posted } from "../lib/card";
import { useAccount } from "../lib/account";
import { lang, useCopy } from "../lib/copy";
import { CloseButton } from "./CloseButton";

const hasShare = () => typeof navigator.share === "function";
const canCopyImage = () => typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

export function SharePanel() {
  const t = useCopy();
  const what = useShare();
  const dlg = useRef<HTMLDialogElement>(null);
  const [pic, setPic] = useState<Blob | null>(null);
  const [picState, setPicState] = useState<"loading" | "ok" | "none">("loading");
  const [said, setSaid] = useState("");
  const [asking, setAsking] = useState(false);
  const [server, setServer] = useState("");
  const [qr, setQr] = useState(false);
  const urlBox = useRef<HTMLInputElement>(null);
  // the links: null until there are some (the page's own address serves); `ask` says where the asking is: "later" (not
  // asked yet: at the first use of a way out), "asking", "yes" (links), "no" (none to be had)
  // asking, and the links, kept with the page they were asked for, so a panel opened on another page never shows them
  const [got, setGot] = useState<{ w: ShareWhat; s: Shared | null; ask: "asking" | "yes" | "no" } | null>(null);
  const mine = what && got?.w === what ? got : null;
  const short = mine?.s ?? null;
  const ask: "later" | "asking" | "yes" | "no" = mine?.ask ?? (shortener() ? "later" : "no");
  const shown = useRef<ShareWhat | null>(null);
  // share to World: offered when this app has a station (/card.json, written at build time) and someone is signed in;
  // the post is the page's own words and picture, sent as them
  const me = useAccount((s) => s.me);
  const [station, setStation] = useState<boolean | null>(null);
  const [world, setWorld] = useState<"idle" | "sending" | Posted>("idle");

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (what && !d.open) {
      setSaid(""); setAsking(false); setQr(false); setPic(null); setPicState("loading"); setWorld("idle");
      d.showModal();
    }
    if (!what && d.open) d.close();
  }, [what]);
  /** the links, asked for now if they have not been (the first use of a way out); the panel shows them when they come */
  const links = (w: ShareWhat): Promise<Shared | null> => {
    const p = shortLinks(w.url, lang());
    if (shown.current === w) setGot((g) => (g?.w === w ? g : { w, s: null, ask: "asking" }));
    void p.then((s) => { if (shown.current === w) setGot({ w, s, ask: s ? "yes" : "no" }); });
    return p;
  };
  useEffect(() => {
    shown.current = what;
    if (!what) return;
    // opened: the links already asked for in this tab, if any (More ways to share after a copy); nothing is asked
    const had = askedLinks(what.url, lang());
    if (had) void links(what);
    // opened because a copy was refused: the link, selected, to be copied by hand
    if (what.select) void (had ?? Promise.resolve(null)).then(() => { if (shown.current !== what) return; requestAnimationFrame(() => { urlBox.current?.focus(); urlBox.current?.select(); }); setSaid(t("kit.share.selectLink")); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [what]);
  useEffect(() => { if (what && station === null) void readStation().then((s) => setStation(!!s)); }, [what, station]);

  // the picture, fetched as soon as the panel opens: the phone's Share menu must be called straight
  // from the tap, with no wait in between, or the browser refuses it
  const picFor = useRef<ShareWhat | null>(null);
  // settled: no links on the way (not asked, or answered); links asked for before the panel opened count as on the way
  const settled = ask === "yes" || ask === "no" || (ask === "later" && !!what && !askedLinks(what.url, lang()));
  useEffect(() => {
    if (!what || !settled || picFor.current === what) return;   // links being asked for say which picture: wait (8 s at most)
    picFor.current = what;
    const dead = () => shown.current !== what;   // closed, or opened on another page, since
    // Whatever the picture is (the logo as SVG, a JPEG), the panel hands over a 1200 by 630 PNG, the logo set on the
    // panels' colour rather than stretched. It is the page's own card from the CDN, the one the link's preview shows (the
    // vignette's or short link's own, else drawn for the address: the same drawing), unless the app draws its own for
    // this address; with no CDN, the app's picture.
    const bg = token("--sheet", "#ffffff");
    const read = (src: string) => io(src, { quiet: true }).then((r) => (r.ok && r.headers.get("content-type")?.startsWith("image/") ? r.blob() : null)).catch(() => null);
    const card = what.own ? null : short?.picture || cardOf(what.url);
    (card ? read(card).then((b) => b ?? read(what.image)) : read(what.image))
      .then((b) => (b ? asCardPng(b, bg) : null)).then((b) => {
        if (dead()) return;
        setPic(b); setPicState(b ? "ok" : "none");
      }).catch(() => { if (!dead()) setPicState("none"); });
    // the picture is chosen once a panel: the links coming later draw the same card
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [what, settled]);

  useEffect(() => { if (said) { const tm = setTimeout(() => setSaid(""), 3000); return () => clearTimeout(tm); } }, [said]);
  // the card as made, shown and saved, so what the reader sees is what goes
  const [picUrl, setPicUrl] = useState<string | null>(null);
  useEffect(() => { if (!pic) { setPicUrl(null); return; } const u = URL.createObjectURL(pic); setPicUrl(u); return () => URL.revokeObjectURL(u); }, [pic]);

  if (!what) return <dialog ref={dlg} className="share-panel" aria-label={t("kit.share.title")} onClose={closeShare} />;
  /** the address that goes out a given way: its link, or the page's own */
  const link = (c: Channel, s: Shared | null = short) => s?.links[c] ?? what.url;
  const ready = ask === "yes" || ask === "no";
  const making = t("kit.share.making");
  /** the links, under the wait face when they have to be asked for */
  const linksNow = (): Promise<Shared | null> => (ready ? Promise.resolve(short) : busyWhile(making, links(what)));
  const file = pic ? new File([pic], fileName(what.name), { type: "image/png" }) : null;
  const withFile = !!file && !!navigator.canShare?.({ files: [file] });

  async function nativeShare() {
    const waited = !ready;
    const s = await linksNow();
    try {
      if (withFile) await navigator.share({ files: [file!], title: what!.name, text: `${what!.name}\n${link("native", s)}` });
      else await navigator.share({ title: what!.name, text: what!.name, url: link("native", s) });
    } catch (e) {
      // after a wait the browser may no longer count the tap: the link is ready now, and the next tap opens the menu at once
      if ((e as Error).name === "NotAllowedError" && waited) setSaid(t("kit.share.tapAgain"));
      else if ((e as Error).name !== "AbortError") setSaid(t("kit.share.noMenu"));
    }
  }
  async function copyLink() {
    // the copy begun in the tap, filled when the link is made (lib/copylater): no await before it
    const r = await copyLater(ready ? Promise.resolve(link("copy")) : links(what!).then((s) => link("copy", s)), making);
    if (r.ok) setSaid(t("kit.share.linkCopied"));
    else { urlBox.current?.focus(); urlBox.current?.select(); setSaid(t("kit.share.selectLink")); }
  }
  /** a place first used before the links are made: they are asked for under the wait face, then the place is opened. A
   *  new tab is opened in the tap (a browser blocks one opened after a wait) and sent on once the link is known. */
  async function placeLater(p: Place, e: React.MouseEvent) {
    if (ready) return;   // the link is in the href: the browser follows it
    e.preventDefault();
    const tab = p.newTab ? window.open("", "_blank") : null;
    const s = await linksNow();
    const href = p.href(link(channelOf(p.id), s), what!.name);
    if (!p.newTab) { location.href = href; return; }
    if (tab) { tab.opener = null; tab.location.href = href; } else setSaid(t("kit.share.tapAgain"));
  }
  async function copyPicture() {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": pic! })]); setSaid(t("kit.share.pictureCopied")); }
    catch { setSaid(t("kit.share.noCopyPicture")); }
  }
  async function mastodon(e: React.FormEvent) {
    e.preventDefault();
    const h = cleanServer(server);
    if (!h) { setSaid(t("kit.share.notServer")); return; }
    setMastodonServer(h);
    setAsking(false);
    const place = PLACES.find((p) => p.id === "mastodon")!;
    if (ready) { window.open(place.href(link("social"), what!.name), "_blank", "noopener,noreferrer"); return; }
    const tab = window.open("", "_blank");
    const s = await linksNow();
    if (tab) { tab.opener = null; tab.location.href = place.href(link("social", s), what!.name); } else setSaid(t("kit.share.tapAgain"));
  }
  function showQr() {
    if (!qr && !ready) void linksNow();   // the QR code is drawn once its link is made
    setQr(!qr);
  }
  const code = qr && ready ? toSvgPath(encode(link("qr"))) : null;
  async function toWorld() {
    setWorld("sending");
    setWorld(await shareToWorld(what!.url, what!.name, what!.image));
  }
  const worldSaid = world === "idle" || world === "sending" ? "" : postedSays(world);

  return (
    <dialog ref={dlg} className="share-panel" aria-labelledby="share-h" onClose={closeShare} data-short={ask} data-vignette={short?.vignette ?? ""}
      onClick={(e) => { if (e.target === dlg.current) closeShare(); /* a tap on the backdrop */ }}>
      <div className="share-in">
      <div className="share-head">
        <h2 id="share-h">{t("kit.share.title")}</h2>
        <CloseButton className="share-x" onClose={closeShare} label={t("kit.share.close")} />
      </div>
      <p className="share-name">{what.name}</p>
      {picState !== "none" && (
        <img className="share-card" src={picUrl ?? what.image} width={1200} height={630} alt={t("kit.share.cardAlt", { name: what.name })}
          onError={() => setPicState("none")} />
      )}
      <div className="share-main">
        {hasShare() && <button type="button" className="btn" onClick={() => void nativeShare()}>{withFile ? t("kit.share.withPicture") : t("kit.share.native")}</button>}
        <button type="button" className={hasShare() ? "btn solid" : "btn"} onClick={() => void copyLink()}>{t("kit.share.copyLink")}</button>
        {picState === "ok" && canCopyImage() && <button type="button" className="btn solid" onClick={() => void copyPicture()}>{t("kit.share.copyPicture")}</button>}
        {picState === "ok" && <a className="btn solid" href={picUrl ?? what.image} download={fileName(what.name)}>{t("kit.share.savePicture")}</a>}
      </div>
      {station && me && (
        <div className="share-world" data-k="share-world">
          <button type="button" className="btn" onClick={() => void toWorld()} disabled={world === "sending" || (world !== "idle" && world.ok)} aria-describedby="share-world-said">
            {world === "sending" ? t("kit.share.world.sending") : world !== "idle" && world.ok ? t("kit.share.world.done") : t("kit.share.world.button")}
          </button>
          <p className="share-world-said" id="share-world-said" role="status">{worldSaid || t("kit.share.world.note")}</p>
        </div>
      )}
      <h3>{t("kit.share.sendTo")}</h3>
      <ul className="share-places">
        {PLACES.map((p) => (
          <li key={p.id}>
            {p.id === "mastodon" && !mastodonServer()
              ? <button type="button" className="btn quiet" aria-expanded={asking} onClick={() => setAsking(!asking)}>{p.label}</button>
              : <a className="btn quiet" data-place={p.id} href={p.href(link(channelOf(p.id)), what.name)} onClick={(e) => void placeLater(p, e)} {...(p.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{p.label}</a>}
          </li>
        ))}
      </ul>
      {asking && (
        <form className="share-masto" onSubmit={(e) => void mastodon(e)}>
          <label>{t("kit.share.mastodon.server")}
            <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="mastodon.social"
              value={server} onChange={(e) => setServer(e.target.value)} autoFocus />
          </label>
          <button type="submit" className="btn">{t("kit.share.mastodon.go")}</button>
        </form>
      )}
      <div className="share-more">
        <button type="button" className="btn quiet" aria-expanded={qr} onClick={showQr}>{qr ? t("kit.share.qr.hide") : t("kit.share.qr.show")}</button>
        {mastodonServer() && <button type="button" className="btn quiet" onClick={() => { setServer(mastodonServer() ?? ""); setMastodonServer(""); setAsking(true); }}>{t("kit.share.mastodon.change")}</button>}
      </div>
      {code && (
        <figure className="share-qr">
          <svg viewBox={`0 0 ${code.view} ${code.view}`} role="img" aria-label={t("kit.share.qr.label", { url: link("qr") })} shapeRendering="crispEdges">
            <rect width={code.view} height={code.view} fill="#fff" /><path d={code.d} fill="#000" />
          </svg>
          <figcaption>{t("kit.share.qr.caption")}</figcaption>
        </figure>
      )}
      <label className="share-url">{t("kit.share.link")}
        <input ref={urlBox} type="text" readOnly value={link("link")} onFocus={(e) => e.currentTarget.select()} />
      </label>
      <p className="share-said" role="status">{said}</p>
      </div>
    </dialog>
  );
}

function fileName(name: string) {
  return `${app().name}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "share"}.png`;
}
