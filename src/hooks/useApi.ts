// A page over an app's own API: one GET, its JSON, and when it was read, through the kit's io. The rule every page
// had written for itself:
//   - a first read, with nothing on the page yet, is quiet: the page's Waiting line says it (components/ReadState);
//   - a read again with data already on the page (a window pressed, another address looked up) takes the busy cover,
//     named by `label`, so the old rows are not taken for the new;
//   - what was read for another path is not shown for this one (kept across params, dropped across paths);
//   - a read left behind (pressed again before it was back) is stopped, and its cover goes with it;
//   - a 401 is said as `signIn` (the page offers SignInFirst instead of rows), and the read runs again when who is
//     signed in changes;
//   - a refusal says the service's own `detail`, else "the service answered 503";
//   - a poll (`poll`, ms: the same read again while the page is in view) is quiet and keeps what is shown, and a
//     poll that fails keeps it too and says nothing: the next one may land;
//   - `again: "quiet"` makes every read again quiet: for a read that follows typing, where a cover would stop it.
//   const r = useApi<Overview>("/api/v1/traffic/overview", { params: { days }, label: "Reading the traffic" });
//   <ReadState read={r} what="the traffic" members="The traffic" />  {r.got ? <Rows data={r.got.data} /> : null}
// `path` null reads nothing (a page waiting for an input). `reload()` reads again (hand it to useRefresh).
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "../lib/account";
import { io } from "../lib/io";

export interface Got<T> { data: T; at: string; path?: string }
export interface Read<T> { got?: Got<T>; err?: string; signIn?: boolean; reload: () => void }

/** How one read is made: quietly (no cover) when nothing is shown yet, when it is a poll, or when the page asked for
 *  quiet reads again; under the cover otherwise. A poll is only a poll over something shown. */
export function readPlan(o: { shown: boolean; polled: boolean; again?: "cover" | "quiet" }): { poll: boolean; quiet: boolean } {
  const poll = o.polled && o.shown;
  return { poll, quiet: !o.shown || poll || o.again === "quiet" };
}

export function useApi<T>(path: string | null, { params = {}, label = "Reading", timeout, poll, again }: {
  params?: Record<string, string | number | boolean | null | undefined>;
  /** what the busy cover says while the page reads again: "Reading the sites" (never the address itself) */
  label?: string;
  /** ms; the kit's 30 s unless given (a slow store: say so) */
  timeout?: number;
  /** ms between reads again while the page is in view: quiet, what is shown stays, a failed one says nothing */
  poll?: number;
  /** "quiet": a read again takes no cover (it follows typing); the cover unless given */
  again?: "cover" | "quiet";
} = {}): Read<T> {
  const me = useAccount((s) => s.me?.id ?? null);
  const loaded = useAccount((s) => s.loaded);
  const [kept, setGot] = useState<Got<T>>();
  // data read for another path is not this path's: kept across a change of params (a window pressed), dropped across a change of path
  const got = kept && kept.path === path ? kept : undefined;
  const [err, setErr] = useState<string>();
  const [signIn, setSignIn] = useState(false);
  const [tick, setTick] = useState(0);
  const qs = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  const url = path ? `${path}${qs ? `${path.includes("?") ? "&" : "?"}${qs}` : ""}` : null;
  const polled = useRef(false);   // the read about to run was asked for by the poll's timer
  const shown = useRef(false);
  shown.current = got !== undefined;
  useEffect(() => {
    if (!url || !loaded) return;
    let live = true;
    const stop = new AbortController();
    const plan = readPlan({ shown: shown.current, polled: polled.current, again });
    polled.current = false;
    if (!plan.poll) { setErr(undefined); setSignIn(false); }
    io(url, { credentials: "same-origin", cache: "no-store", signal: stop.signal, timeout, quiet: plan.quiet, label })
      .then(async (r) => {
        if (r.status === 401) { if (live) { setSignIn(true); setGot(undefined); } return; }
        if (!r.ok) {
          const d = (await r.json().catch(() => ({}))) as { detail?: unknown };
          throw new Error(typeof d.detail === "string" ? d.detail : `the service answered ${r.status}`);
        }
        const data = (await r.json()) as T;
        if (live) setGot({ data, at: new Date().toISOString(), path: path ?? undefined });
      })
      .catch((e: Error) => { if (live && e.name !== "AbortError" && !plan.poll) setErr(e.message); });
    return () => { live = false; stop.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, label, timeout, me, loaded, tick, again]);
  useEffect(() => {
    if (!poll || !url) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") { polled.current = true; setTick((t) => t + 1); } }, poll);
    return () => clearInterval(id);
  }, [poll, url]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { got, err, signIn, reload };
}
