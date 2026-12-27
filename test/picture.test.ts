// lib/picture: a picture's size read from its first bytes, on small pictures made here byte by byte (only the header a
// reader needs, and a body that is not there: the reader must not read it), and the words for where the reader is.
import { describe, expect, test } from "bun:test";
import { pictureSize, whereIn } from "../src/lib/picture";

const bytes = (...xs: (number | string | number[])[]) => new Uint8Array(xs.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : typeof x === "number" ? [x] : x)));
const be16 = (n: number) => [n >> 8, n & 0xff], le16 = (n: number) => [n & 0xff, n >> 8];
const be32 = (n: number) => [n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff], le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, n >>> 24];
const blob = (b: Uint8Array) => new Blob([b as BlobPart]);

const png = (w: number, h: number) => bytes(0x89, "PNG\r\n", 0x1a, 0x0a, be32(13), "IHDR", be32(w), be32(h), 8, 6, 0, 0, 0, be32(0), be32(0), "IDAT");
/** a JPEG: SOI, a JFIF APP0, an Exif APP1 with the orientation when given (big- or little-endian), a DHT to step over, then SOF0 */
const jpeg = (w: number, h: number, o?: number, le = false, sof = 0xc0) => {
  const r16 = le ? le16 : be16, r32 = le ? le32 : be32;
  const tiff = o ? [...(le ? bytes("II") : bytes("MM")), ...r16(42), ...r32(8), ...r16(2), ...r16(0x010f), ...r16(2), ...r32(4), ...bytes("Kit\0"), ...r16(0x0112), ...r16(3), ...r32(1), ...r16(o), 0, 0, ...r32(0)] : [];
  const app1 = o ? [0xff, 0xe1, ...be16(2 + 6 + tiff.length), ...bytes("Exif\0\0"), ...tiff] : [];
  return bytes(0xff, 0xd8, 0xff, 0xe0, be16(16), "JFIF\0", 1, 1, 0, be16(72), be16(72), 0, 0, app1, 0xff, 0xff, 0xff, 0xc4, be16(5), 0, 0, 0, 0xff, sof, be16(17), 8, be16(h), be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xda);
};
const riff = (kind: string, body: number[]) => bytes("RIFF", le32(4 + 8 + body.length), "WEBP", kind, le32(body.length), body);

describe("pictureSize", () => {
  test("PNG, from IHDR, a tall full-page capture too", async () => {
    expect(await pictureSize(blob(png(1920, 26000)))).toEqual({ width: 1920, height: 26000 });
    expect(await pictureSize(blob(png(1, 1)))).toEqual({ width: 1, height: 1 });
  });
  test("JPEG: the frame header after segments to step over, baseline and progressive", async () => {
    expect(await pictureSize(blob(jpeg(1280, 15000)))).toEqual({ width: 1280, height: 15000 });
    expect(await pictureSize(blob(jpeg(640, 480, undefined, false, 0xc2)))).toEqual({ width: 640, height: 480 });
  });
  test("JPEG: turned a quarter by its Exif orientation (as browsers show it), either byte order; upright or flipped not turned", async () => {
    expect(await pictureSize(blob(jpeg(4032, 3024, 6)))).toEqual({ width: 3024, height: 4032 });
    expect(await pictureSize(blob(jpeg(4032, 3024, 8, true)))).toEqual({ width: 3024, height: 4032 });
    expect(await pictureSize(blob(jpeg(4032, 3024, 1)))).toEqual({ width: 4032, height: 3024 });
    expect(await pictureSize(blob(jpeg(4032, 3024, 3, true)))).toEqual({ width: 4032, height: 3024 });
  });
  test("WebP: lossy (VP8), lossless (VP8L) and extended (VP8X)", async () => {
    expect(await pictureSize(blob(riff("VP8 ", [0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, ...le16(390), ...le16(9786), 0, 0])))).toEqual({ width: 390, height: 9786 });
    const w = 1920, h = 12000, bits = ((w - 1) | ((h - 1) << 14)) >>> 0;
    expect(await pictureSize(blob(riff("VP8L", [0x2f, ...le32(bits), 0, 0, 0, 0, 0])))).toEqual({ width: 1920, height: 12000 });
    expect(await pictureSize(blob(riff("VP8X", [0x10, 0, 0, 0, (1279) & 0xff, (1279 >> 8) & 0xff, 0, (14999) & 0xff, (14999 >> 8) & 0xff, 0, 0, 0])))).toEqual({ width: 1280, height: 15000 });
  });
  test("GIF and BMP (rows top down or bottom up)", async () => {
    expect(await pictureSize(blob(bytes("GIF89a", le16(320), le16(240), 0, 0, 0)))).toEqual({ width: 320, height: 240 });
    const bmp = (h: number) => bytes("BM", le32(0), le32(0), le32(54), le32(40), le32(800), le32(h >>> 0), le16(1), le16(24));
    expect(await pictureSize(blob(bmp(600)))).toEqual({ width: 800, height: 600 });
    expect(await pictureSize(blob(bmp(-600)))).toEqual({ width: 800, height: 600 });
  });
  test("BMP with OS/2's 12-byte core header: 16-bit sizes; an unknown short header says nothing", async () => {
    expect(await pictureSize(blob(bytes("BM", le32(0), le32(0), le32(26), le32(12), le16(100), le16(50), le16(1), le16(24))))).toEqual({ width: 100, height: 50 });
    expect(await pictureSize(blob(bytes("BM", le32(0), le32(0), le32(30), le32(16), le32(100), le32(50), le16(1), le16(24))))).toBeNull();
  });
  test("null for what is not a picture, is cut short, or says nothing", async () => {
    expect(await pictureSize(blob(bytes("%PDF-1.7\n%", 0xe2, 0xe3, 0xcf, 0xd3)))).toBeNull();
    expect(await pictureSize(blob(png(1920, 26000).subarray(0, 18)))).toBeNull();
    expect(await pictureSize(blob(jpeg(1280, 15000).subarray(0, 30)))).toBeNull();
    expect(await pictureSize(blob(png(0, 100)))).toBeNull();
    expect(await pictureSize(blob(bytes(0xff, 0xd8, 0xff, 0xda, 0, 2)))).toBeNull();
    expect(await pictureSize(new Blob([]))).toBeNull();
  });
});

describe("whereIn", () => {
  test("the top, the bottom, the common fractions in words, and a percent between them", () => {
    expect(whereIn(0)).toBe("Top");
    expect(whereIn(0.01)).toBe("Top");
    expect(whereIn(Number.NaN)).toBe("Top");
    expect(whereIn(0.26)).toBe("About a quarter of the way down");
    expect(whereIn(0.34)).toBe("About a third of the way down");
    expect(whereIn(0.5)).toBe("Halfway down");
    expect(whereIn(0.66)).toBe("About two thirds of the way down");
    expect(whereIn(0.74)).toBe("About three quarters of the way down");
    expect(whereIn(0.42)).toBe("40 percent of the way down");
    expect(whereIn(0.9)).toBe("90 percent of the way down");
    expect(whereIn(0.99)).toBe("Bottom");
    expect(whereIn(1)).toBe("Bottom");
  });
});
