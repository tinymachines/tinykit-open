// Your files: what the person keeps in this app (lib/files.ts), on this device and, signed in, in their account so
// every device they sign in on has them. Add by picking, dropping or pasting (<tc-pick>); open one to see it; rename,
// download, or hold to delete. An app mounts it at a path of its own (tinykit: /files) and names that path in
// defineApp({ yourFiles }), so files shared to the app from the phone's Share menu land here too.
import "../widgets/jsx";
import "../widgets/tc-pick.js";
import "../widgets/tc-hold.js";
import { useEffect, useState } from "react";
import { app } from "../app";
import { deleteFile, readFile, renameFile, saveFile, takeShared, useFiles, type KitFile } from "../lib/files";
import { useCopy } from "../lib/copy";
import { ago } from "../lib/ago";
import { download } from "../lib/download";
import { WorkButton } from "../components/WorkButton";
import { FilePreview } from "../components/FilePreview";
import type { PickItem } from "../widgets/jsx";

const bytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);

/** A picked file, as it goes: the slug once it is saved, or why it could not be. */
interface Picked { key: string; name: string; size: number; slug?: string; failed?: string }

/** An open file, as lib/preview shows it: text as text (JSON laid out), media as itself, anything else as hex. */
function View({ f }: { f: KitFile }) {
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let dead = false;
    void readFile(f.slug).then((x) => { if (!dead) setFile(x); }).catch((e: unknown) => { if (!dead) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { dead = true; };
  }, [f.slug, f.modified]);
  if (err) return <p className="offline" role="status">{err}</p>;
  return file ? <FilePreview file={file} name={f.name} /> : null;
}

function Row({ f, open, onOpen }: { f: KitFile; open: boolean; onOpen: () => void }) {
  const t = useCopy();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(f.name);
  const [msg, setMsg] = useState<string | null>(null);
  const save = async () => download(await readFile(f.slug), f.name);
  const rename = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await renameFile(f.slug, name); setNaming(false); setMsg(null); } catch (err) { setMsg(err instanceof Error ? err.message : String(err)); }
  };
  return (
    <li className="sheet">
      <button type="button" className="open" aria-expanded={open} onClick={onOpen}>{f.name}</button>
      <span className="state" data-state="device">{t("kit.files.state.device")}</span>
      <span className="meta">{bytes(f.size)} · {t("kit.files.changed")} <time dateTime={f.modified} title={f.modified}>{ago(f.modified)}</time></span>
      {open && (
        <>
          <div style={{ gridColumn: "1 / -1" }}><View f={f} /></div>
          {naming ? (
            <form className="controls" onSubmit={(e) => void rename(e)}>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} aria-label={t("kit.files.newName")} autoFocus />
              <button type="submit" className="btn">{t("kit.files.rename")}</button>
              <button type="button" className="btn quiet" onClick={() => { setNaming(false); setName(f.name); }}>{t("kit.files.cancel")}</button>
            </form>
          ) : (
            <p className="controls">
              <WorkButton label={t("kit.files.download")} working={t("kit.files.downloading")} done="" onPress={save} />
              <button type="button" className="btn solid" onClick={() => setNaming(true)}>{t("kit.files.rename")}</button>
              <tc-hold duration="1200" onconfirm={() => void deleteFile(f.slug)}>{t("kit.files.holdDelete")}</tc-hold>
            </p>
          )}
          {msg && <p className="offline" role="status" style={{ gridColumn: "1 / -1" }}>{msg}</p>}
        </>
      )}
    </li>
  );
}

export default function FilesPage() {
  const t = useCopy();
  const { files, ready, error, supported } = useFiles();
  const [picked, setPicked] = useState<Picked[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [shared, setShared] = useState(0);
  // anything shared to the app that has not been taken in yet (the app was closed before the share page ran)
  useEffect(() => { void takeShared().then((n) => { if (n) setShared(n); }).catch(() => {}); }, []);

  const pick = async (list: File[]) => {
    const rows = list.map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, size: f.size }));
    setPicked((p) => [...rows, ...p].slice(0, 12));
    for (const [i, f] of list.entries()) {
      try {
        const k = await saveFile(f);
        setPicked((p) => p.map((r) => (r.key === rows[i].key ? { ...r, slug: k.slug } : r)));
      } catch (e) {
        setPicked((p) => p.map((r) => (r.key === rows[i].key ? { ...r, failed: e instanceof Error ? e.message : String(e) } : r)));
      }
    }
  };
  // The picker shows a file only while it is on its way (being kept, sending, waiting) or when it failed. Once it is
  // kept, or in the account, its row in the list below says so: showing it in both places read as a double listing.
  const items: PickItem[] = picked.flatMap((r): PickItem[] => {
    if (r.failed) return [{ name: r.name, size: r.size, state: "failed", note: r.failed }];
    const f = r.slug ? files.find((x) => x.slug === r.slug) : undefined;
    if (!f) return [{ name: r.name, size: r.size, state: "waiting", note: r.slug ? t("kit.files.pick.kept") : t("kit.files.pick.keeping") }];
    return [];
  });

  return (
    <article>
      <p className="kicker">{app().name} · <b>{t("kit.files.kicker")}</b></p>
      <h1>{t("kit.files.title")}</h1>
      {!supported ? (
        <p className="lede">{t("kit.files.lede.unsupported")}</p>
      ) : (
        <p className="lede">{t("kit.files.lede.only", { app: app().name })}</p>
      )}

      {supported && (
        <>
          <tc-pick label={t("kit.files.add")} multiple camera items={items} onpick={(e) => void pick(e.detail.files)} />

          {shared > 0 && <p className="offline" role="status">{t("kit.files.sharedHere", { n: shared, app: app().name })}</p>}
          {error && <p className="offline" role="status">{error}</p>}

          {ready && files.length === 0 ? (
            <section className="sheet" style={{ marginTop: 12 }}><h3>{t("kit.files.empty.title")}</h3><p>{t("kit.files.empty.body")}</p></section>
          ) : (
            <ul className="kfiles">
              {files.map((f) => <Row key={f.slug} f={f} open={open === f.slug} onOpen={() => setOpen(open === f.slug ? null : f.slug)} />)}
            </ul>
          )}
        </>
      )}
    </article>
  );
}
