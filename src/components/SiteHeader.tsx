import { embedded } from "../lib/embed";
import "../widgets/jsx";
// The fixed header: logo and name on the left, one Menu button on the right. The Menu is Doors
// (widgets/tc-doors.js): doors, each opening a room of pages; a page the reader cannot use right
// now is listed greyed with what it would take. The inventory is the app's (defineApp: doors); the
// keys come from what the kit knows (the GPU, the camera switch, who is signed in, the reader's own
// "Show the Bench" switch) and what the app adds (defineApp: menu.useKeys), as do pinned pages.
import { PullToRefresh } from "./PullToRefresh";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { watchSteady } from "../lib/steady";
import { createPortal } from "react-dom";
import { navigate, routing } from "../lib/router";
import { useAccount } from "../lib/account";
import { openShare } from "../lib/share";
import { keysFor } from "../lib/doors";
import { useBench } from "../lib/bench";
import { current, isDark, mode as themeMode, pair, pairs, setMode, setPair, setTheme, useTheme } from "../lib/theme";
import { LookControls } from "./LookControls";
import { ModeButton } from "./ModeButton";
import { AppPad, AppPadButton } from "./AppPad";
import { useFleet } from "../lib/fleet";
import { pickLang, lang as langNow, languages, localDoors, useCopy } from "../lib/copy";
import { installTapGuard, watch } from "../lib/tapguard";
import { startTV, tvFocus } from "../lib/tv";
import { hold } from "../lib/hold";
import { IoCover } from "./IoCover";
import { glossaryOn } from "../lib/glossarystate";
import { usePref } from "../lib/prefs";
import { lookFor, menuLookPref } from "../lib/roller";
import { resolveRoller, type RollerLayout } from "../lib/menu";
import { MenuRoller } from "./MenuRoller";
import { useDeviceCapabilitiesStore } from "../stores/deviceCapabilitiesStore";
import { detectCamera } from "../lib/capabilities";
import { app } from "../app";
import "../widgets/tc-doors.js";

/** the part that reads a page for the app's glossary: loaded when the helper is first on, never before */
const GlossaryHost = lazy(() => import("./Glossary"));

interface Doors extends HTMLElement { words: Record<string, unknown>; languages: { id: string; name: string }[]; language: string | null; zoom: number; mode: string | null; pairs: { id: string; name: string }[]; pair: string | null; anchor: HTMLElement | null; doors: unknown; keys: Record<string, string>; who: { handle: string } | null; signin: boolean; current: string; pinned: { href: string; title: string }[]; open: boolean }

const none = () => ({});
const nothing = () => [];

/** The app's wheel (lib/menu): the kit's standard with what the app says differs, worked out once. An app that offers
 *  only the flat look never asks. A layout the kit cannot take is said on the console (which fails the app's check)
 *  and the Menu stays flat, so a reader's page is never lost to it. */
let wheel: RollerLayout | null | undefined;
function wheelOf(): RollerLayout | null {
  if (wheel !== undefined) return wheel;
  const m = app().menu;
  if (m?.look !== "roller" && !m?.looks?.includes("roller")) return (wheel = null);
  try { wheel = resolveRoller(m.roller); } catch (e) { console.error(e instanceof Error ? e.message : e); wheel = null; }
  return wheel;
}

export function SiteHeader({ path }: { path: string }) {
  const { me } = useAccount();
  const menu = app().menu, frame = app().frame;
  // hooks from the config: fixed for the life of the app, so the call order never changes
  const own = (menu?.useKeys ?? none)();
  const pinned = (menu?.usePinned ?? nothing)().slice(0, 5);
  const [explaining] = usePref(glossaryOn);   // the glossary helper, on or off for this reader in this app
  const badge = frame?.badge?.() ?? 0;        // the app's slots (AppConfig.frame): a count on the Menu, a thing in hand beside the brand
  const after = frame?.header?.after?.();
  const mode = frame?.pages?.[path];          // "none": no frame on this page; "quiet": there, but faded until wanted
  // Where the frame's top ends is told to the page, as --frame-top on the root, in the screen's own px. Inside the
  // page's flow --nav-h is the header's height; but the text size is the page's zoom, so something of the app's that is
  // set against the zoom (a bar that keeps its size under the header) could not know where the header ends without
  // measuring it. It is measured here, once for everyone.
  const head = useRef<HTMLElement | null>(null);
  // the Menu's look (lib/menu): the app's, or the reader's pick where the app offers more than one. The roller holds
  // the header's buttons on a wheel, which must not move under the thumb as its own Larger is pressed, so with it the
  // header is steady. An app's own corner (frame.header.corner) lays out the flat look's corner.
  const [lookPick] = usePref(menuLookPref);
  const corner = frame?.header?.corner;
  const layout = wheelOf();
  const look = layout ? lookFor(menu, lookPick) : "flat";
  // Where the look can change, a device that does not hold the reader's yet waits for the account before it draws the
  // buttons (at most HOLD_MS), so nothing switches a moment after the page is drawn
  const steady = frame?.header?.steady === true || look === "roller";
  useEffect(() => {
    const root = document.documentElement, el = head.current;
    root.toggleAttribute("data-steady-head", steady && !!el);
    if (!el) { root.style.setProperty("--frame-top", "0px"); return; }
    const tell = () => root.style.setProperty("--frame-top", `${Math.round(el.getBoundingClientRect().height * 10) / 10}px`);
    tell();
    const ro = new ResizeObserver(tell);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--frame-top"); root.removeAttribute("data-steady-head"); };
  }, [mode, steady]);
  const bench = useBench();
  const { zoom, pick } = useTheme();   // re-render on a theme change: the mark may differ on a dark theme, and the Menu shows the text size
  const dark = isDark(current()), mark = dark && app().logoDark ? app().logoDark : app().logo;
  const cameraOn = useDeviceCapabilitiesStore((s) => s.userPreferences.camera);
  const [open, setOpen] = useState(false);
  const [pad, setPad] = useState(false);   // the app pad; one panel at a time
  const fleet = useFleet();
  const t = useCopy();
  const doors = useRef<Doors>(null);
  const btn = useRef<HTMLButtonElement>(null), padBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); setPad(false); }, [path]);
  // TV mode (lib/tv): the remote's keys, once; and a new page is given a focus, since a remote has no pointer
  useEffect(() => { startTV(); }, []);
  useEffect(() => { const t = window.setTimeout(() => tvFocus(), 60); return () => clearTimeout(t); }, [path]);
  useEffect(() => { watchSteady(); }, []);   // Every [data-steady] on the page grows once and stays
  // a touch that scrolls never presses (lib/tapguard), in every app unless it says tapGuard: false; the Menu's own
  // scrolls are inside its shadow root, which window never hears, so it is watched too
  useEffect(() => {
    if (app().tapGuard === false) return;
    installTapGuard();
    const root = doors.current?.shadowRoot;
    if (root) watch(root);
  }, []);
  const gpu = "gpu" in navigator;
  const keys = { ...keysFor({ signedIn: !!me, gpu, camera: gpu && !!cameraOn && detectCamera(), bench }), ...own };
  useEffect(() => {
    const el = doors.current; if (!el) return;
    el.anchor = btn.current; el.doors = localDoors(app().doors); el.keys = keys; el.who = me ? { handle: me.handle } : null; el.signin = false; el.current = path;
    el.pinned = pinned; el.zoom = zoom; el.mode = themeMode(pick);
    el.pairs = pairs().map((p) => ({ id: p.light.id, name: p.name })); el.pair = pair().light.id;
    // the Menu's words in the reader's language (lib/copy), and the languages the app offers
    el.words = { menu: t("kit.header.menu"), textSize: t("kit.menu.textSize"), smaller: t("kit.menu.smaller"), larger: t("kit.menu.larger"), textAt: (p: number) => t("kit.menu.textAt", { p }),
      theme: t("kit.menu.theme"), themePair: t("kit.menu.themePair"), lightOrDark: t("kit.menu.lightOrDark"), colours: t("kit.menu.colours"),
      light: t("kit.mode.light"), dark: t("kit.mode.dark"), device: t("kit.mode.device"), own: t("kit.mode.own"), share: t("kit.menu.share"),
      signin: t("kit.menu.signin"), signinWhy: t("kit.menu.signinWhy"), doors: t("kit.menu.doors"), pages: (n: number) => t("kit.menu.pages", { n }),
      open: (o: number, n: number) => t("kit.menu.open", { open: o, n }), language: t("kit.menu.language"), languageLabel: t("kit.menu.languageLabel") };
    el.languages = languages().map((l) => ({ id: l.id, name: l.name })); el.language = langNow();
  });
  useEffect(() => { const el = doors.current; if (el && el.open !== open) el.open = open; }, [open]);
  // the Menu open holds the page under it still: a tap or a scroll there goes nowhere (lib/hold); the Menu itself (its
  // panel and its dim, whose tap closes it) and the header (the Menu button) still take theirs
  useEffect(() => { if (open) return hold(() => [doors.current, btn.current?.closest("header")]); }, [open]);
  const go = (href: string) => {
    setOpen(false);
    // a page outside the app is a full load, as is any page from one
    if (!routing.spa || app().outside?.test(href)) location.href = href; else navigate(href);
  };
  if (mode === "none" || embedded()) return null;   // embedded (lib/embed): inside another page, the host is the frame
  // the header's square buttons: the app pad, the theme mode, the Menu, each a tab when its panel is open. An app may
  // lay the corner out itself (frame.header.corner): it is handed these three and draws them.
  const appsBtn = frame?.header?.apps !== false && fleet ? <AppPadButton btn={padBtn} open={pad} onToggle={() => { setOpen(false); setPad(!pad); }} /> : null;
  const modeBtn = frame?.header?.mode !== false ? <ModeButton /> : null;
  const menuBtn = (
    <button type="button" ref={btn} className="head-btn menu-btn" aria-expanded={open} aria-haspopup="dialog" aria-label={badge > 0 ? t("kit.header.menuNew", { n: badge }) : t("kit.header.menu")} title={t("kit.header.menu")}
      onClick={() => { setPad(false); setOpen(!open); }}>
      <span className="burger" aria-hidden="true"><i /><i /><i /></span>{badge > 0 && <span className="badge" aria-hidden="true">{badge > 99 ? "99+" : badge}</span>}
    </button>
  );
  const drawn = look === "roller" && layout ? <MenuRoller kit={{ apps: appsBtn, mode: modeBtn, menu: menuBtn }} layout={layout} />
    : corner ? corner({ apps: appsBtn, mode: modeBtn, menu: menuBtn })
    : <>{appsBtn}{modeBtn}{menuBtn}</>;
  return (
    <header ref={head} className={`tc-head${mode === "quiet" ? " is-quiet" : ""}${steady ? " is-steady" : ""}`}>
      <div className="tc-bar">
        <a href="/" onClick={(e) => { e.preventDefault(); go("/"); }} className="brand" aria-current={path === "/" ? "page" : undefined}><img src={mark} alt="" width={30} height={30} style={mark !== app().logo ? { background: "none", padding: 0 } : undefined} /><span className="name">{app().name}</span></a>
        {after != null && after !== false && <div className="after">{after}</div>}
        {frame?.header?.look ? <LookControls /> : null}
        <div className="head-btns">{drawn}</div>
      </div>
      {fleet ? <AppPad fleet={fleet} open={pad} onClose={() => setPad(false)} anchor={padBtn} /> : null}
      {/* on the body, outside the header's stacking context, so the sheet sits above the fixed footer and any busy card */}
      {createPortal(<tc-doors ref={doors} id="tc-menu"
        onpick={(e) => go(e.detail.href)}
        onshare={() => { setOpen(false); openShare(); }}
        onzoom={(e) => setTheme({ zoom: e.detail.zoom })}
        onmode={(e) => setMode(e.detail.mode)}
        onpair={(e) => setPair(e.detail.id)}
        onlang={(e) => pickLang(e.detail.lang)}
        onclose={() => setOpen(false)} />, document.body)}
      {/* the glossary helper: for an app that names a glossary, and loaded only once the reader turns it on */}
      {app().glossary && explaining ? <Suspense fallback={null}><GlossaryHost /></Suspense> : null}
      <PullToRefresh off={open || app().pullToRefresh === false} />
      <IoCover />
    </header>
  );
}
