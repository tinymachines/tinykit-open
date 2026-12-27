// Hand the reader a file made here (a backup, an export, a file read from this device): an object URL clicked through
// <a download>, revoked after 30 s. Nothing leaves the device. Saving to Your files is another thing: that syncs to
// the account (lib/files.ts).
//
//   download(text, "notes.txt")                       text, as text/plain;charset=utf-8
//   download(blob, "backup.json", "application/json")

/** Hand the reader a file made here: an object URL clicked through <a download>, revoked after 30 s. Nothing leaves the device. */
export function download(data: Blob | string, name: string, type?: string): void {
  // text is typed as asked, or plain text; a Blob keeps its own type unless another is asked for
  const blob = typeof data === "string" ? new Blob([data], { type: type ?? "text/plain;charset=utf-8" })
    : type && type !== data.type ? new Blob([data], { type }) : data;
  const u = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: u, download: name, rel: "noopener" });
  a.style.display = "none";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30_000);
}
