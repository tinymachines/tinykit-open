// Pictures on the device (components/PictureView, components/FilePreview): a picture's size read from its first bytes
// without decoding it, an object URL that is let go when it is no longer shown, and the words for where the reader is
// in a tall picture. Nothing leaves the device.
//
//   const size = await pictureSize(blob)      // { width: 1920, height: 9786 }, or null when the bytes do not say
//   const url = useObjectUrl(blob)            // revoked when the blob changes and when the component goes
//   whereIn(0.34)                             // "About a third of the way down"
//
// Strips (cutting a very tall picture into pieces under the canvas limits) are left out on purpose. A picture shown
// as an <img> is not a canvas: Chrome draws a 1920 by 26,000 PNG in one piece (the check finds the mark at its foot
// in a screenshot of the region), and on a phone the risk is the decode itself, which cutting on the device cannot
// avoid, since the strips are cut from the decoded picture. Where a phone will not decode a picture whole, it has to
// be cut before it reaches the device. Safari is a hand test (the kit's check runs Chrome only).
import { useEffect, useState } from "react";

export interface PictureSize { width: number; height: number }

const u16be = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const u16le = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u24le = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
const u32be = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
const u32le = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + ((b[o + 3] << 24) >>> 0);
const at = (b: Uint8Array, s: string, o = 0) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0));
const read = async (b: Blob, from: number, n: number) => new Uint8Array(await b.slice(from, from + n).arrayBuffer());
const sized = (width: number, height: number): PictureSize | null => (width > 0 && height > 0 ? { width, height } : null);

/** A JPEG's orientation from its Exif segment (the bytes after "Exif\0\0"): 1 to 8, or 1 when it does not say. */
function orientation(x: Uint8Array): number {
  const le = at(x, "II");
  if (!le && !at(x, "MM")) return 1;
  const r16 = (o: number) => (le ? u16le(x, o) : u16be(x, o));
  const r32 = (o: number) => (le ? u32le(x, o) : u32be(x, o));
  if (r16(2) !== 42) return 1;
  const ifd = r32(4);
  if (ifd + 2 > x.length) return 1;
  const n = r16(ifd);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > x.length) break;
    if (r16(e) === 0x0112) { const v = r16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
  }
  return 1;
}

/** A JPEG's size, as it is shown: walks the segments to the frame header (SOF), turned when its Exif says the picture
 *  is turned a quarter (orientations 5 to 8; browsers turn it by default). Reads a segment header at a time, so a
 *  large Exif block is stepped over, not read. */
async function jpegSize(b: Blob): Promise<PictureSize | null> {
  let pos = 2, turn = 1;
  for (let steps = 0; steps < 4096 && pos + 4 <= b.size; steps++) {
    const h = await read(b, pos, 4);
    if (h[0] !== 0xff) return null;
    const m = h[1];
    if (m === 0xff) { pos += 1; continue; }                                    // fill byte
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { pos += 2; continue; }        // no length
    if (m === 0xd9 || m === 0xda) return null;                                  // the end, or the picture's data, before a frame header
    const len = u16be(h, 2);
    if (len < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const f = await read(b, pos + 4, 5);
      if (f.length < 5) return null;
      const height = u16be(f, 1), width = u16be(f, 3);
      return turn >= 5 ? sized(height, width) : sized(width, height);
    }
    if (m === 0xe1 && len >= 16) {
      const x = await read(b, pos + 4, Math.min(len - 2, 64 * 1024));
      if (at(x, "Exif\0\0")) turn = orientation(x.subarray(6));
    }
    pos += 2 + len;
  }
  return null;
}

/** Width and height from the first bytes, without decoding the picture: PNG, JPEG (turned as its Exif says), WebP
 *  (lossy, lossless and extended), GIF and BMP (OS/2's core header too). null when the bytes are none of these or are
 *  cut short. */
export async function pictureSize(b: Blob): Promise<PictureSize | null> {
  const h = await read(b, 0, 32);
  if (h.length < 10) return null;
  if (h[0] === 0x89 && at(h, "PNG\r\n\x1a\n", 1)) return h.length >= 24 && at(h, "IHDR", 12) ? sized(u32be(h, 16), u32be(h, 20)) : null;
  if (h[0] === 0xff && h[1] === 0xd8) return jpegSize(b);
  if (at(h, "GIF8")) return sized(u16le(h, 6), u16le(h, 8));
  if (at(h, "RIFF") && at(h, "WEBP", 8) && h.length >= 30) {
    if (at(h, "VP8 ", 12)) return h[23] === 0x9d && h[24] === 0x01 && h[25] === 0x2a ? sized(u16le(h, 26) & 0x3fff, u16le(h, 28) & 0x3fff) : null;
    if (at(h, "VP8L", 12)) {
      if (h[20] !== 0x2f) return null;
      const bits = u32le(h, 21);
      return sized((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (at(h, "VP8X", 12)) return sized(u24le(h, 24) + 1, u24le(h, 27) + 1);
    return null;
  }
  if (at(h, "BM") && h.length >= 26) {
    const head = u32le(h, 14);
    if (head === 12) return sized(u16le(h, 18), u16le(h, 20));                 // OS/2's core header: 16-bit sizes
    if (head < 40) return null;
    const height = u32le(h, 22) | 0;                                           // negative when its rows run top down
    return sized(u32le(h, 18) | 0, Math.abs(height));
  }
  return null;
}

/** An object URL for a Blob while it is shown: made when the Blob arrives, revoked when it changes and when the
 *  component goes. Never a revoked URL: while a new Blob's URL is being made, it is null. */
export function useObjectUrl(b: Blob | null): string | null {
  const [made, setMade] = useState<{ b: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!b) { setMade(null); return; }
    const url = URL.createObjectURL(b);
    setMade({ b, url });
    return () => { URL.revokeObjectURL(url); };
  }, [b]);
  return made && made.b === b ? made.url : null;
}

/** Where the reader is in a tall picture, in words: `at` is how far it has been scrolled, 0 at the top and 1 at the
 *  bottom. "Top", "About a third of the way down", "Halfway down", "40 percent of the way down", "Bottom". */
export function whereIn(at: number): string {
  if (!(at > 0.02)) return "Top";
  if (at >= 0.98) return "Bottom";
  const near: [number, string][] = [[1 / 4, "About a quarter of the way down"], [1 / 3, "About a third of the way down"], [1 / 2, "Halfway down"],
    [2 / 3, "About two thirds of the way down"], [3 / 4, "About three quarters of the way down"]];
  for (const [f, words] of near) if (Math.abs(at - f) <= 0.03) return words;
  return `${Math.round(at * 20) * 5} percent of the way down`;
}
