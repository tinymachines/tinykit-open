// A websocket passed through the kit's local server (a page file's `feed:`): what `kit serve` and
// `kit check` do for a path they proxy to a service, as nginx does live with the Upgrade headers. The browser's line
// ends here; one of ours goes on to the service; each side's messages are handed to the other, and either side
// closing closes both. A message the browser sends before ours is open waits for it.

export interface Pipe { up: string; sock: WebSocket | null; early: (string | ArrayBuffer | Uint8Array)[] }
interface Line { data: Pipe; send(m: string | ArrayBuffer | Uint8Array): unknown; close(): unknown }

/** whether a request asks to become a websocket */
export const wantsSocket = (req: Request): boolean => (req.headers.get("upgrade") ?? "").toLowerCase() === "websocket";
/** where the line goes on to: the service's address for this path, as a websocket's */
export const pipeTo = (up: string, search = ""): Pipe => ({ up: `${up.replace(/^http/, "ws")}${search}`, sock: null, early: [] });

/** the handlers Bun.serve takes as `websocket` */
export const PIPE = {
  open(ws: Line) {
    const d = ws.data, up = new WebSocket(d.up);
    d.sock = up; up.binaryType = "arraybuffer";
    up.onopen = () => { for (const m of d.early) up.send(m); d.early = []; };
    up.onmessage = (e) => { ws.send(e.data as string | ArrayBuffer); };
    up.onclose = () => { ws.close(); };   // (a line that fails behind closes too, so this is the one place)
  },
  message(ws: Line, m: string | Buffer) { const d = ws.data; if (d.sock?.readyState === 1) d.sock.send(m); else d.early.push(m); },
  close(ws: Line) { try { ws.data.sock?.close(); } catch { /* closed already */ } },
};
