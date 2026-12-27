// A person's files, kept on this device: tinykit/local/<app slug>/<file slug> in the browser's private file system
// (OPFS), with an index beside it (.index.json) of each file's name and type. Nothing is sent anywhere.
//
//   const { files } = useFiles();                                every file, newest first
//   await saveFile(file)                                         a picked File, or saveFile(blob, { name: "notes.txt" })
//   await saveFile(blob, { slug: "notes.txt" })                  replace one
//   const f = await readFile("notes.txt")                        a File, from the device
//   await renameFile("notes.txt", "Old notes.txt"); await deleteFile("old-notes.txt")
//   defineApp({ yourFiles: "/files" })                           files shared to the app from the Share menu land here too
import { create } from "zustand";
import { app } from "../app";

const ROOT = "tinykit";
const INDEX = ".index.json";

interface Entry { slug: string; name: string; type: string; size: number; modified: string }
interface Index { v: 1; files: Record<string, Entry> }
export interface KitFile { slug: string; name: string; type: string; size: number; modified: string }

interface FilesState {
  files: KitFile[];
  /** the list has been read from the device */
  ready: boolean;
  /** why the last read of the device failed, in words */
  error: string | null;
  /** false where this browser has no private file system: nothing can be kept */
  supported: boolean;
}
const can = () => typeof navigator !== "undefined" && !!navigator.storage?.getDirectory;
export const useFilesStore = create<FilesState>()(() => ({ files: [], ready: false, error: null, supported: can() }));

/** A slug for a name, keeping its extension: "Café Menu.PDF" -> "cafe-menu.pdf". The server's slugify() is the same. */
export function slugify(name: string): string {
  let s = name.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").toLowerCase();
  s = s.replace(/[^a-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/-*\.-*/g, ".").replace(/^[-.]+|[-.]+$/g, "");
  if (s.length > 120) {
    const dot = s.lastIndexOf(".");
    const ext = dot > 0 ? s.slice(dot + 1) : "";
    s = ext && ext.length <= 10 ? s.slice(0, 119 - ext.length) + "." + ext : s.slice(0, 120);
  }
  return s || "file";
}

function freeSlug(ix: Index, slug: string): string {
  const dot = slug.lastIndexOf(".");
  const [stem, ext] = dot > 0 ? [slug.slice(0, dot), slug.slice(dot)] : [slug, ""];
  let cand = slug;
  for (let n = 2; ix.files[cand]; n++) cand = `${stem.slice(0, 110)}-${n}${ext}`;
  return cand;
}

const TYPES: Record<string, string> = { txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", pdf: "application/pdf",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", heic: "image/heic", svg: "image/svg+xml",
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", zip: "application/zip" };
const typeOf = (name: string, given?: string) => given || TYPES[name.split(".").pop()?.toLowerCase() ?? ""] || "application/octet-stream";

async function folder(): Promise<FileSystemDirectoryHandle> {
  let d = await navigator.storage.getDirectory();
  for (const p of [ROOT, "local", slugify(app().name)]) d = await d.getDirectoryHandle(p, { create: true });
  return d;
}
async function writeBytes(dir: FileSystemDirectoryHandle, name: string, data: Blob | string) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data);
  await w.close();
}
const bytesOf = async (dir: FileSystemDirectoryHandle, name: string): Promise<File> => (await dir.getFileHandle(name)).getFile();
async function readIndex(dir: FileSystemDirectoryHandle): Promise<Index> {
  try {
    const j = JSON.parse(await (await bytesOf(dir, INDEX)).text()) as Index;
    return j?.v === 1 && j.files ? j : { v: 1, files: {} };
  } catch { return { v: 1, files: {} }; }   // none yet
}
function show(ix: Index) {
  const files = Object.values(ix.files).map(({ slug, name, type, size, modified }): KitFile => ({ slug, name, type, size, modified }));
  files.sort((a, b) => b.modified.localeCompare(a.modified) || a.name.localeCompare(b.name));
  useFilesStore.setState({ files, ready: true, error: null });
}
/** One change to the index, by one tab at a time: read it, change it, write it, show it, tell the other tabs. */
async function edit<T>(f: (ix: Index, dir: FileSystemDirectoryHandle) => Promise<T>): Promise<T> {
  const run = async () => {
    const dir = await folder(), ix = await readIndex(dir), out = await f(ix, dir);
    await writeBytes(dir, INDEX, JSON.stringify(ix));
    show(ix);
    channel?.postMessage("changed");
    return out;
  };
  return navigator.locks ? navigator.locks.request(`${ROOT}-files-index`, run) : run();
}
async function refresh() {
  try { show(await readIndex(await folder())); }
  catch (e) { useFilesStore.setState({ error: e instanceof Error ? e.message : String(e) }); }
}

/** Keep a file: a picked File as it is, or any Blob or text with a name. `slug` replaces that file. */
export async function saveFile(data: Blob | string, o: { name?: string; slug?: string; type?: string } = {}): Promise<KitFile> {
  startFiles();
  void navigator.storage.persist?.().catch(() => false);   // ask once that the browser not clear it under pressure
  const blob = typeof data === "string" ? new Blob([data], { type: o.type ?? "text/plain" }) : data;
  const name = (o.name ?? (blob instanceof File ? blob.name : "") ?? "").trim() || "file";
  return edit(async (ix, dir) => {
    const old = o.slug ? ix.files[o.slug] : undefined, slug = o.slug ?? freeSlug(ix, slugify(name));
    await writeBytes(dir, slug, blob);
    return (ix.files[slug] = { slug, name: o.name ?? old?.name ?? name, type: typeOf(name, o.type || blob.type || old?.type), size: blob.size, modified: new Date().toISOString() });
  });
}

/** A file's bytes, from this device, as a File with its own name and type. */
export async function readFile(slug: string): Promise<File> {
  const dir = await folder(), e = (await readIndex(dir)).files[slug];
  if (!e) throw new Error("No such file.");
  return new File([await bytesOf(dir, slug)], e.name, { type: e.type, lastModified: Date.parse(e.modified) || Date.now() });
}

/** A link to a file for an <img>, <video> or download; revoke it with URL.revokeObjectURL when done. */
export async function fileUrl(slug: string): Promise<string> { return URL.createObjectURL(await readFile(slug)); }

export async function deleteFile(slug: string): Promise<void> {
  await edit(async (ix, dir) => {
    if (!ix.files[slug]) return;
    try { await dir.removeEntry(slug); } catch { /* not there */ }
    delete ix.files[slug];
  });
}

/** Give a file a new name (and the slug that goes with it). Returns the new slug. */
export async function renameFile(slug: string, name: string): Promise<string> {
  name = name.trim();
  if (!name) throw new Error("A file needs a name.");
  return edit(async (ix, dir) => {
    const e = ix.files[slug];
    if (!e) throw new Error("No such file.");
    const want = slugify(name), to = want === slug ? slug : freeSlug(ix, want);
    if (to !== slug) {
      await writeBytes(dir, to, await bytesOf(dir, slug));
      await dir.removeEntry(slug);
      delete ix.files[slug];
    }
    ix.files[to] = { ...e, slug: to, name, modified: new Date().toISOString() };
    return to;
  });
}

/** Files shared to the app from another app (the phone's Share menu): the service worker leaves them in the share
 *  cache (sw/worker.ts receiveShare); in an app that names `yourFiles`, each is kept here and taken out of the cache.
 *  Returns how many were moved. Safe from two tabs at once: one takes them. */
export async function takeShared(): Promise<number> {
  if (!app().yourFiles || typeof caches === "undefined" || !navigator.storage?.getDirectory) return 0;
  startFiles();
  const run = async () => {
    const cache = await caches.open(`${app().prefix}-shared-files`);
    let n = 0;
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      if (!res) continue;
      const name = decodeURIComponent(res.headers.get("x-name") ?? "") || decodeURIComponent(new URL(req.url).pathname.split("/").pop() ?? "") || "shared file";
      await saveFile(await res.blob(), { name, type: res.headers.get("content-type") ?? undefined });
      await cache.delete(req);
      n++;
    }
    return n;
  };
  return navigator.locks ? navigator.locks.request(`${ROOT}-files-shared`, run) : run();
}

let channel: BroadcastChannel | null = null;
let started = false;
/** Read the list, and follow what another tab changes. useFiles and saveFile call it; calling it again does nothing. */
export function startFiles() {
  if (started || typeof window === "undefined" || !can()) return;
  started = true;
  channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(`${ROOT}-files`) : null;
  channel?.addEventListener("message", () => void refresh());
  void refresh();
}

/** The files, for a component. */
export function useFiles(): FilesState {
  startFiles();
  return useFilesStore();
}
