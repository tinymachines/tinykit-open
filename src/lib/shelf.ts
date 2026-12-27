// Things kept in this browser only (IndexedDB). Never synced to the account, never sent. Not encrypted: anyone using
// this browser can read it.
//
// A shelf is one kind of record an app keeps for the reader on this device (the transcripts it brought here). Every
// record belongs to who kept it: the signed-in account's id, or "local" signed out. A reader sees only their own; the
// rest are counted, never named, and nothing ever moves a record from one to another. Nothing is deleted on its own:
// a full shelf says so (ShelfFull) and the reader chooses what goes.
//
// This module never reaches the network: no fetch, no beacon, no socket, and nothing that syncs. The kit's lint and
// its check both hold it to that (eslint.config.js, scripts/check.sh).
//
//   const s = shelf<Body, Meta>("youtube-transcript", { maxItem: 8e6, maxBytes: 200e6 });   the limits stay with the name:
//                                                         a later shelf("youtube-transcript") keeps to them too
//   await s.put({ id, title, sub, v: 1, meta, body })     one record, head and body together; replaces by id
//   const heads = await s.list()                          newest first, bodies never read
//   const item = await s.get(id)                          the body too; marks it opened
//   const { heads, hidden } = useShelf<Meta>("youtube-transcript")
//
// The database is `${prefix}:shelf`, version 1: stores heads (the list), bodies (apart, so a list never loads one) and
// jobs (what this device started, for lib/job to pick up again after a reload). A record's `opened` starts as its `at`
// (put and bring back both set it), so the index by_who_shelf_opened holds every record, never-opened ones first.
//
// Who reads: the account's id, or "local". Offline, the last one known (key("shelf-who")); signing out sets that to
// "local" in lib/account, whether or not a shelf is on the page, so a reload offline never shows the last account's.
//
// A backup (exportAll) is JSON: { v: 1, app, shelf, exported_at, items: [{ head, body, sha256 }] }. A body goes in as
// JSON with each Blob as { $blob: { type, base64 } }, so a picture comes back as the picture; the hash is of that JSON,
// which carries the Blob's bytes. A body JSON cannot carry back as it was (a Map, a Set, a Date, an ArrayBuffer, a
// number that is not finite) is refused with an error: a backup never loses part of a record without saying so.
// Bringing one back (importAll) writes the dates as toISOString, so the newest-first order and "a newer at replaces"
// hold whatever ISO form the file used; it counts what it refused by why (`refused`: a body that does not match its
// hash; `unreadable`: not a record, or a Blob it cannot decode); and when the shelf fills partway, what came back
// stays, the list is told, and the ShelfFull it throws carries the counts so far (`sofar`).
//
// useShelf is built on useState and useEffect, not useSyncExternalStore as lib/bench is: the heads come from IndexedDB,
// which only answers later, so there is no snapshot to read synchronously; a read on each change is the store here.
import { useEffect, useState } from "react";
import { app, key } from "../app";
import { useAccount } from "./account";

export interface ShelfHead<M = Record<string, unknown>> {
  id: string; shelf: string;
  /** the account id, or "local" when signed out */
  who: string;
  title: string; sub?: string;
  /** ISO, when it was kept here */
  at: string;
  /** ISO, when it was last opened here; when it was kept, until it is opened */
  opened?: string;
  /** bytes of the body as kept (UTF-8 for text) */
  size: number;
  /** the body's shape version (the app's) */
  v: number;
  /** small facts for the list and the provenance */
  meta?: M;
}
export interface ShelfItem<B, M = Record<string, unknown>> extends ShelfHead<M> { body: B }
export interface PendingJob { id: string; shelf: string; who: string; label: string; sent: string; input: Record<string, unknown>; last?: Record<string, unknown> }
export interface Usage {
  /** bytes this reader keeps on this shelf */
  mine: number;
  /** records this reader keeps on this shelf */
  count: number;
  /** records on this shelf kept under another account (or signed out) */
  hidden: number;
  /** what the browser says this site uses and may use, when it says */
  used: number | null; quota: number | null;
  /** the browser has agreed not to clear this site's storage under pressure */
  persisted: boolean;
}

export interface ImportCounts { added: number; same: number; replaced: number; refused: number; unreadable: number }
export class ShelfFull extends Error {
  /** set when bringing a backup back filled the shelf partway: what was done before it did */
  sofar?: ImportCounts;
  constructor(m = "This device has no room left for it.", sofar?: ImportCounts) { super(m); this.name = "ShelfFull"; if (sofar) this.sofar = sofar; }
}
export class ShelfClosed extends Error { constructor(m = "This browser will not let this site keep anything on this device.") { super(m); this.name = "ShelfClosed"; } }
/** The store is there but waits on another tab holding an older copy of this site: a passing state the reader can end by
 *  closing that tab, not a browser that keeps nothing. A ShelfClosed too, so a caller that tells only those apart
 *  still stops; one that cares (lib/job) says the reader's way out instead. */
export class ShelfBlocked extends ShelfClosed { constructor(m = "Another tab holds an older copy of this site; close it.") { super(m); this.name = "ShelfBlocked"; } }

const DB = () => key("shelf");
const WHO_KEY = () => key("shelf-who");
const ASKED_KEY = () => key("shelf-persist-asked");
const SEP = "|";
const HIGH = "￿";
const ITEM_MAX = 32 * 1024 * 1024;
type Head = ShelfHead<unknown> & { key: string };

// ---------------------------------------------------------------------------------------------------------------
// the database: opened on first use, never at import
// ---------------------------------------------------------------------------------------------------------------

let opening: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      if (typeof indexedDB === "undefined") throw new ShelfClosed();
      req = indexedDB.open(DB(), 1);
    } catch (e) { reject(e instanceof ShelfClosed ? e : new ShelfClosed()); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      // version 1; a later version only adds stores or indexes
      if (!db.objectStoreNames.contains("heads")) {
        const h = db.createObjectStore("heads", { keyPath: "key" });
        h.createIndex("by_who_shelf_at", ["who", "shelf", "at"]);
        h.createIndex("by_who_shelf_opened", ["who", "shelf", "opened"]);
        h.createIndex("by_shelf", "shelf");
      }
      if (!db.objectStoreNames.contains("bodies")) db.createObjectStore("bodies", { keyPath: "key" });
      if (!db.objectStoreNames.contains("jobs")) db.createObjectStore("jobs", { keyPath: "id" }).createIndex("by_who_shelf", ["who", "shelf"]);
    };
    req.onblocked = () => reject(new ShelfBlocked());
    req.onerror = () => reject(new ShelfClosed());
    req.onsuccess = () => {
      const db = req.result;
      // a newer copy of the site in another tab wants to upgrade: let it, and open again on the next use
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      resolve(db);
    };
  });
  opening.catch(() => { opening = null; });
  return opening;
}

/** false where IndexedDB is absent or this browser will not open it (some private windows) */
export async function shelfOpen(): Promise<boolean> {
  try { await openDb(); return true; } catch { return false; }
}

function isQuota(e: unknown): boolean {
  return !!e && typeof e === "object" && "name" in e && (e as { name: string }).name === "QuotaExceededError";
}
function why(e: unknown): Error {
  if (e instanceof ShelfFull || e instanceof ShelfClosed) return e;
  if (isQuota(e)) return new ShelfFull();
  return e instanceof Error ? e : new Error(String(e));
}

/** One transaction: `work` queues its requests, and what it returns is the answer once the transaction completes. */
async function tx<T>(stores: string[], mode: IDBTransactionMode, work: (t: IDBTransaction) => T | Promise<T>): Promise<T> {
  let db: IDBDatabase;
  try { db = await openDb(); } catch (e) { throw why(e); }
  return new Promise<T>((resolve, reject) => {
    let t: IDBTransaction;
    try { t = db.transaction(stores, mode); } catch (e) { reject(why(e)); return; }
    let out: T;
    let failed: unknown = null;
    t.oncomplete = () => (failed ? reject(why(failed)) : resolve(out));
    t.onabort = () => reject(why(failed ?? t.error ?? new Error("The device store gave up on it.")));
    t.onerror = (ev) => { failed = failed ?? t.error ?? (ev.target as IDBRequest | null)?.error; };
    try {
      Promise.resolve(work(t)).then((v) => { out = v; }, (e) => { failed = e; try { t.abort(); } catch { /* already over */ } });
    } catch (e) { failed = e; try { t.abort(); } catch { /* already over */ } }
  });
}

const req = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

// ---------------------------------------------------------------------------------------------------------------
// who is reading: the account's id, or "local"; the last known one when the account service could not be reached
// ---------------------------------------------------------------------------------------------------------------

function storedWho(): string | null { try { return localStorage.getItem(WHO_KEY()); } catch { return null; } }

// Who this tab last saw, so the stored one is written only when this tab's account changes, never on every read: a
// tab still signed in from its own point of view after another tab signed out must not write its id back over the
// "local" the sign-out stored.
let seenWho: string | null = null;
function whoNowSync(): string | null {
  const a = useAccount.getState();
  if (!a.loaded) return null;
  const w = a.me ? a.me.id : a.reached ? "local" : null;
  if (w === null) return storedWho() ?? "local";
  if (w !== seenWho) { seenWho = w; remember(w); }
  return w;
}
/** Who the records are for right now, without waiting: the account's id, or "local" (the last known one while the
 *  account is still loading). lib/job holds a result it could not keep under it, so another reader never gets it. */
export function shelfReader(): string { return whoNowSync() ?? storedWho() ?? "local"; }
function remember(w: string) { try { if (storedWho() !== w) localStorage.setItem(WHO_KEY(), w); } catch { /* not kept; asked again next time */ } }

/** Who the records are for, waiting up to 5 s for the account to be known (it loads once, as the app starts). */
function whoNow(): Promise<string> {
  const w = whoNowSync();
  if (w) return Promise.resolve(w);
  return new Promise((resolve) => {
    const done = (v: string) => { clearTimeout(timer); off(); resolve(v); };
    const timer = setTimeout(() => done(storedWho() ?? "local"), 5000);
    const off = useAccount.subscribe(() => { const v = whoNowSync(); if (v) done(v); });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// news of a change: other tabs by BroadcastChannel, this tab directly
// ---------------------------------------------------------------------------------------------------------------

const here = new Set<(shelf: string) => void>();
let channel: BroadcastChannel | null = null;
function chan(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel === "undefined") return channel;
  try {
    channel = new BroadcastChannel(key("shelf"));
    channel.onmessage = (e: MessageEvent<{ shelf?: string }>) => { if (typeof e.data?.shelf === "string") for (const f of here) f(e.data.shelf); };
  } catch { channel = null; }
  return channel;
}
function changed(shelf: string) {
  try { chan()?.postMessage({ shelf }); } catch { /* the other tabs look again when they come into view */ }
  for (const f of here) f(shelf);
}
function onChange(f: (shelf: string) => void): () => void { chan(); here.add(f); return () => { here.delete(f); }; }

// ---------------------------------------------------------------------------------------------------------------
// what an app calls
// ---------------------------------------------------------------------------------------------------------------

const enc = new TextEncoder();
const isBlob = (v: unknown): v is Blob => typeof Blob !== "undefined" && v instanceof Blob;
/** bytes of a body as kept: a Blob's size, text as UTF-8, anything else as its JSON in UTF-8 with each Blob inside it
 *  counted at its own size (JSON alone would make one `{}`) */
export function sizeOf(b: unknown): number {
  if (isBlob(b)) return b.size;
  if (typeof b === "string") return enc.encode(b).length;
  let blobs = 0;
  try {
    const json = JSON.stringify(b, (_k, v: unknown) => { if (isBlob(v)) { blobs += v.size; return null; } return v; });
    return enc.encode(json ?? "").length + blobs;
  } catch { return blobs; }
}

/** SHA-256 of a Blob or of a string's UTF-8 bytes, in hex. */
export async function sha256(b: Blob | string): Promise<string> {
  const buf = typeof b === "string" ? enc.encode(b) : new Uint8Array(await b.arrayBuffer());
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return [...h].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------------------------------------------
// a body in a backup: JSON, each Blob as { $blob: { type, base64 } }
// ---------------------------------------------------------------------------------------------------------------

async function base64Of(b: Blob): Promise<string> {
  const u = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(bin);
}
function bytesOf(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
const plain = (v: object) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
const kindOf = (v: unknown) => (v === undefined ? "nothing (undefined)" : typeof v === "number" ? `the number ${String(v)}` : typeof v === "object" && v ? (v.constructor?.name ?? "object") : typeof v);

/** A body as a backup carries it; throws a plain-English error naming what cannot be carried and where. */
async function toFile(v: unknown, at: string): Promise<unknown> {
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof Blob !== "undefined" && v instanceof Blob) return { $blob: { type: v.type, base64: await base64Of(v) } };
  if (Array.isArray(v)) { const out = []; for (let i = 0; i < v.length; i++) out.push(await toFile(v[i], `${at}[${i}]`)); return out; }
  if (v && typeof v === "object" && plain(v) && !("$blob" in v)) {
    const out: Record<string, unknown> = {};
    // defined, not assigned: a key named __proto__ (JSON.parse makes one) stays a key instead of changing out's prototype
    for (const [k, x] of Object.entries(v)) if (x !== undefined) Object.defineProperty(out, k, { value: await toFile(x, `${at}.${k}`), enumerable: true, writable: true, configurable: true });
    return out;
  }
  throw new Error(`a backup cannot carry ${at === "body" ? "its body" : `part of it (${at})`}, which is ${kindOf(v)}`);
}
/** A body as kept again, from a backup; throws on a $blob it cannot read. */
function fromFile(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(fromFile);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>, b = o.$blob as { type?: unknown; base64?: unknown } | undefined;
    if (b !== undefined) {
      if (Object.keys(o).length !== 1 || !b || typeof b.type !== "string" || typeof b.base64 !== "string") throw new Error("not a Blob");
      return new Blob([bytesOf(b.base64)], { type: b.type });
    }
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, fromFile(x)]));
  }
  return v;
}

let asked = false;
/** Ask the browser, once, not to clear this site's storage when it runs short of room. True when it has agreed. */
export async function keepHere(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    let before = asked;
    try { before = before || localStorage.getItem(ASKED_KEY()) === "1"; } catch { /* asked this session only */ }
    if (before) return false;
    asked = true;
    try { localStorage.setItem(ASKED_KEY(), "1"); } catch { /* asked this session only */ }
    return await navigator.storage.persist();
  } catch { return false; }
}

export interface Shelf<B, M> {
  /** this reader's heads, newest first; bodies never read */
  list(): Promise<ShelfHead<M>[]>;
  /** one record with its body; sets `opened` */
  get(id: string): Promise<ShelfItem<B, M> | null>;
  /** one head, `opened` untouched */
  peek(id: string): Promise<ShelfHead<M> | null>;
  /** keep one record, head and body in one transaction; replaces by id */
  put(i: { id: string; title: string; sub?: string; v: number; meta?: M; body: B }): Promise<ShelfHead<M>>;
  remove(id: string): Promise<void>;
  /** this shelf, this reader only; how many went */
  clear(): Promise<number>;
  /** everything this reader keeps on this shelf, as one JSON file; throws, saving nothing, when a body cannot be carried */
  exportAll(): Promise<Blob>;
  /** a file exportAll made: each body is checked against the hash it carries, and a mismatch is refused; one that is not
   *  a record, or a Blob that cannot be decoded, is unreadable. Throws ShelfFull with `sofar` when the shelf fills partway. */
  importAll(f: Blob): Promise<ImportCounts>;
}

const strip = <M>(h: Head): ShelfHead<M> => { const { key: _k, ...rest } = h; void _k; return rest as ShelfHead<M>; };
const range = (who: string, shelf: string) => IDBKeyRange.bound([who, shelf, ""], [who, shelf, HIGH]);

/** Heads of one reader's shelf, newest first. */
async function headsOf(who: string, shelf: string): Promise<Head[]> {
  return tx(["heads"], "readonly", (t) => req(t.objectStore("heads").index("by_who_shelf_at").getAll(range(who, shelf)) as IDBRequest<Head[]>)).then((r) => r.reverse());
}
/** Records on a shelf under anyone. */
async function countAll(shelf: string): Promise<number> {
  return tx(["heads"], "readonly", (t) => req(t.objectStore("heads").index("by_shelf").count(shelf)));
}
/** Bytes on a shelf under anyone (the device's room), leaving one key out. */
async function bytesAll(shelf: string, leave: string): Promise<number> {
  const all = await tx(["heads"], "readonly", (t) => req(t.objectStore("heads").index("by_shelf").getAll(shelf) as IDBRequest<Head[]>));
  return all.reduce((n, h) => (h.key === leave ? n : n + (h.size || 0)), 0);
}

export interface ShelfLimits { maxBytes?: number; maxItem?: number }
/** Each shelf's limits, by name: the first call that gives them sets them, and every later shelf(name) keeps to them. */
const limitsOf = new Map<string, ShelfLimits>();

export function shelf<B, M = Record<string, unknown>>(name: string, o: ShelfLimits = {}): Shelf<B, M> {
  if (o.maxBytes != null || o.maxItem != null) limitsOf.set(name, { ...limitsOf.get(name), ...o });
  const k = (who: string, id: string) => [who, name, id].join(SEP);

  async function write(head: Head, body: unknown): Promise<void> {
    const lim = limitsOf.get(name) ?? {};
    if (head.size > (lim.maxItem ?? ITEM_MAX)) throw new ShelfFull();
    if (lim.maxBytes != null && (await bytesAll(name, head.key)) + head.size > lim.maxBytes) throw new ShelfFull();
    await tx(["heads", "bodies"], "readwrite", (t) => {
      t.objectStore("heads").put(head);
      t.objectStore("bodies").put({ key: head.key, body });
    });
  }

  const s: Shelf<B, M> = {
    async list() { return (await headsOf(await whoNow(), name)).map((h) => strip<M>(h)); },

    async peek(id) {
      const who = await whoNow();
      const h = await tx(["heads"], "readonly", (t) => req(t.objectStore("heads").get(k(who, id)) as IDBRequest<Head | undefined>));
      return h ? strip<M>(h) : null;
    },

    async get(id) {
      const who = await whoNow(), kk = k(who, id);
      const got = await tx(["heads", "bodies"], "readwrite", async (t) => {
        const heads = t.objectStore("heads");
        const [h, b] = await Promise.all([
          req(heads.get(kk) as IDBRequest<Head | undefined>),
          req(t.objectStore("bodies").get(kk) as IDBRequest<{ key: string; body: B } | undefined>),
        ]);
        if (!h || !b) return null;
        const opened = { ...h, opened: new Date().toISOString() };
        heads.put(opened);
        return { ...strip<M>(opened), body: b.body } as ShelfItem<B, M>;
      });
      if (got) changed(name);
      return got;
    },

    async put(i) {
      const who = await whoNow();
      const at = new Date().toISOString();
      const head: Head = { key: k(who, i.id), id: i.id, shelf: name, who, title: i.title, at, opened: at, size: sizeOf(i.body), v: i.v };
      if (i.sub != null) head.sub = i.sub;
      if (i.meta != null) head.meta = i.meta;
      await write(head, i.body);
      void keepHere();
      changed(name);
      return strip<M>(head);
    },

    async remove(id) {
      const kk = k(await whoNow(), id);
      await tx(["heads", "bodies"], "readwrite", (t) => { t.objectStore("heads").delete(kk); t.objectStore("bodies").delete(kk); });
      changed(name);
    },

    async clear() {
      const who = await whoNow();
      const n = await tx(["heads", "bodies"], "readwrite", async (t) => {
        const keys = await req(t.objectStore("heads").index("by_who_shelf_at").getAllKeys(range(who, name)));
        for (const kk of keys) { t.objectStore("heads").delete(kk); t.objectStore("bodies").delete(kk); }
        return keys.length;
      });
      changed(name);
      return n;
    },

    async exportAll() {
      const who = await whoNow();
      const heads = await headsOf(who, name);
      const bodies = await tx(["bodies"], "readonly", (t) => Promise.all(heads.map((h) => req(t.objectStore("bodies").get(h.key) as IDBRequest<{ body: unknown } | undefined>))));
      const items = [];
      for (const [i, h] of heads.entries()) {
        if (bodies[i]?.body === undefined) continue;
        let body: unknown;
        try { body = await toFile(bodies[i]!.body, "body"); } catch (e) { throw new Error(`“${h.title}” cannot be saved to a file: ${e instanceof Error ? e.message : String(e)}. Nothing was saved.`); }
        items.push({ head: strip(h), body, sha256: await sha256(JSON.stringify(body)) });
      }
      const out = { v: 1, app: app().name, shelf: name, exported_at: new Date().toISOString(), items };
      return new Blob([JSON.stringify(out, null, 1)], { type: "application/json" });
    },

    async importAll(f) {
      let data: unknown;
      try { data = JSON.parse(await f.text()); } catch { throw new Error("That file is not a backup of what is kept here: it is not JSON."); }
      const d = data as { v?: unknown; app?: unknown; shelf?: unknown; items?: unknown };
      if (!d || typeof d !== "object" || d.v !== 1 || !Array.isArray(d.items)) throw new Error("That file is not a backup of what is kept here.");
      if (d.app !== undefined && d.app !== app().name) throw new Error(`That file was saved by another app (${String(d.app)}), not this one.`);
      if (d.shelf !== name) throw new Error(`That file holds another kind of record (${String(d.shelf)}), not these.`);
      const who = await whoNow();
      const n: ImportCounts = { added: 0, same: 0, replaced: 0, refused: 0, unreadable: 0 };
      const iso = (v: unknown): string | null => { if (typeof v !== "string") return null; const t = Date.parse(v); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
      try {
        for (const it of d.items as { head?: ShelfHead<M>; body?: unknown; sha256?: unknown }[]) {
          const h = it?.head;
          if (!h || typeof h.id !== "string" || !h.id || typeof h.title !== "string" || it.body === undefined || typeof it.sha256 !== "string") { n.unreadable++; continue; }
          const hash = await sha256(JSON.stringify(it.body));
          if (hash !== it.sha256) { n.refused++; continue; }
          let body: unknown;
          try { body = fromFile(it.body); } catch { n.unreadable++; continue; }
          const kk = k(who, h.id);
          const [old, oldBody] = await tx(["heads", "bodies"], "readonly", (t) => Promise.all([
            req(t.objectStore("heads").get(kk) as IDBRequest<Head | undefined>),
            req(t.objectStore("bodies").get(kk) as IDBRequest<{ body: unknown } | undefined>),
          ]));
          if (old && oldBody && (await sha256(JSON.stringify(await toFile(oldBody.body, "body").catch(() => null)))) === hash) { n.same++; continue; }
          const at = iso(h.at) ?? new Date().toISOString();
          if (old && Date.parse(at) <= Date.parse(old.at)) { n.same++; continue; }   // the copy here is as new or newer: it stays
          const opened = iso(h.opened) ?? at;
          const head: Head = { key: kk, id: h.id, shelf: name, who, title: h.title, at, opened, size: sizeOf(body), v: typeof h.v === "number" ? h.v : 1 };
          if (typeof h.sub === "string") head.sub = h.sub;
          if (h.meta != null) head.meta = h.meta;
          try { await write(head, body); } catch (e) {
            if (!(why(e) instanceof ShelfFull)) throw e;
            const done = n.added + n.replaced;
            throw new ShelfFull(`This device ran out of room: ${done ? `${done} restored, the rest not` : "nothing restored"}.`, { ...n });
          }
          if (old) n.replaced++; else n.added++;
        }
      } finally {
        // what came back stays, whatever stopped the rest: the list hears of it either way
        if (n.added || n.replaced) changed(name);
      }
      return n;
    },
  };
  return s;
}

/** What one shelf holds for this reader, how much, and how much room this browser says there is. */
export async function usage(name: string): Promise<Usage> {
  const who = await whoNow();
  const [mine, all] = await Promise.all([headsOf(who, name), countAll(name)]);
  let used: number | null = null, quota: number | null = null, persisted = false;
  try { const e = await navigator.storage?.estimate?.(); used = e?.usage ?? null; quota = e?.quota ?? null; } catch { /* not said */ }
  try { persisted = (await navigator.storage?.persisted?.()) ?? false; } catch { /* not said */ }
  return { mine: mine.reduce((n, h) => n + (h.size || 0), 0), count: mine.length, hidden: all - mine.length, used, quota, persisted };
}

/** Jobs this device started and has not finished with, for lib/job to follow again after a reload. */
export const pending = {
  async list(shelf: string): Promise<PendingJob[]> {
    const who = await whoNow();
    return tx(["jobs"], "readonly", (t) => req(t.objectStore("jobs").index("by_who_shelf").getAll([who, shelf]) as IDBRequest<PendingJob[]>));
  },
  async put(j: Omit<PendingJob, "who">): Promise<void> {
    const who = await whoNow();
    await tx(["jobs"], "readwrite", (t) => { t.objectStore("jobs").put({ ...j, who }); });
    changed(j.shelf);
  },
  async remove(id: string): Promise<void> {
    let shelfName = "";
    await tx(["jobs"], "readwrite", async (t) => {
      const j = await req(t.objectStore("jobs").get(id) as IDBRequest<PendingJob | undefined>);
      shelfName = j?.shelf ?? "";
      t.objectStore("jobs").delete(id);
    });
    if (shelfName) changed(shelfName);
  },
};

/** This reader's heads on one shelf, kept current: on a change here or in another tab, when the page comes back into
 *  view, and when who is signed in changes. `heads` is null until first read; `open` false where nothing can be kept. */
export function useShelf<M>(name: string): { heads: ShelfHead<M>[] | null; hidden: number; open: boolean; error: string | null } {
  const [st, setSt] = useState<{ heads: ShelfHead<M>[] | null; hidden: number; open: boolean; error: string | null }>({ heads: null, hidden: 0, open: true, error: null });
  useEffect(() => {
    let dead = false, seq = 0;
    const read = async () => {
      const n = ++seq;
      try {
        const who = await whoNow();
        const [heads, all] = await Promise.all([headsOf(who, name), countAll(name)]);
        if (!dead && n === seq) setSt({ heads: heads.map((h) => strip<M>(h)), hidden: all - heads.length, open: true, error: null });
      } catch (e) {
        if (!dead && n === seq) setSt((s) => ({ ...s, heads: s.heads ?? [], open: !(e instanceof ShelfClosed) || e instanceof ShelfBlocked, error: e instanceof Error ? e.message : String(e) }));
      }
    };
    void read();
    const off = onChange((s) => { if (s === name) void read(); });
    const seen = () => { if (document.visibilityState === "visible") void read(); };
    document.addEventListener("visibilitychange", seen);
    let last = whoNowSync();
    const offAcc = useAccount.subscribe(() => { const w = whoNowSync(); if (w !== last) { last = w; void read(); } });
    return () => { dead = true; off(); offAcc(); document.removeEventListener("visibilitychange", seen); };
  }, [name]);
  return st;
}
