// A file, shown for reading (lib/preview): text as text (JSON laid out), pictures as themselves at any height
// (components/PictureView: the column's width, in a region that scrolls), sound and video as themselves, and anything
// else as its first bytes in hex beside the same bytes as letters, after a line saying what kind of file the first
// bytes say it is. Read-only and on this device. The Your files page shows a file with it; an app can too. From an
// app's FilePreview, less its DuckDB tables.
//
// For a screen reader: the line before the bytes says what the file is, in words, and the text or the bytes are a
// labelled region that takes the keyboard's focus, so it can be scrolled without a pointer.
//
//   <FilePreview file={await readFile(slug)} />
import { useEffect, useState } from "react";
import { previewOf, TEXT_MAX, type Preview } from "../lib/preview";
import { PictureView } from "./PictureView";

const bytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function FilePreview({ file, name, className }: { file: Blob; name?: string; className?: string }) {
  const called = name ?? (file instanceof File ? file.name : "the file");
  const [p, setP] = useState<Preview | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let dead = false, made: string | null = null;
    setP(null); setErr(null); setUrl(null);
    previewOf(file, called).then((v) => {
      if (dead) return;
      // a picture makes its own URL (PictureView); sound and video are given one here
      if (v.kind === "media" && v.tag !== "img") { made = URL.createObjectURL(file); setUrl(made); }
      setP(v);
    }, (e: unknown) => { if (!dead) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { dead = true; if (made) URL.revokeObjectURL(made); };
  }, [file, called]);
  const cls = className ? `kfile-view ${className}` : "kfile-view";
  if (err) return <p className="offline" role="status">Could not read {called}: {err}</p>;
  if (!p) return null;
  if (p.kind === "media" && p.tag === "img") return <div className={cls}><PictureView picture={file} alt={called} /></div>;
  if (p.kind === "media") {
    if (!url) return null;
    return (
      <div className={cls}>
        {p.tag === "video" ? <video src={url} controls playsInline aria-label={called} /> : <audio src={url} controls aria-label={called} />}
      </div>
    );
  }
  if (p.kind === "text") {
    const note = p.json ? "JSON, laid out" : p.part ? `The first ${bytes(TEXT_MAX)} of ${bytes(file.size)}` : "";
    return (
      <div className={cls} data-kind={p.json ? "json" : "text"}>
        {note && <p className="note">{note}.</p>}
        <pre tabIndex={0} role="region" aria-label={`${called}, as text`}>{p.text}</pre>
      </div>
    );
  }
  return (
    <div className={cls} data-kind="hex">
      <p className="note">{p.what ? `This looks like ${p.what}.` : "This is not text."} Its first {p.shown} bytes, in hex and as letters; download it to open it.</p>
      {/* sixteen bytes a row, or eight on a phone: one of the two is shown, and only the shown one is read */}
      <pre className="hex wide" tabIndex={0} role="region" aria-label={`The first ${p.shown} bytes of ${called}, in hex`}>{p.text}</pre>
      <pre className="hex narrow" tabIndex={0} role="region" aria-label={`The first ${p.shown} bytes of ${called}, in hex`}>{p.narrow}</pre>
    </div>
  );
}
