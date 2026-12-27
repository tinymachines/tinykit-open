// What is held here: when the next read is due; what a feed takes of a message; its backoff, its list and its
// address; what a page file may say of each; what the compiler writes; what the check's data step makes of a page's
// websockets; and the kit's local server passing a websocket through.
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeGen } from "../bin/pagelang/gen";
import { declProblems, feedsOf, judgeFeeds } from "../bin/pagedata";
import { declaredPages } from "../bin/pagepaths";
import { mathExtension } from "../src/lib/mdmath";
import { dataMarked, safeMarked } from "../src/lib/safemd";
import { carryEdged, inAddress, inPage } from "../src/lib/valuemarks";
import { proseValue } from "../src/lib/pagerun";
import { PIPE, pipeTo, wantsSocket, type Pipe } from "../bin/wspipe";
import { PING_LEAST, PING_LONGEST, PING_MOST, pingWord } from "../src/lib/feedrule";
import { EVERY_LEAST, FEED_KEEP, FEED_KEEP_MOST, FEED_MAX, feedAccept, feedAddress, feedBackoff, feedMerge, feedRow, nextRead } from "../src/lib/pageapi";

const PAGE = (data: string, layout = `  - each: $data.it\n    key: id\n    do:\n      - prose: "{$item.title}"`) => `page:\n  path: /live\n  title: Live\n  description: What is happening now.\ndata:\n  it: ${data}\nlayout:\n${layout}\n`;
function gen(yaml: string, name = "live"): { fault: string; page: string; table: string } {
  const dir = mkdtempSync(join(tmpdir(), "kit-k284-"));
  try {
    mkdirSync(join(dir, "src/pages"), { recursive: true });
    writeFileSync(join(dir, `src/pages/${name}.page.yaml`), yaml);
    try { writeGen(dir); } catch (e) { return { fault: String((e as { what?: string }).what ?? (e as Error).message ?? e), page: "", table: "" }; }
    return { fault: "", page: readFileSync(join(dir, `src/gen/pages/${name[0]!.toUpperCase()}${name.slice(1)}.tsx`), "utf8"), table: readFileSync(join(dir, "src/gen/pages.ts"), "utf8") };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

describe("when a source read again on a timer is next due", () => {
  test("so many seconds after its last read ended, and at once where that has passed", () => {
    expect(nextRead(1000, 30, 1000, true, true)).toBe(30_000);
    expect(nextRead(1000, 30, 21_000, true, true)).toBe(10_000);
    expect(nextRead(1000, 30, 31_000, true, true)).toBe(0);
    expect(nextRead(1000, 30, 99_000, true, true)).toBe(0);
  });
  test("never while the page is hidden, and never while the browser is offline", () => {
    expect(nextRead(1000, 30, 99_000, false, true)).toBeNull();
    expect(nextRead(1000, 30, 99_000, true, false)).toBeNull();
    expect(nextRead(1000, 30, 2000, false, false)).toBeNull();
  });
  test("no sooner than the least, whatever it is handed", () => {
    expect(EVERY_LEAST).toBe(5);
    expect(nextRead(0, 1, 0, true, true)).toBe(5000);
    expect(nextRead(0, 0, 0, true, true)).toBe(5000);
  });
});

describe("what a feed takes of a message", () => {
  const ok = JSON.stringify({ id: "a", title: "A flood warning", at: "2026-12-03T10:00:00Z" });
  test("JSON that is a record, with something said in each field the page needs", () => {
    expect(feedAccept(ok, ["title", "at"])).toEqual({ id: "a", title: "A flood warning", at: "2026-12-03T10:00:00Z" });
    expect(feedAccept(ok)).not.toBeNull();
    expect(feedAccept(JSON.stringify({ n: 0, on: false }), ["n", "on"])).toEqual({ n: 0, on: false });
  });
  test("dropped: what is not text, not JSON, or not a record", () => {
    for (const bad of ["", "not json", "{", "[1,2]", "\"words\"", "7", "null", "true"]) expect(feedAccept(bad)).toBeNull();
    for (const bad of [undefined, null, 7, {}, new ArrayBuffer(4)]) expect(feedAccept(bad)).toBeNull();
    // only text is read: a list that holds one message's text is not that message
    expect(feedAccept(['{"title":"x"}'], ["title"])).toBeNull();
    expect(feedAccept({ toString: () => '{"title":"x"}' }, ["title"])).toBeNull();
  });
  test("dropped: a field the page needs that is absent, null, empty or only spaces; and one only inherited", () => {
    expect(feedAccept(JSON.stringify({ id: "a", at: "t" }), ["title"])).toBeNull();
    expect(feedAccept(JSON.stringify({ title: null }), ["title"])).toBeNull();
    expect(feedAccept(JSON.stringify({ title: "" }), ["title"])).toBeNull();
    expect(feedAccept(JSON.stringify({ title: "   " }), ["title"])).toBeNull();
    expect(feedAccept(JSON.stringify({ title: "x" }), ["title", "at"])).toBeNull();
    expect(feedAccept("{}", ["toString"])).toBeNull();
    expect(feedAccept("{}", ["constructor"])).toBeNull();
  });
  test("dropped: a message over the size, by its characters", () => {
    expect(FEED_MAX).toBe(65_536);
    const just = JSON.stringify({ title: "x".repeat(FEED_MAX - 12) }), over = JSON.stringify({ title: "x".repeat(FEED_MAX - 11) });
    expect(just.length).toBe(FEED_MAX);
    expect(feedAccept(just, ["title"])).not.toBeNull();
    expect(over.length).toBe(FEED_MAX + 1);
    expect(feedAccept(over, ["title"])).toBeNull();
    expect(feedAccept(ok, [], 10)).toBeNull();
  });
  test("not the page's: a message whose field is not one of the values written for it is passed over, not dropped", () => {
    const only = { type: ["pulse"] }, both = { type: ["pulse"], kind: ["quake", "alert", 7, true] };
    expect(feedAccept(JSON.stringify({ type: "pulse", title: "x" }), ["title"], FEED_MAX, only)).toEqual({ type: "pulse", title: "x" });
    // a welcome, a pong, another kind of event: false, which is not counted
    expect(feedAccept(JSON.stringify({ type: "connected", clients: 4 }), ["title"], FEED_MAX, only)).toBe(false);
    expect(feedAccept(JSON.stringify({ type: "pong" }), ["title"], FEED_MAX, only)).toBe(false);
    expect(feedAccept(JSON.stringify({ title: "no type at all" }), ["title"], FEED_MAX, only)).toBe(false);
    // the page's, and lacking a field it needs: dropped, which is counted
    expect(feedAccept(JSON.stringify({ type: "pulse" }), ["title"], FEED_MAX, only)).toBeNull();
    // what is not a record, or too long, is dropped whatever `only` says
    expect(feedAccept("not json", [], FEED_MAX, only)).toBeNull();
    expect(feedAccept(JSON.stringify({ type: "pong" }), [], 5, only)).toBeNull();
    // every field written must fit; a value is itself, not its words; an inherited name is no field
    expect(feedAccept(JSON.stringify({ type: "pulse", kind: "quake" }), [], FEED_MAX, both)).not.toBe(false);
    expect(feedAccept(JSON.stringify({ type: "pulse", kind: 7 }), [], FEED_MAX, both)).not.toBe(false);
    expect(feedAccept(JSON.stringify({ type: "pulse", kind: true }), [], FEED_MAX, both)).not.toBe(false);
    expect(feedAccept(JSON.stringify({ type: "pulse", kind: "7" }), [], FEED_MAX, both)).toBe(false);
    expect(feedAccept(JSON.stringify({ type: "pulse", kind: "flood" }), [], FEED_MAX, both)).toBe(false);
    expect(feedAccept(JSON.stringify({ type: "system", kind: "quake" }), [], FEED_MAX, both)).toBe(false);
    expect(feedAccept(JSON.stringify({ type: ["pulse"] }), [], FEED_MAX, only)).toBe(false);
    expect(feedAccept("{}", [], FEED_MAX, { toString: ["x"] })).toBe(false);
    expect(feedRow({ type: "pong" }, [], only)).toBe(false);
    expect(feedRow({ type: "pulse" }, [], only)).toEqual({ type: "pulse" });
  });
  test("a keep-alive's word: printable ASCII, 1 to 128 characters, and no place for a value", () => {
    expect([PING_LEAST, PING_MOST, PING_LONGEST]).toEqual([10, 300, 128]);
    for (const ok of ["ping", "PING 1", "{\"type\":\"ping\"}", "x".repeat(128), "~"]) expect(pingWord(ok)).toBe(true);
    for (const bad of ["", "x".repeat(129), "ping\n", "p\u00efng", "\u3002", "{$param.kind}", "a{$state.x}b", "tab\there", 7, null, undefined, ["ping"]]) expect(pingWord(bad)).toBe(false);
  });
  test("a row of the first list is held the same way", () => {
    expect(feedRow({ title: "x" }, ["title"])).toEqual({ title: "x" });
    for (const bad of [null, undefined, "x", 7, [], [{ title: "x" }], { title: "" }, {}]) expect(feedRow(bad, ["title"])).toBeNull();
  });
});

describe("a feed's backoff", () => {
  test("1 s, then 2, 4, 8, 16, and 30 at the most", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20, 1000].map((n) => feedBackoff(n, 0.5))).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000, 30_000]);
  });
  test("each from four fifths to six fifths of that, so pages that dropped together do not return together", () => {
    expect(feedBackoff(0, 0)).toBe(800);
    expect(feedBackoff(0, 1)).toBe(1200);
    expect(feedBackoff(5, 0)).toBe(24_000);
    expect(feedBackoff(5, 1)).toBe(36_000);
    expect(feedBackoff(2, -3)).toBe(3200);
    expect(feedBackoff(2, 9)).toBe(4800);
    for (let i = 0; i < 50; i++) { const w = feedBackoff(3); expect(w).toBeGreaterThanOrEqual(6400); expect(w).toBeLessThanOrEqual(9600); }
  });
  test("a count that is no count waits as the first does", () => {
    expect(feedBackoff(-4, 0.5)).toBe(1000);
    expect(feedBackoff(1.9, 0.5)).toBe(2000);
  });
});

describe("a feed's list", () => {
  const r = (id: string) => ({ id });
  test("the newest first, and no more than it keeps", () => {
    expect(feedMerge([r("a")], [r("b")], 5)).toEqual([r("b"), r("a")]);
    expect(feedMerge([r("c"), r("b"), r("a")], [r("e"), r("d")], 4)).toEqual([r("e"), r("d"), r("c"), r("b")]);
    expect(feedMerge([r("a")], [], 1)).toEqual([r("a")]);
    expect(feedMerge([], [], 5)).toEqual([]);
  });
  test("one sent twice is drawn once, by its key; without a key every one is kept", () => {
    expect(feedMerge([r("b"), r("a")], [r("b")], 5, "id")).toEqual([r("b"), r("a")]);
    expect(feedMerge([r("b"), r("a")], [r("b")], 5)).toEqual([r("b"), r("b"), r("a")]);
    expect(feedMerge([], [r("a"), r("a"), r("a")], 5, "id")).toEqual([r("a")]);
    // a number is a key as much as a word is; one with no key of its own is kept
    expect(feedMerge([{ id: 7 }], [{ id: 7 }, { id: "7" }], 5, "id")).toEqual([{ id: 7 }]);
    expect(feedMerge([{ n: 1 }], [{ n: 2 }], 5, "id")).toEqual([{ n: 2 }, { n: 1 }]);
    expect(feedMerge([{ id: null }], [{ id: null }], 5, "id")).toEqual([{ id: null }, { id: null }]);
  });
  test("it never keeps more than the ceiling, nor fewer than one, whatever it is handed", () => {
    expect(FEED_KEEP).toBe(50); expect(FEED_KEEP_MOST).toBe(500);
    const many = Array.from({ length: 700 }, (_, i) => r(String(i)));
    expect(feedMerge([], many, 9999)).toHaveLength(500);
    expect(feedMerge([], many, 0)).toHaveLength(1);
    expect(feedMerge([], many, -3)).toHaveLength(1);
    expect(feedMerge([], many, 2.9)).toHaveLength(2);
    expect(feedMerge([], many, NaN)).toHaveLength(1);
    expect(feedMerge([], many, 500)).toHaveLength(500);
    expect(feedMerge([], many, 501)).toHaveLength(500);
  });
});

describe("a feed's address", () => {
  const https = { protocol: "https:", host: "quakes.example.com" }, http = { protocol: "http:", host: "127.0.0.1:4440" };
  test("the path the page file wrote, on the page's own host, over the page's own kind of line", () => {
    expect(feedAddress("/api/v1/ws", https)).toBe("wss://quakes.example.com/api/v1/ws");
    expect(feedAddress("/api/v1/ws", http)).toBe("ws://127.0.0.1:4440/api/v1/ws");
    expect(feedAddress("/ws", https)).toBe("wss://quakes.example.com/ws");
    expect(feedAddress("/a.b/c_d/e-f~g", https)).toBe("wss://quakes.example.com/a.b/c_d/e-f~g");
  });
  test("nothing for what is not a plain path of this site", () => {
    for (const bad of ["", "/", "ws", "api/v1/ws", "//evil.example/ws", "/\\evil.example/ws", "wss://evil.example/ws", "https://evil.example/ws", "/api/../ws", "/api/./ws", "/api/v1/ws/", "/api//ws",
      "/api/v1/ws?x=1", "/api/v1/ws#x", "/api/v1/ws@evil.example", "/api/v1/w s", "/api/%2e%2e/ws", "/api/v1/ws。evil", "/api:80/ws", null, undefined, 7, ["/ws"]]) expect(feedAddress(bad, https)).toBeNull();
  });
});

describe("what a page file may say of a timer", () => {
  test("every: so many seconds, written into the read", () => {
    const g = gen(PAGE(`{ api: /api/v1/status, every: 30 }`, `  - prose: "State: {$data.it.state}."`));
    expect(g.fault).toBe("");
    expect(g.page).toContain(`A.useApi(A.apiAddress(["/api/v1/status"]), { map: true, every: 30 });`);
    expect(g.table).toContain(`reads: ["/api/v1/status"]`);
    expect(g.table).not.toContain("feeds");
  });
  test("a source with none is read once, as before", () => {
    const g = gen(PAGE(`{ api: /api/v1/status }`, `  - prose: "State: {$data.it.state}."`));
    expect(g.page).toContain(`A.useApi(A.apiAddress(["/api/v1/status"]), { map: true });`);
  });
  test("5 at the least and a day at the most; a number", () => {
    const D = (v: string) => gen(PAGE(`{ api: /api/v1/status, every: ${v} }`, `  - prose: "State: {$data.it.state}."`)).fault;
    expect(D("5")).toBe(""); expect(D("86400")).toBe(""); expect(D("7.5")).toBe("");
    for (const bad of ["4", "0", "-30", "4.99", "86401", "soon", "\"30\"", "true", "[30]", "{ s: 30 }", ".inf", ".nan"]) expect(D(bad)).toContain(`"every" is how many seconds`);
  });
  test("a timer is an api source's: a static source takes none", () => {
    expect(gen(PAGE(`{ static: things, every: 30 }`)).fault).not.toBe("");
  });
});

describe("what a page file may say of a feed", () => {
  const F = (rest: string, feed = "/api/v1/ws") => gen(PAGE(`{ feed: ${feed}${rest ? `, ${rest}` : ""} }`));
  test("a path, and what the page keeps of it, written whole into the page", () => {
    const g = F(`label: the ticker, keep: 20, needs: [title, timestamp], key: dedup_key, start: "/api/v1/pulse/recent?limit=20", rows: /events`);
    expect(g.fault).toBe("");
    expect(g.page).toContain(`const api_it = A.useFeed("/api/v1/ws", { keep: 20, needs: ["title","timestamp"], key: "dedup_key", start: "/api/v1/pulse/recent?limit=20", rows: "/events" });`);
    // the kit's line for a feed and the holder that keeps its list still; no line of a read for it
    expect(g.page).toContain(`<FeedLine read={api_it} what={R.words(`);
    expect(g.page).toContain(`<FeedHold read={api_it}>`);
    expect(g.page).toContain(`</FeedHold>`);
    expect(g.page).not.toContain("ApiLine");
    // the page table: the line it listens on is a feed, and its first list is the one read
    expect(g.table).toContain(`reads: ["/api/v1/pulse/recent?limit=20"], feeds: ["/api/v1/ws"]`);
  });
  test("alone, it keeps 50 and reads no first list", () => {
    const g = F("");
    expect(g.fault).toBe("");
    expect(g.page).toContain(`const api_it = A.useFeed("/api/v1/ws", { keep: 50 });`);
    expect(g.table).toContain(`feeds: ["/api/v1/ws"]`);
    expect(g.table).not.toContain("reads:");
  });
  test("needs and key take one name as well as a list", () => {
    expect(F("needs: title").page).toContain(`needs: ["title"]`);
    expect(F("key: [id]").page).toContain(`key: "id"`);
  });
  test("refused: a feed that is not a plain path of the app's own host", () => {
    for (const bad of [`"wss://evil.example/ws"`, `"https://evil.example/ws"`, `"//evil.example/ws"`, `"/\\\\evil.example/ws"`, `"/api/v1/ws?token=1"`, `"/api/v1/ws#x"`, `"/api/../ws"`, `"/api/./ws"`, `"/api/v1/ws/"`, `"/"`, `ws`, `"api/v1/ws"`, `"/api/v1/{$param.kind}"`, `"/api/{$state.room}/ws"`,
      `"/api/v1/ws。evil"`, `"/api v1/ws"`, `"/api/v1/ws@evil.example"`, `7`, `[/api/v1/ws]`, `""`]) expect(F("", bad).fault).toContain(`"feed" is a path on the app's own host, written whole`);
  });
  test("refused: keep that is no whole number from 1 to the ceiling", () => {
    expect(F("keep: 1").fault).toBe(""); expect(F("keep: 500").fault).toBe("");
    for (const bad of ["501", "0", "-1", "9999", "2.5", "many", "\"20\"", "[20]"]) expect(F(`keep: ${bad}`).fault).toContain(`"keep" is how many of the newest messages the list holds, a whole number from 1 to 500`);
  });
  test("refused: needs and key that are not names; a key of two", () => {
    for (const bad of ["7", "[]", "[title, 7]", "\"a b\"", "[constructor]", "__proto__", "\"{$param.x}\"", "{ a: b }"]) expect(F(`needs: ${bad}`).fault).toContain(`"needs" is the fields a message must have`);
    for (const bad of ["7", "[]", "[id, at]", "\"a b\"", "toString"]) expect(F(`key: ${bad}`).fault).toContain(`"key" is the one field that tells two messages apart`);
  });
  test("refused: a first list that is not an address of the app's own host written whole; rows without it", () => {
    expect(F(`start: /api/v1/recent`).fault).toBe("");
    expect(F(`start: "/api/v1/recent?limit=30&order=desc"`).fault).toBe("");
    for (const bad of [`"https://evil.example/recent"`, `"//evil.example/recent"`, `"/api/v1/{$param.kind}"`, `"/api/v1/recent?limit={$state.n}"`, `"/api/../recent"`, `"/api/v1/recent?a=1?b=2"`, `"/api/v1/recent#x"`, `"/api/v1/recent?next=//evil.example"`, `"recent"`, `7`, `"/api/v1/recent?q=a b"`])
      expect(F(`start: ${bad}`).fault).toContain(`"start" is an address on the app's own host read once`);
    expect(F(`rows: /events`).fault).toContain(`"rows" is where the list is in what "start" answers`);
    for (const bad of ["events", "7", "\"/\"", "\"/a//b\""]) expect(F(`start: /api/v1/recent, rows: ${bad}`).fault).toContain(`"rows" is where the list is in what "start" answers`);
  });
  test("only: and ping: are written into the page, and the page table says the one word the page may send", () => {
    const g = F(`only: { type: pulse, kind: [quake, alert] }, ping: { say: ping, every: 25 }, start: /api/v1/recent`);
    expect(g.fault).toBe("");
    expect(g.page).toContain(`A.useFeed("/api/v1/ws", { keep: 50, start: "/api/v1/recent", only: {"type":["pulse"],"kind":["quake","alert"]}, ping: {"say":"ping","every":25} });`);
    expect(g.table).toContain(`reads: ["/api/v1/recent"], feeds: [{"path":"/api/v1/ws","says":"ping"}]`);
    expect(F(`only: { n: 7, on: true }`).page).toContain(`only: {"n":[7],"on":[true]}`);
  });
  test("refused: only that is no map of a field to its values", () => {
    expect(F(`only: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1, h: 1 }`).fault).toBe("");
    expect(F(`only: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1, h: 1, i: 1 }`).fault).toContain(`"only" says which messages are the page's`);
    expect(F(`only: { type: [${Array.from({ length: 33 }, (_, i) => `k${i}`).join(", ")}] }`).fault).toContain(`"only" says which messages are the page's`);
    for (const bad of ["pulse", "[pulse]", "{}", "{ type: [] }", "{ type: { a: b } }", "{ type: [[a]] }", "{ \"a b\": x }", "{ toString: x }", "{ type: \"{$param.kind}\" }", "{ type: ~ }", `{ type: "${"x".repeat(65)}" }`, "{ type: .inf }"]) expect(F(`only: ${bad}`).fault).toContain(`"only" says which messages are the page's`);
  });
  test("refused: a ping that is no fixed word on a timer of 10 to 300 seconds", () => {
    expect(F(`ping: { say: ping, every: 10 }`).fault).toBe(""); expect(F(`ping: { say: "{\\"type\\":\\"ping\\"}", every: 300 }`).fault).toBe("");
    for (const bad of ["ping", "25", "[ping, 25]", "{ say: ping }", "{ every: 25 }", "{ say: ping, every: 9.9 }", "{ say: ping, every: 5 }", "{ say: ping, every: 301 }", "{ say: ping, every: soon }", "{ say: \"\", every: 25 }", "{ say: \"{$param.kind}\", every: 25 }", "{ say: \"p\u00efng\", every: 25 }", "{ say: 7, every: 25 }", `{ say: "${"x".repeat(129)}", every: 25 }`])
      expect(F(`ping: ${bad}`).fault).toContain(`"ping" is a keep-alive`);
    expect(F(`ping: { say: ping, every: 25, to: /other }`).fault).toContain("a feed's ping");
  });
  test("refused: what a feed has no use for (it says nothing but its keep-alive)", () => {
    for (const extra of ["query: { a: b }", "when: $state.on", "every: 30", "paged: { page: p, per: 20 }", "pointer: /events", "snapshot: { static: things }", "send: hello", "method: POST", "say: ping"]) expect(F(extra).fault).toContain("a feed");
    expect(gen(PAGE(`{ api: /api/v1/status, feed: /api/v1/ws }`)).fault).not.toBe("");
  });
  test("a page with a parameter: each sample address carries the feed", () => {
    const g = gen(`page:\n  path: /live/:room\n  title: Live\n  description: What is happening now.\n  samples: [/live/a]\ndata:\n  it: { feed: /api/v1/ws, start: /api/v1/recent }\nlayout:\n  - each: $data.it\n    key: id\n    do:\n      - prose: "{$item.title}"\n`);
    expect(g.fault).toBe("");
    expect(g.table).toContain(`samples: [{"path":"/live/a","reads":["/api/v1/recent"],"feeds":["/api/v1/ws"]}]`);
    expect(gen(`page:\n  path: /live/:room\n  title: Live\n  description: What is happening now.\n  samples: [/live/a]\ndata:\n  it: { feed: /api/v1/ws, ping: { say: ping, every: 25 } }\nlayout:\n  - each: $data.it\n    key: id\n    do:\n      - prose: "{$item.title}"\n`).table).toContain(`samples: [{"path":"/live/a","feeds":[{"path":"/api/v1/ws","says":"ping"}]}]`);
    const d = declaredPages([{ path: "/live/:room", samples: [{ path: "/live/a", reads: ["/api/v1/recent"], feeds: ["/api/v1/ws"] }] }]);
    expect(d[1]).toEqual({ path: "/live/a", reads: ["/api/v1/recent"], feeds: ["/api/v1/ws"] });
  });
});

describe("the check's data step and a page's websockets", () => {
  const open = (path: string, sent: string[] = []) => ({ path, open: true, sent });
  const WS = [{ path: "/api/v1/ws" }], PINGED = [{ path: "/api/v1/ws", says: "ping" }];
  test("the feeds a page declares: a path, or a path with its keep-alive's word", () => {
    expect(feedsOf(["/api/v1/ws", { path: "/api/v1/b", says: "ping" }])).toEqual([{ path: "/api/v1/ws" }, { path: "/api/v1/b", says: "ping" }]);
    expect(feedsOf(undefined)).toEqual([]); expect(feedsOf("/api/v1/ws")).toEqual([]); expect(feedsOf([7, null, { says: "ping" }, { path: "/x", says: 7 }])).toEqual([{ path: "/x" }]);
  });
  test("a declared feed that is open and sent nothing, or only its keep-alive, is right", () => {
    expect(judgeFeeds(WS, [open("/api/v1/ws")])).toEqual({ wrong: [], notes: [] });
    expect(judgeFeeds(PINGED, [open("/api/v1/ws")])).toEqual({ wrong: [], notes: [] });
    expect(judgeFeeds(PINGED, [open("/api/v1/ws", ["ping", "ping"])])).toEqual({ wrong: [], notes: [] });
    // one that dropped and was opened again is right as long as one is open
    expect(judgeFeeds(WS, [{ path: "/api/v1/ws", open: false, sent: [] }, open("/api/v1/ws")])).toEqual({ wrong: [], notes: [] });
    expect(judgeFeeds([], [])).toEqual({ wrong: [], notes: [] });
  });
  test("wrong: declared and never opened; opened and not open", () => {
    expect(judgeFeeds(WS, []).wrong).toEqual(["declares the feed /api/v1/ws and never opened it"]);
    expect(judgeFeeds(WS, [{ path: "/api/v1/ws", open: false, sent: [] }]).wrong).toEqual(["opened the feed /api/v1/ws and the line did not stay open (nothing answers a websocket there)"]);
  });
  test("wrong: anything sent down it but the keep-alive it declares", () => {
    expect(judgeFeeds(WS, [open("/api/v1/ws", ["ping"])]).wrong).toEqual([`sent 1 message down the feed /api/v1/ws ("ping"): a feed sends nothing but a keep-alive it declares, and this one declares none`]);
    expect(judgeFeeds(PINGED, [open("/api/v1/ws", ["ping", "subscribe all", "ping"]), open("/api/v1/ws", ["PING"])]).wrong).toEqual([`sent 2 messages down the feed /api/v1/ws ("subscribe all"): a feed sends nothing but its keep-alive, "ping"`]);
    expect(judgeFeeds(PINGED, [open("/api/v1/ws", ["ping "])]).wrong).toHaveLength(1);
  });
  test("a websocket not declared: wrong on a page that declares feeds, said on one that declares none", () => {
    expect(judgeFeeds(WS, [open("/api/v1/ws"), open("/api/v1/other")])).toEqual({ wrong: ["opens a websocket at /api/v1/other, not declared (its feeds in the page table)"], notes: [] });
    expect(judgeFeeds([], [open("/api/v1/other"), open("/api/v1/other", ["hello"])])).toEqual({ wrong: [], notes: [`opens a websocket at /api/v1/other, which the page table does not declare (feeds: ["/api/v1/other"])`] });
  });
  test("the declarations themselves: feeds is a list of plain paths on the app's own host, each with its keep-alive's word or without", () => {
    expect(declProblems([{ path: "/live", feeds: ["/api/v1/ws", { path: "/api/v1/b", says: "ping" }] }])).toEqual([]);
    for (const bad of ["/api/v1/ws", [7], [{ path: "/api/v1/ws" }], [{ path: "/api/v1/ws", says: "" }], [{ path: "/api/v1/ws", says: "{$param.x}" }], [{ path: "/api/v1/ws", says: "ping", to: "wss://evil.example" }], [{ says: "ping" }], [["/api/v1/ws"]]])
      expect(declProblems([{ path: "/live", feeds: bad }])).toEqual([`/live: feeds is a list of paths the page listens on, each a path or a path with its keep-alive's word ({ path: "/api/v1/ws", says: "ping" })`]);
    for (const bad of ["wss://evil.example/ws", "//evil.example/ws", "/api/v1/ws?x=1", "/api/../ws", "api/ws", "/api/v1/ws/"]) {
      expect(declProblems([{ path: "/live", feeds: [bad] }])[0]).toContain("is not a plain path on the app's own host");
      expect(declProblems([{ path: "/live", feeds: [{ path: bad, says: "ping" }] }])[0]).toContain("is not a plain path on the app's own host");
    }
    expect(declProblems([{ path: "/live", feeds: ["/api/v1/auth/ws"] }])[0]).toContain("is the kit's frame");
  });
});

describe("the kit's local server passes a websocket through", () => {
  test("which requests ask for one, and where the line goes on to", () => {
    expect(wantsSocket(new Request("http://x/", { headers: { upgrade: "websocket" } }))).toBe(true);
    expect(wantsSocket(new Request("http://x/", { headers: { upgrade: "WebSocket" } }))).toBe(true);
    expect(wantsSocket(new Request("http://x/"))).toBe(false);
    expect(wantsSocket(new Request("http://x/", { headers: { upgrade: "h2c" } }))).toBe(false);
    expect(pipeTo("http://127.0.0.1:8150/api/v1/ws")).toEqual({ up: "ws://127.0.0.1:8150/api/v1/ws", sock: null, early: [] });
    expect(pipeTo("https://a.example/api/v1/ws", "?room=1").up).toBe("wss://a.example/api/v1/ws?room=1");
  });
  test("a message the browser sends before ours to the service is open waits, and goes first when it opens", () => {
    const d = pipeTo("http://127.0.0.1:9/ws"), sent: unknown[] = [];
    const line = { data: d, send: () => 0, close: () => 0 };
    PIPE.message(line, "one"); PIPE.message(line, "two");
    expect(d.early).toEqual(["one", "two"]);
    d.sock = { readyState: 1, send: (m: unknown) => sent.push(m) } as unknown as WebSocket;
    PIPE.message(line, "three");
    expect(sent).toEqual(["three"]); expect(d.early).toEqual(["one", "two"]);
    d.sock = { readyState: 0, send: (m: unknown) => sent.push(m) } as unknown as WebSocket;
    PIPE.message(line, "four");
    expect(d.early).toEqual(["one", "two", "four"]);
  });
  test("each side's messages reach the other, a message sent early waits, and either side closing closes both", async () => {
    const got: string[] = [];
    let closedUp = 0;
    const service = Bun.serve({ port: 0, hostname: "127.0.0.1", websocket: { open(w) { w.send("hello from the service"); }, message(w, m) { got.push(String(m)); w.send(`echo ${String(m)}`); if (m === "hang up") w.close(); }, close() { closedUp++; } },
      fetch(req, server) { return server.upgrade(req) ? undefined : new Response("no", { status: 400 }); } });
    const front = Bun.serve<Pipe>({ port: 0, hostname: "127.0.0.1", websocket: PIPE,
      fetch(req, server) { const u = new URL(req.url); return wantsSocket(req) && server.upgrade(req, { data: pipeTo(`http://127.0.0.1:${service.port}${u.pathname}`, u.search) }) ? undefined : new Response("plain", { status: 200 }); } });
    try {
      const heard: string[] = [];
      const ws = new WebSocket(`ws://127.0.0.1:${front.port}/api/v1/ws?room=1`);
      const closed = new Promise<void>((r) => { ws.onclose = () => r(); });
      ws.onmessage = (e) => heard.push(String(e.data));
      ws.onopen = () => ws.send("early");   // ours to the service may not be open yet: it waits
      const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await Bun.sleep(20); return f(); };
      expect(await until(() => heard.includes("echo early"))).toBe(true);
      expect(heard[0]).toBe("hello from the service");
      ws.send("second");
      expect(await until(() => heard.includes("echo second"))).toBe(true);
      expect(got).toEqual(["early", "second"]);
      // the service hangs up: the browser's line closes too
      ws.send("hang up");
      await Promise.race([closed, Bun.sleep(3000)]);
      expect(ws.readyState).toBe(3);
      // the browser hangs up: ours to the service closes too
      const before = closedUp;
      const ws2 = new WebSocket(`ws://127.0.0.1:${front.port}/api/v1/ws`);
      await new Promise<void>((r) => { ws2.onmessage = () => r(); });
      ws2.close();
      expect(await until(() => closedUp > before)).toBe(true);
      // a request that is no websocket is answered as before
      expect(await (await fetch(`http://127.0.0.1:${front.port}/api/v1/ws`)).text()).toBe("plain");
    } finally { front.stop(true); service.stop(true); }
  });
  test("nothing answers behind it: the browser's line is closed, not left open", async () => {
    const dead = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("no socket here", { status: 404 }) });
    const front = Bun.serve<Pipe>({ port: 0, hostname: "127.0.0.1", websocket: PIPE, fetch(req, server) { return server.upgrade(req, { data: pipeTo(`http://127.0.0.1:${dead.port}/ws`) }) ? undefined : new Response("plain"); } });
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${front.port}/ws`);
      await Promise.race([new Promise<void>((r) => { ws.onclose = () => r(); }), Bun.sleep(4000)]);
      expect(ws.readyState).toBe(3);
    } finally { front.stop(true); dead.stop(true); }
  });
});

describe("the feed's words", () => {
  test("every one in English, Spanish and Japanese, with what it fills in", () => {
    const keys = ["what", "connecting", "live", "retrying", "offline", "new", "newOne", "dropped", "droppedOne"];
    for (const lang of ["en", "es", "ja"]) {
      const feed = (JSON.parse(readFileSync(join(import.meta.dir, `../src/copy/${lang}.json`), "utf8")) as { kit: { feed: Record<string, string> } }).kit.feed;
      expect(Object.keys(feed).sort()).toEqual([...keys].sort());
      for (const k of ["connecting", "live", "retrying", "offline"]) expect(feed[k]).toContain("{what}");
      for (const k of ["new", "dropped"]) expect(feed[k]).toContain("{n}");
      for (const k of keys) expect(feed[k]).not.toContain(String.fromCharCode(0x2014));
    }
  });
});

describe("a value's letters in prose join nothing", () => {
  const V = proseValue, draw = (md: string) => (safeMarked.parse(md, { async: false }) as string).trim();
  test("no bare link is made of values and what is written between them", () => {
    const forms: [string, string][] = [
      [`Station ${V("www")}.${V("evil")}.${V("example")}`, "Station www.evil.example"],
      [`${V("www")}.example.com/x`, "www.example.com/x"],
      [`www.${V("evil")}.com`, "www.evil.com"],
      [`${V("https")}://${V("evil")}.${V("example")}/x`, "https://evil.example/x"],
      [`${V("https")}://example.com/x`, "https://example.com/x"],
      [`http${V("s")}://evil.example/x`, "https://evil.example/x"],
      [`${V("user")}@${V("evil")}.${V("example")}`, "user@evil.example"],
      [`someone@${V("evil")}.com`, "someone@evil.com"],
      [`${V("user")}@example.com`, "user@example.com"],
      [`someone@${V(1)}.${V(2)}`, "someone@1.2"],
      [`&lt;${V("https")}:${V("evil")}&gt;`, "&lt;https:evil&gt;"],
    ];
    for (const [md, words] of forms) expect(draw(md)).toBe(`<p>${words}</p>`);
    expect(draw(`<${V("https")}:${V("evil")}>`)).not.toContain("<a ");
  });
  test("a link the page file wrote is the same link, and marks set round a value still work", () => {
    expect(draw(`[the slot](/dex/${V("us-7000")}/x)`)).toBe(`<p><a href="/dex/us-7000/x">the slot</a></p>`);
    expect(draw(`https://example.com/x/${V("a b")}`)).toBe(`<p><a href="https://example.com/x/a%20b" rel="noopener noreferrer">https://example.com/x/a&#32;b</a></p>`);
    expect(draw(`![p](/p/${V("a")}.png)`)).toBe(`<p><img src="/p/a.png" alt="p"></p>`);
    expect(draw(`**${V("bold")}** _${V("it")}_ ~~${V("off")}~~ \`${V("co-de")}\` ${V(7)}th`)).toBe(`<p><strong>bold</strong> <em>it</em> <del>off</del> <code>co&#45;de</code> 7th</p>`);
  });
  test("the edge never reaches the reader, a value cannot write one, and no value is still none", () => {
    expect(carryEdged("")).toBe(""); expect(proseValue(null)).toBe("");
    expect(inPage(carryEdged("ab"))).toBe("ab"); expect(inAddress(carryEdged("ab"))).toBe("ab");
    expect(inPage(carryEdged("a\u{10FF1F}b"))).toBe("a\uFFFDb"); expect(inAddress(carryEdged("\u{10FF1F}"))).toBe("\uFFFD");
  });
});

describe("mathematics in Markdown from data", () => {
  const draw = (md: string, hosts: string[] = [], math = true) => dataMarked(hosts, math).parse(md, { async: false }) as string;
  test("is found where the widget asks for it, and left as typed where it does not", () => {
    expect(mathExtension.extensions).toHaveLength(2);
    expect(draw("Energy $E = mc^2$ here")).toContain(`<span class="math" data-tex="E = mc^2">`);
    expect(draw("$$a < b$$")).toContain(`<div class="math display" data-tex="a &lt; b">`);
    expect(draw("Energy $E = mc^2$ here", [], false)).toBe("<p>Energy $E = mc^2$ here</p>\n");
  });
  test("and the links and HTML beside it are held as before", () => {
    const h = draw("$x$ [a](https://evil.example/x) [b](https://example.com/y) <img src=x onerror=alert(1)>", ["example.com"]);
    expect(h).not.toContain("evil.example"); expect(h).toContain(`href="https://example.com/y" rel="noopener noreferrer"`); expect(h).not.toContain("<img");
    expect(draw("[b](https://example.com/y)", [])).not.toContain("<a ");
  });
});
