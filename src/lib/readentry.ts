// One entry of a notebook, read from the app's own API (components/ReadNotebook).
import { apiAddress, mayRead, type OwnPath } from "./apiaddress";
import { t } from "./copy";

const WAIT_MS = 30_000;

/** One entry's Markdown, from its shelf's address. A rejection is an Error in the kit's words, which the notebook says. */
export async function readEntry(from: OwnPath, name: string, origin: string, fetcher: typeof fetch = fetch): Promise<string> {
  const why = (code: string, status = 0) => new Error(t(`kit.source.why.${code}`, { status }));
  const address = apiAddress([...from, "/", [name]]);
  if (!address || !mayRead(address, origin)) throw why("address");
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    let r: Response;
    try { r = await fetcher(address, { method: "GET", credentials: "same-origin", redirect: "error", headers: { Accept: "text/markdown, text/plain" }, signal: stop.signal }); }
    catch { throw why(stop.signal.aborted ? "timeout" : "network"); }
    if (!r.ok) throw why(r.status === 404 ? "notFound" : "status", r.status);
    if (/^text\/html\b/i.test(r.headers.get("content-type") ?? "")) throw why("shape");
    try { return await r.text(); } catch { throw why(stop.signal.aborted ? "timeout" : "network"); }
  } finally { clearTimeout(late); }
}
