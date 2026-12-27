// lib/shelf's two ways of not keeping, with no browser: no IndexedDB at all is ShelfClosed in its own words (a browser
// that keeps nothing), and a store whose opening waits on another tab with an older copy of the site is ShelfBlocked,
// a ShelfClosed too, in words that say what to do. lib/job tells them apart: only the first holds a result in memory.
import { afterEach, describe, expect, test } from "bun:test";
import { defineApp } from "../src/app";
import { useAccount } from "../src/lib/account";
import { shelf, shelfReader, ShelfBlocked, ShelfClosed } from "../src/lib/shelf";

defineApp({ name: "shelftest", title: "Shelf test", tagline: "t", site: "https://example.invalid", logo: "/logo.svg" } as Parameters<typeof defineApp>[0]);
// the account known (signed out), so the shelf does not wait for it
useAccount.setState({ loaded: true, reached: true, me: null });
const rec = { id: "a", title: "A", v: 1, meta: {}, body: { x: 1 } };
const g = globalThis as { indexedDB?: unknown };
afterEach(() => { delete g.indexedDB; });

describe("lib/shelf, not kept", () => {
  test("no IndexedDB: ShelfClosed in its own words, not ShelfBlocked", async () => {
    delete g.indexedDB;
    const e = await shelf("t").put(rec).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ShelfClosed);
    expect(e).not.toBeInstanceOf(ShelfBlocked);
    expect((e as Error).message).toBe("This browser will not let this site keep anything on this device.");
  });

  test("an opening blocked by another tab: ShelfBlocked, a ShelfClosed too, saying to close that tab", async () => {
    g.indexedDB = { open: () => { const r: { onblocked?: () => void } = {}; setTimeout(() => r.onblocked?.(), 0); return r; } };
    const e = await shelf("t").put(rec).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ShelfBlocked);
    expect(e).toBeInstanceOf(ShelfClosed);
    expect((e as Error).message).toBe("Another tab holds an older copy of this site; close it.");
  });

  test("the reader is the account's id, or local signed out (lib/job holds a result for it)", () => {
    expect(shelfReader()).toBe("local");
    useAccount.setState({ me: { id: "u1" } as never });
    expect(shelfReader()).toBe("u1");
    useAccount.setState({ me: null });
    expect(shelfReader()).toBe("local");
  });
});
