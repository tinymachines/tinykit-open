// lib/io: the parts a browser is not needed for (fetch stubbed): headers in every form keep Accept and the caller's
// own, a quiet call never counts, a waited-on one counts until it settles, a refusal says the service's own words,
// timeout 0 waits, busy() carries progress, and the label is the oldest's.
import { afterEach, describe, expect, test } from "bun:test";
import { busy, busyWhile, io, ioJson, ioState, IoError } from "../src/lib/io";

const real = globalThis.fetch;
let seen: Headers | null = null;
function answer(status: number, body: unknown, ms = 0) {
  globalThis.fetch = (async (_: RequestInfo | URL, init?: RequestInit) => {
    seen = new Headers(init?.headers);
    // as fetch does: a signal that aborts rejects with its reason
    if (ms) await new Promise((r, no) => { const t = setTimeout(r, ms); init?.signal?.addEventListener("abort", () => { clearTimeout(t); no(init.signal!.reason); }); });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}
afterEach(() => { globalThis.fetch = real; seen = null; });

describe("ioJson's headers", () => {
  for (const [kind, h] of [["an object", { "x-k": "1" }], ["a Headers", new Headers({ "x-k": "1" })], ["a list of pairs", [["x-k", "1"]]]] as const) {
    test(`keeps ${kind} and adds Accept`, async () => {
      answer(200, { a: 1 });
      expect(await ioJson("/x", { headers: h as HeadersInit, quiet: true })).toEqual({ a: 1 });
      expect(seen?.get("x-k")).toBe("1");
      expect(seen?.get("accept")).toBe("application/json");
    });
  }
  test("leaves the caller's own Accept", async () => {
    answer(200, { a: 1 });
    await ioJson("/x", { headers: { accept: "application/vnd.x+json" }, quiet: true });
    expect(seen?.get("accept")).toBe("application/vnd.x+json");
  });
});

test("a refusal is an IoError in the service's words, or its status", async () => {
  answer(409, { detail: "That handle is taken." });
  const e = await ioJson("/x", { quiet: true }).catch((x) => x);
  expect(e).toBeInstanceOf(IoError);
  expect([e.status, e.message]).toEqual([409, "That handle is taken."]);
  answer(500, "oops");
  expect((await ioJson("/x", { quiet: true }).catch((x) => x)).message).toBe("The service said 500.");
});

test("a waited-on call counts until it settles; a quiet one never does", async () => {
  answer(200, {}, 30);
  const p = io("/x", { label: "Opening your book" });
  expect(ioState()).toMatchObject({ busy: true, label: "Opening your book", count: 1 });
  await p;
  expect(ioState().busy).toBe(false);
  const q = io("/x", { quiet: true });
  expect(ioState().busy).toBe(false);
  await q;
});

test("a timeout gives up with a TimeoutError; 0 waits", async () => {
  answer(200, {}, 60);
  const e = await io("/x", { quiet: true, timeout: 20 }).catch((x) => x);
  expect(e?.name).toBe("TimeoutError");
  expect((await io("/x", { quiet: true, timeout: 0 })).status).toBe(200);
  expect((await io("/x", { quiet: true, timeout: undefined })).status).toBe(200);
});

test("busy() carries progress, clamped, and the oldest wait's label is the one said", async () => {
  const a = busy("Bringing your book");
  const b = busy("Reading the rest");
  a.progress(0.42);
  expect(ioState()).toMatchObject({ label: "Bringing your book", count: 2, progress: 0.42 });
  a.progress(7);
  expect(ioState().progress).toBe(1);
  a.done();
  expect(ioState()).toMatchObject({ label: "Reading the rest", count: 1, progress: null });
  b.done();
  b.done();
  expect(ioState().busy).toBe(false);
  expect(await busyWhile("Thinking", Promise.resolve(5))).toBe(5);
  expect(ioState().busy).toBe(false);
});

test("a 2xx that is not JSON is a refusal, not data; an empty answer is undefined", async () => {
  globalThis.fetch = (async () => new Response("<!doctype html><title>shell</title>", { status: 200, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
  const e = await ioJson("/x", { quiet: true }).catch((x) => x);
  expect(e).toBeInstanceOf(IoError);
  expect(e.message).toContain("not JSON");
  globalThis.fetch = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
  expect(await ioJson("/x", { quiet: true })).toBeUndefined();
});

test("a hint rides with its label, and the oldest's is the one said", async () => {
  const a = busy("Drafting a reply", "It can take a minute or two when the model has to load.");
  const b = busy("Reading the rest");
  expect(ioState()).toMatchObject({ label: "Drafting a reply", hint: "It can take a minute or two when the model has to load." });
  a.done();
  expect(ioState()).toMatchObject({ label: "Reading the rest", hint: "" });
  b.done();
});

