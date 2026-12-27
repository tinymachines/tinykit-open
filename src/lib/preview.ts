// What a file holds, for showing it (components/FilePreview, the Your files page): text as text (JSON laid out, a
// file with no type or a wrong one read as text when its bytes are text), pictures, sound and video as themselves,
// and anything else as its first bytes in hex beside the same bytes as letters, with what kind of file the first
// bytes say it is ("a PDF document"). From an app's FilePreview, less its DuckDB tables. Nothing leaves the device.

export type Preview =
  | { kind: "text"; text: string; json: boolean; part: boolean }
  | { kind: "media"; tag: "img" | "audio" | "video" }
  | { kind: "hex"; text: string; narrow: string; what: string | null; shown: number };

/** at most this much text is read (a larger file shows its start) */
export const TEXT_MAX = 64 * 1024;
/** JSON up to this size is read whole and laid out */
export const JSON_MAX = 2 * 1024 * 1024;
/** the bytes shown in hex */
export const HEX_BYTES = 512;

const TEXTY = /^text\/|[/+](json|xml|javascript|ecmascript|x-sh|x-python|toml|yaml|csv|markdown|svg\+xml)$|\/(json|xml|javascript|yaml|toml|sql)$/;
const TEXT_NAME = /\.(txt|md|markdown|json|jsonl|ndjson|csv|tsv|log|xml|svg|html?|css|js|mjs|ts|tsx|jsx|py|sh|toml|ya?ml|ini|conf|cfg|sql|env|gitignore|rs|go|c|h|cpp|java|rb|php|tex|srt|vtt|ics|vcf|gpx|kml|geojson)$/i;

/** What the first bytes say a file is, in words, or null: the magic numbers of the common kinds. */
export function sniff(b: Uint8Array): string | null {
  const at = (s: string, o = 0) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0));
  const bytesAt = (xs: number[], o = 0) => xs.every((x, i) => b[o + i] === x);
  if (at("%PDF-")) return "a PDF document";
  if (bytesAt([0x89, 0x50, 0x4e, 0x47])) return "a PNG picture";
  if (bytesAt([0xff, 0xd8, 0xff])) return "a JPEG picture";
  if (at("GIF8")) return "a GIF picture";
  if (at("RIFF") && at("WEBP", 8)) return "a WebP picture";
  if (at("RIFF") && at("WAVE", 8)) return "a WAV sound";
  if (at("ftyp", 4)) return at("heic", 8) || at("heix", 8) || at("mif1", 8) ? "a HEIC picture" : "an MP4 or QuickTime video";
  if (at("ID3") || bytesAt([0xff, 0xfb])) return "an MP3 sound";
  if (at("OggS")) return "an Ogg sound or video";
  if (at("fLaC")) return "a FLAC sound";
  if (at("PK") && (b[2] === 3 || b[2] === 5 || b[2] === 7)) return "a ZIP archive (or a Word, Excel or PowerPoint file, which are ZIPs inside)";
  if (bytesAt([0x1f, 0x8b])) return "a gzip archive";
  if (bytesAt([0x28, 0xb5, 0x2f, 0xfd])) return "a Zstandard archive";
  if (at("7z") && bytesAt([0xbc, 0xaf, 0x27, 0x1c], 2)) return "a 7-Zip archive";
  if (at("PAR1")) return "a Parquet data file";
  if (at("SQLite format 3")) return "an SQLite database";
  if (bytesAt([0x7f, 0x45, 0x4c, 0x46])) return "a Linux program (ELF)";
  if (at("MZ")) return "a Windows program";
  if (bytesAt([0x00, 0x61, 0x73, 0x6d])) return "a WebAssembly module";
  if (at("wOF2") || at("wOFF")) return "a web font";
  return null;
}

/** True when bytes read as text: no NUL, and almost nothing that is not UTF-8. */
export function looksLikeText(b: Uint8Array): boolean {
  if (!b.length) return true;
  if (b.includes(0)) return false;
  const t = new TextDecoder("utf-8", { fatal: false }).decode(b);
  const bad = (t.match(/�/g) ?? []).length;
  // a cut in the middle of a character at the end is not a sign of binary
  return bad <= 2 + t.length / 200;
}

/** `width` bytes a line (16; 8 fits a phone): where they are, the bytes in hex, and the same bytes as letters (a dot
 *  when not one). */
export function hexDump(b: Uint8Array, width = 16): string {
  const lines: string[] = [];
  for (let i = 0; i < b.length; i += width) {
    const row = b.subarray(i, i + width);
    const h = [...row].map((x) => x.toString(16).padStart(2, "0")).join(" ").padEnd(width * 3 - 1);
    const a = [...row].map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : ".")).join("");
    lines.push(`${i.toString(16).padStart(width < 16 ? 4 : 6, "0")}  ${h}  ${a}`);   // four digits are room for 64 KB
  }
  return lines.join("\n");
}

/** How to show a file: by its type, then its name, then its first bytes. */
export async function previewOf(file: Blob, name = ""): Promise<Preview> {
  const t = file.type.toLowerCase();
  if (/^(image\/(png|jpeg|gif|webp|avif|bmp)|audio\/|video\/)/.test(t)) return { kind: "media", tag: t.startsWith("image/") ? "img" : t.startsWith("audio/") ? "audio" : "video" };
  const head = new Uint8Array(await file.slice(0, Math.max(HEX_BYTES, 4096)).arrayBuffer());
  const said = TEXTY.test(t) || TEXT_NAME.test(name);
  if ((said || !t || t === "application/octet-stream") && looksLikeText(head) && !sniff(head)) {
    const json = /json/.test(t) || /\.(json|geojson)$/i.test(name);
    if (json && file.size <= JSON_MAX) {
      const whole = await file.text();
      try { return { kind: "text", text: JSON.stringify(JSON.parse(whole), null, 2), json: true, part: false }; } catch { /* shown as it is */ }
      return { kind: "text", text: whole.slice(0, TEXT_MAX), json: false, part: whole.length > TEXT_MAX };
    }
    return { kind: "text", text: await file.slice(0, TEXT_MAX).text(), json: false, part: file.size > TEXT_MAX };
  }
  const shown = head.subarray(0, HEX_BYTES);
  return { kind: "hex", text: hexDump(shown), narrow: hexDump(shown, 8), what: sniff(head), shown: shown.length };
}
