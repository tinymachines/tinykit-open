// The browser's offer to install the app (`beforeinstallprompt`), kept from the moment it comes.
//
// Chrome sends the event once a page, and early: 16 to 24 ms into a boot-first page, measured on tinykit, an app and
// links on. A boot-first app is mounted at its hand-off, 35 ms in or later, so a hook that starts to listen when the
// install panel mounts never heard it and the panel had no Install button (the button on 12 of 12 loads with boot
// first off, 0 of 12 with it on). Now the spark keeps the event from the top of the page (`window.__boot.install`),
// `startApp` takes it over as the entry loads, and hooks/usePWAInstall reads it whenever the panel mounts, a page
// later in the same visit included.
//
// Keeping is all this does: the event's default is not prevented here or in the spark, so on a page with no install
// panel the browser's own offer is as it was. The panel still prevents it when it is there in time, as before.

export interface InstallOffer extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}
/** what holds the offer: the one kept, a way to hear of a change, and letting it go (taken, or the app installed) */
export interface InstallKeeper { offer(): InstallOffer | null; on(f: () => void): () => void; drop(): void }

type Win = { addEventListener?: (type: string, f: (e: Event) => void) => void; __boot?: { install?: unknown } };

/** A keeper on `w`: it takes what the spark kept before any module had loaded, then listens for itself. */
export function installKeeper(w: Win): InstallKeeper {
  let kept = (w.__boot?.install as InstallOffer | undefined) ?? null;
  const subs = new Set<() => void>();
  const tell = () => { for (const f of [...subs]) f(); };
  const drop = () => { kept = null; if (w.__boot) delete w.__boot.install; tell(); };
  w.addEventListener?.("beforeinstallprompt", (e) => { kept = e as InstallOffer; tell(); });
  w.addEventListener?.("appinstalled", drop);
  return { offer: () => kept, on: (f) => { subs.add(f); return () => { subs.delete(f); }; }, drop };
}

const keepers = new WeakMap<object, InstallKeeper>();
const NONE: InstallKeeper = { offer: () => null, on: () => () => {}, drop: () => {} };
/** The page's keeper, one a window, started at the first call: `startApp` calls it as the entry loads, the hook when it
 *  mounts. With no window (a build) it keeps nothing. */
export function installOffers(w: Win | undefined = typeof window === "undefined" ? undefined : (window as unknown as Win)): InstallKeeper {
  if (!w) return NONE;
  let k = keepers.get(w);
  if (!k) keepers.set(w, (k = installKeeper(w)));
  return k;
}
