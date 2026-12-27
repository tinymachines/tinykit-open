// Reading QR codes, written here from the standard (ISO/IEC 18004) as lib/qr.ts's encoder was, and apart from it on
// purpose: its own tables, all four levels (L, M, Q, H), versions 1 to 40, every mode (numeric, alphanumeric, byte,
// Kanji, ECI, the Chinese mode), Reed-Solomon correction of what the camera got wrong, a code seen at a slant, a
// mirrored one and a light-on-dark one. Chrome on Android has its own reader (BarcodeDetector) and widgets/tc-scan.js
// uses it there; this is the reader everywhere else, iPhone first. The example's check feeds it codes made by an
// independent encoder (qrencode), turned, skewed, blurred and damaged, so a wrong table cannot hide.
//
// The steps, as the standard and the long-standing readers do them: a local threshold makes the picture black and
// white; rows are scanned for the finder pattern's 1:1:3:1:1 and each find is checked up and down; the three that
// make the best right angle give three corners. The size comes from counting the timing patterns between them (the
// finders' spacing alone is off by a fifth on a slanted code). The fourth corner, for the perspective, is tried
// several ways, best first: the alignment pattern near it (looked for where a parallelogram puts it and where the
// finders' differing sizes say the slant puts it), the code's own corner where two finders' outer edges meet, and
// the slant's estimate. Every module is sampled through that perspective; the format and version are read where the
// standard puts them, the mask is taken off, the codewords come out in their zigzag, each block is corrected, and
// the bits are read as text. A wrong guess fails the format or the correction, so the next is tried.

export type Level = "L" | "M" | "Q" | "H";
export interface Point { x: number; y: number }
export interface QrRead {
  text: string;
  version: number;
  level: Level;
  mask: number;
  /** the code's four outer corners in the picture, clockwise from its top left */
  corners: [Point, Point, Point, Point];
  /** codewords Reed-Solomon put right */
  corrected: number;
  mirrored: boolean;
}
/** A picture: RGBA pixels (an ImageData), or one byte of brightness per pixel. */
export interface Picture { data: Uint8ClampedArray | Uint8Array; width: number; height: number }

// ---------------------------------------------------------------- the standard's tables (index 0 unused)
// error-correction codewords in each block, and how many blocks, by level and version (ISO/IEC 18004 table 9)
const ECC: Record<Level, number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const BLOCKS: Record<Level, number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};
// the two format bits that name the level (L is 01, M 00, Q 11, H 10)
const LEVEL_OF_BITS: Level[] = ["M", "L", "H", "Q"];

// every valid format word (5 data bits, BCH(15,5) with generator 0x537, masked with 0x5412) and version word
// (6 bits, BCH(18,6) with generator 0x1f25); a read is the nearest, if within three bits
const FORMATS: number[] = Array.from({ length: 32 }, (_, d) => {
  let r = d;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  return ((d << 10) | r) ^ 0x5412;
});
const VERSIONS: number[] = Array.from({ length: 41 }, (_, v) => {
  if (v < 7) return -1;
  let r = v;
  for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
  return (v << 12) | r;
});
const bitsOn = (x: number) => { let n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
function nearest(read: number[], words: number[]): number {
  let best = -1, bestD = 4;
  for (const r of read) words.forEach((w, i) => { if (w < 0) return; const d = bitsOn(r ^ w); if (d < bestD) { bestD = d; best = i; } });
  return best;
}

// ---------------------------------------------------------------- 1. black and white, by a threshold kept local
// The picture in 8x8 blocks; each block's black point is its mean (or, where it is flat, a guess from its
// neighbours), and a pixel is dark when it is at or below the average of the 5x5 blocks around its own.
function luminance(p: Picture): Uint8Array {
  const n = p.width * p.height;
  if (p.data.length === n) return p.data instanceof Uint8Array ? p.data : new Uint8Array(p.data);
  const out = new Uint8Array(n), d = p.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  return out;
}

const B = 8;
function binarize(lum: Uint8Array, w: number, h: number, invert: boolean): Uint8Array {
  const bw = Math.ceil(w / B), bh = Math.ceil(h / B);
  const black = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const x0 = Math.min(bx * B, Math.max(0, w - B)), y0 = Math.min(by * B, Math.max(0, h - B));
    let sum = 0, min = 255, max = 0, n = 0;
    for (let y = y0; y < Math.min(y0 + B, h); y++) for (let x = x0; x < Math.min(x0 + B, w); x++) {
      const v = lum[y * w + x]; sum += v; n++; if (v < min) min = v; if (v > max) max = v;
    }
    let avg = sum / n;
    if (max - min <= 24) {
      avg = min / 2;   // a flat block: lighter than its darkest, so it reads light, unless its neighbours say otherwise
      if (bx > 0 && by > 0) {
        const nb = (black[(by - 1) * bw + bx] + 2 * black[by * bw + bx - 1] + black[(by - 1) * bw + bx - 1]) / 4;
        if (min < nb) avg = nb;
      }
    }
    black[by * bw + bx] = avg;
  }
  const out = new Uint8Array(w * h);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let sum = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = Math.min(bh - 1, Math.max(0, by + dy)), xx = Math.min(bw - 1, Math.max(0, bx + dx));
      sum += black[yy * bw + xx];
    }
    const t = sum / 25;
    for (let y = by * B; y < Math.min(by * B + B, h); y++) for (let x = bx * B; x < Math.min(bx * B + B, w); x++) {
      const dark = lum[y * w + x] <= t;
      out[y * w + x] = dark !== invert ? 1 : 0;
    }
  }
  return out;
}

// ---------------------------------------------------------------- 2. the finder patterns
interface Finder { x: number; y: number; ms: number; count: number }
type Bits = { d: Uint8Array; w: number; h: number };
const dark = (b: Bits, x: number, y: number) => b.d[y * b.w + x] === 1;

function crossRatio(s: number[], tight = 2): boolean {
  const total = s[0] + s[1] + s[2] + s[3] + s[4];
  if (total < 7) return false;
  const m = total / 7, v = m / tight;
  return Math.abs(m - s[0]) < v && Math.abs(m - s[1]) < v && Math.abs(3 * m - s[2]) < 3 * v && Math.abs(m - s[3]) < v && Math.abs(m - s[4]) < v;
}
const centreFromEnd = (s: number[], end: number) => end - s[4] - s[3] - s[2] / 2;

/** Along a line through (x, y) in direction (dx, dy): the five runs either side of the dark centre, or null. */
function crossCheck(b: Bits, x: number, y: number, dx: number, dy: number, maxCount: number, total0: number): number | null {
  const s = [0, 0, 0, 0, 0];
  const inside = (i: number) => { const px = x + dx * i, py = y + dy * i; return px >= 0 && py >= 0 && px < b.w && py < b.h; };
  const at = (i: number) => dark(b, x + dx * i, y + dy * i);
  let i = 0;
  while (inside(i) && at(i)) { s[2]++; i--; }
  if (!inside(i)) return null;
  while (inside(i) && !at(i) && s[1] <= maxCount) { s[1]++; i--; }
  if (!inside(i) || s[1] > maxCount) return null;
  while (inside(i) && at(i) && s[0] <= maxCount) { s[0]++; i--; }
  if (s[0] > maxCount) return null;
  i = 1;
  while (inside(i) && at(i)) { s[2]++; i++; }
  if (!inside(i)) return null;
  while (inside(i) && !at(i) && s[3] < maxCount) { s[3]++; i++; }
  if (!inside(i) || s[3] >= maxCount) return null;
  while (inside(i) && at(i) && s[4] < maxCount) { s[4]++; i++; }
  if (s[4] >= maxCount) return null;
  const total = s[0] + s[1] + s[2] + s[3] + s[4];
  if (5 * Math.abs(total - total0) >= 2 * total0) return null;
  return crossRatio(s) ? centreFromEnd(s, i) : null;   // an offset along the line from (x, y)
}

function findFinders(b: Bits): Finder[] {
  const found: Finder[] = [];
  const consider = (s: number[], row: number, end: number) => {
    const total = s[0] + s[1] + s[2] + s[3] + s[4];
    let cx = centreFromEnd(s, end);
    const dy = crossCheck(b, Math.floor(cx), row, 0, 1, s[2], total);
    if (dy === null) return false;
    const cy = row + dy;
    const dx = crossCheck(b, Math.floor(cx), Math.floor(cy), 1, 0, s[2], total);
    if (dx === null) return false;
    cx = Math.floor(cx) + dx;
    const ms = total / 7;
    for (const f of found) {
      if (Math.abs(cy - f.y) <= ms && Math.abs(cx - f.x) <= ms && (Math.abs(ms - f.ms) <= 1 || Math.abs(ms - f.ms) <= f.ms)) {
        const n = f.count + 1;
        f.x = (f.count * f.x + cx) / n; f.y = (f.count * f.y + cy) / n; f.ms = (f.count * f.ms + ms) / n; f.count = n;
        return true;
      }
    }
    found.push({ x: cx, y: cy, ms, count: 1 });
    return true;
  };
  for (let y = 0; y < b.h; y++) {
    const s = [0, 0, 0, 0, 0];
    let state = 0;
    for (let x = 0; x < b.w; x++) {
      if (dark(b, x, y)) {
        if (state & 1) state++;
        s[state]++;
      } else if (!(state & 1)) {
        if (state === 4) {
          if (crossRatio(s) && consider(s, y, x)) { s.fill(0); state = 0; continue; }
          s[0] = s[2]; s[1] = s[3]; s[2] = s[4]; s[3] = 1; s[4] = 0; state = 3;
        } else s[++state]++;
      } else s[state]++;
    }
    if (state === 4 && crossRatio(s)) consider(s, y, b.w);
  }
  return found;
}

/** The likeliest corner triples, best first: two equal sides at a right angle, modules of one size. */
function triples(fs: Finder[]): [Finder, Finder, Finder][] {
  const strong = fs.filter((f) => f.count >= 2);
  const pool = (strong.length >= 3 ? strong : fs).sort((a, b) => b.count - a.count).slice(0, 12);
  const out: { t: [Finder, Finder, Finder]; score: number }[] = [];
  const d2 = (a: Finder, b: Finder) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) for (let k = j + 1; k < pool.length; k++) {
    const t = [pool[i], pool[j], pool[k]] as [Finder, Finder, Finder];
    const ms = t.map((f) => f.ms), lo = Math.min(...ms), hi = Math.max(...ms);
    if (hi > lo * 2) continue;
    const s = [d2(t[1], t[2]), d2(t[0], t[2]), d2(t[0], t[1])];   // the side opposite each
    const c = Math.max(...s), corner = s.indexOf(c);
    const [a, b2] = s.filter((_, n) => n !== corner);
    if (Math.sqrt(Math.min(a, b2)) < 7 * lo) continue;            // finders are at least 14 modules apart
    const score = Math.abs(c - a - b2) / c + Math.abs(a - b2) / c + (hi - lo) / lo / 2;
    if (score > 1.2) continue;
    // order: top left (at the right angle), then top right and bottom left, clockwise in the picture
    const tl = t[corner], [p, q] = t.filter((_, n) => n !== corner);
    const z = (q.x - tl.x) * (p.y - tl.y) - (q.y - tl.y) * (p.x - tl.x);
    out.push({ t: z > 0 ? [tl, q, p] : [tl, p, q], score });
  }
  return out.sort((a, b) => a.score - b.score).map((o) => o.t);
}

// ---------------------------------------------------------------- 3. the alignment pattern, and the perspective
/** Where the alignment pattern may be, nearest the estimate first: the nearest is not always it (a slant moves it,
 *  and the data can look like one), so the caller tries a few and the format and error correction decide. */
function findAlignment(b: Bits, ex: number, ey: number, ms: number, ux: Point, uy: Point): Point[] {
  const seen: (Point & { d: number })[] = [];
  for (const allow of [4, 8, 16]) {
    const r = allow * ms;
    const x0 = Math.max(0, Math.floor(ex - r)), x1 = Math.min(b.w - 1, Math.ceil(ex + r));
    const y0 = Math.max(0, Math.floor(ey - r)), y1 = Math.min(b.h - 1, Math.ceil(ey + r));
    if (x1 - x0 < 3 * ms || y1 - y0 < 3 * ms) continue;
    const near = (a: number) => Math.abs(a - ms) < ms * 0.7;
    for (let k = 0; k <= y1 - y0; k++) {
      const y = Math.round(ey) + (k & 1 ? (k + 1) / 2 : -k / 2);   // the middle row first, then outward
      if (y < y0 || y > y1) continue;
      // runs of light, dark, light, each about a module: the dark one is the pattern's centre
      let x = x0;
      while (x <= x1 && dark(b, x, y)) x++;
      const runs: number[] = [];
      let start = x, cur = false;
      for (; x <= x1 + 1; x++) {
        const v: boolean = x <= x1 ? dark(b, x, y) : !cur;
        if (v !== cur) {
          runs.push(x - start); start = x; cur = v;
          if (runs.length >= 3 && v) {   // a light run just ended: the last three are light, dark, light
            const [l1, d, l2] = runs.slice(-3);
            if (near(l1) && near(d) && near(l2)) {
              const cx = x - l2 - d / 2;
              const cy = verticalCentre(b, Math.floor(cx), y, ms);
              // the ring two modules out, at the module size measured here (a slant makes it differ from the
              // finders'), along the code's axes
              const here = (l1 + d + l2) / 3, lx = Math.hypot(ux.x, ux.y), ly = Math.hypot(uy.x, uy.y);
              if (cy !== null && ring(b, cx, cy, { x: (ux.x / lx) * here, y: (ux.y / lx) * here }, { x: (uy.x / ly) * here, y: (uy.y / ly) * here })) {
                const dist = (cx - ex) ** 2 + (cy - ey) ** 2;
                if (!seen.some((p) => Math.abs(p.x - cx) < here && Math.abs(p.y - cy) < here)) seen.push({ x: cx, y: cy, d: dist });
              }
            }
          }
        }
      }
    }
    if (seen.some((p) => p.d < (ms * allow) ** 2)) break;   // found inside this window: no need to look wider
  }
  return seen.sort((a, b) => a.d - b.d).slice(0, 4);
}
function verticalCentre(b: Bits, x: number, y: number, ms: number): number | null {
  let up = y, down = y;
  while (up > 0 && dark(b, x, up - 1)) up--;
  while (down < b.h - 1 && dark(b, x, down + 1)) down++;
  const d = down - up + 1;
  if (Math.abs(d - ms) >= ms * 0.7) return null;
  let lu = 0, ld = 0;
  for (let i = up - 1; i >= 0 && !dark(b, x, i); i--) lu++;
  for (let i = down + 1; i < b.h && !dark(b, x, i); i++) ld++;
  if (Math.abs(lu - ms) >= ms * 0.7 || Math.abs(ld - ms) >= ms * 0.7) return null;
  return (up + down) / 2;
}
/** The dark ring two modules out, along the code's own axes (one module each), to tell the pattern from a lone
 *  dark module in the data; and the light ring one module out. */
function ring(b: Bits, cx: number, cy: number, ux: Point, uy: Point): boolean {
  let n = 0;
  for (const [dx, dy, want] of [[2, 0, 1], [-2, 0, 1], [0, 2, 1], [0, -2, 1], [2, 2, 1], [-2, -2, 1], [2, -2, 1], [-2, 2, 1], [1, 1, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0]]) {
    const x = Math.round(cx + dx * ux.x + dy * uy.x), y = Math.round(cy + dx * ux.y + dy * uy.y);
    if (x >= 0 && y >= 0 && x < b.w && y < b.h && dark(b, x, y) === (want === 1)) n++;
  }
  return n >= 9;
}

type M3 = number[];   // a 3x3 matrix, row by row
/** The homography taking the unit square's corners (0,0) (1,0) (1,1) (0,1) to these four points. */
function squareTo(p: Point[]): M3 {
  const [a, b, c, d] = p;
  const dx3 = a.x - b.x + c.x - d.x, dy3 = a.y - b.y + c.y - d.y;
  if (dx3 === 0 && dy3 === 0) return [b.x - a.x, c.x - b.x, a.x, b.y - a.y, c.y - b.y, a.y, 0, 0, 1];
  const dx1 = b.x - c.x, dx2 = d.x - c.x, dy1 = b.y - c.y, dy2 = d.y - c.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h, 1];
}
function inverse(m: M3): M3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, Bq = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * Bq + c * C;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, Bq / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
function mul(m: M3, n: M3): M3 {
  const o = new Array<number>(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = m[r * 3] * n[c] + m[r * 3 + 1] * n[3 + c] + m[r * 3 + 2] * n[6 + c];
  return o;
}
const apply = (m: M3, x: number, y: number): Point => {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
};
/** From the code's own coordinates, in modules, to the picture's. */
const quadToQuad = (from: Point[], to: Point[]) => mul(squareTo(to), inverse(squareTo(from)));

// ---------------------------------------------------------------- 4. the grid, and what is not data in it
function alignmentCentres(ver: number): number[] {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2, size = ver * 4 + 17;
  const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}
const fixedCache = new Map<number, Uint8Array>();
/** 1 where a module is a finder, separator, timing, alignment, format or version module; 0 where it holds data. */
function fixedModules(ver: number): Uint8Array {
  const hit = fixedCache.get(ver); if (hit) return hit;
  const n = ver * 4 + 17, f = new Uint8Array(n * n);
  const fill = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f[y * n + x] = 1; };
  fill(0, 0, 8, 8); fill(n - 8, 0, n - 1, 8); fill(0, n - 8, 8, n - 1);   // finders, separators, format, the dark module
  fill(6, 0, 6, n - 1); fill(0, 6, n - 1, 6);                             // timing
  const a = alignmentCentres(ver);
  for (const ax of a) for (const ay of a) {
    if ((ax === 6 && ay === 6) || (ax === 6 && ay === n - 7) || (ax === n - 7 && ay === 6)) continue;
    fill(ax - 2, ay - 2, ax + 2, ay + 2);
  }
  if (ver >= 7) { fill(n - 11, 0, n - 9, 5); fill(0, n - 11, 5, n - 9); }
  fixedCache.set(ver, f);
  return f;
}
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// ---------------------------------------------------------------- 5. Reed-Solomon over GF(256), x^8+x^4+x^3+x^2+1
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const gmul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const ginv = (a: number) => EXP[255 - LOG[a]];
// polynomials as coefficient arrays, highest power first, no leading zeros (the zero polynomial is [0])
type Poly = number[];
const trim = (p: Poly): Poly => { let i = 0; while (i < p.length - 1 && p[i] === 0) i++; return i ? p.slice(i) : p; };
const deg = (p: Poly) => p.length - 1;
const coef = (p: Poly, d: number) => p[p.length - 1 - d];
const isZero = (p: Poly) => p[0] === 0;
function evalAt(p: Poly, x: number): number {
  if (x === 0) return coef(p, 0);
  let r = 0;
  for (const c of p) r = gmul(r, x) ^ c;
  return r;
}
function add(a: Poly, b: Poly): Poly {
  if (isZero(a)) return b;
  if (isZero(b)) return a;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  const out = l.slice(), off = l.length - s.length;
  for (let i = 0; i < s.length; i++) out[off + i] ^= s[i];
  return trim(out);
}
function pmul(a: Poly, b: Poly): Poly {
  if (isZero(a) || isZero(b)) return [0];
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] ^= gmul(a[i], b[j]);
  return trim(out);
}
const scale = (p: Poly, s: number): Poly => (s === 0 ? [0] : trim(p.map((c) => gmul(c, s))));
const monomial = (d: number, c: number): Poly => (c === 0 ? [0] : [c, ...new Array<number>(d).fill(0)]);
const shift = (p: Poly, d: number, c: number): Poly => (c === 0 ? [0] : trim([...p.map((x) => gmul(x, c)), ...new Array<number>(d).fill(0)]));

/** Puts a block right in place (data then error-correction codewords, as read); returns how many it changed. */
function correct(block: number[], ecLen: number): number {
  const synd = new Array<number>(ecLen);
  let clean = true;
  for (let i = 0; i < ecLen; i++) {   // the generator's roots are a^0 .. a^(ecLen-1)
    const s = evalAt(block, EXP[i]);
    synd[ecLen - 1 - i] = s;
    if (s) clean = false;
  }
  if (clean) return 0;
  // the error locator and evaluator by Euclid's algorithm, from x^ecLen and the syndrome
  let rLast: Poly = monomial(ecLen, 1), r: Poly = trim(synd);
  let tLast: Poly = [0], t: Poly = [1];
  if (deg(rLast) < deg(r)) [rLast, r] = [r, rLast];
  while (deg(r) >= Math.floor(ecLen / 2)) {
    const rLL = rLast, tLL = tLast;
    rLast = r; tLast = t;
    if (isZero(rLast)) throw new Error("too damaged");
    r = rLL;
    let q: Poly = [0];
    const lead = ginv(coef(rLast, deg(rLast)));
    while (deg(r) >= deg(rLast) && !isZero(r)) {
      const dd = deg(r) - deg(rLast), sc = gmul(coef(r, deg(r)), lead);
      q = add(q, monomial(dd, sc));
      r = add(r, shift(rLast, dd, sc));
    }
    t = add(pmul(q, tLast), tLL);
    if (deg(r) >= deg(rLast)) throw new Error("too damaged");
  }
  const s0 = coef(t, 0);
  if (!s0) throw new Error("too damaged");
  const sigma = scale(t, ginv(s0)), omega = scale(r, ginv(s0));
  // where: the roots of the locator (Chien's search)
  const nErr = deg(sigma), where: number[] = [];
  if (nErr === 1) where.push(coef(sigma, 1));
  else for (let i = 1; i < 256 && where.length < nErr; i++) if (evalAt(sigma, i) === 0) where.push(ginv(i));
  if (where.length !== nErr) throw new Error("too damaged");
  // how much: Forney's formula
  for (let i = 0; i < where.length; i++) {
    const xi = ginv(where[i]);
    let den = 1;
    for (let j = 0; j < where.length; j++) if (i !== j) den = gmul(den, 1 ^ gmul(where[j], xi));
    const mag = gmul(evalAt(omega, xi), ginv(den));
    const pos = block.length - 1 - LOG[where[i]];
    if (pos < 0) throw new Error("too damaged");
    block[pos] ^= mag;
  }
  return where.length;
}

// ---------------------------------------------------------------- 6. the bits as text
const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const ECI_CHARSET: Record<number, string> = {
  0: "cp437", 1: "iso-8859-1", 2: "cp437", 3: "iso-8859-1", 4: "iso-8859-2", 5: "iso-8859-3", 6: "iso-8859-4", 7: "iso-8859-5",
  8: "iso-8859-6", 9: "iso-8859-7", 10: "iso-8859-8", 11: "iso-8859-9", 12: "iso-8859-10", 13: "iso-8859-11", 15: "iso-8859-13",
  16: "iso-8859-14", 17: "iso-8859-15", 18: "iso-8859-16", 20: "shift_jis", 21: "windows-1250", 22: "windows-1251",
  23: "windows-1252", 24: "windows-1256", 25: "utf-16be", 26: "utf-8", 27: "us-ascii", 28: "big5", 29: "gb18030", 30: "euc-kr",
};
function decodeBytes(bytes: number[], charset: string | null): string {
  const u = new Uint8Array(bytes);
  if (charset) { try { return new TextDecoder(charset).decode(u); } catch { /* not a charset this browser has */ } }
  // no ECI: the standard's default is Latin-1, but nearly every encoder now writes UTF-8
  try { return new TextDecoder("utf-8", { fatal: true }).decode(u); } catch { return new TextDecoder("iso-8859-1").decode(u); }
}

function readText(data: number[], ver: number): string {
  let pos = 0;
  const left = () => data.length * 8 - pos;
  const read = (n: number) => {
    if (n > left()) throw new Error("ran out of bits");
    let v = 0;
    for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((data[pos >>> 3] >>> (7 - (pos & 7))) & 1);
    return v;
  };
  const size = ver <= 9 ? 0 : ver <= 26 ? 1 : 2;
  let out = "", charset: string | null = null;
  while (left() >= 4) {
    const mode = read(4);
    if (mode === 0) break;
    if (mode === 7) {   // ECI: the character set for what follows
      const b = read(8);
      const id = (b & 0x80) === 0 ? b & 0x7f : (b & 0xc0) === 0x80 ? ((b & 0x3f) << 8) | read(8) : ((b & 0x1f) << 16) | read(16);
      charset = ECI_CHARSET[id] ?? null;
    } else if (mode === 1) {   // numeric: three digits in ten bits
      let n = read([10, 12, 14][size]);
      for (; n >= 3; n -= 3) { const v = read(10); if (v >= 1000) throw new Error("bad digits"); out += String(v).padStart(3, "0"); }
      if (n === 2) { const v = read(7); if (v >= 100) throw new Error("bad digits"); out += String(v).padStart(2, "0"); }
      else if (n === 1) { const v = read(4); if (v >= 10) throw new Error("bad digits"); out += String(v); }
    } else if (mode === 2) {   // alphanumeric: two characters in eleven bits
      let n = read([9, 11, 13][size]);
      for (; n >= 2; n -= 2) { const v = read(11); if (v >= 45 * 45) throw new Error("bad characters"); out += ALNUM[Math.floor(v / 45)] + ALNUM[v % 45]; }
      if (n === 1) { const v = read(6); if (v >= 45) throw new Error("bad characters"); out += ALNUM[v]; }
    } else if (mode === 4) {   // bytes
      const n = read([8, 16, 16][size]);
      const bytes: number[] = [];
      for (let i = 0; i < n; i++) bytes.push(read(8));
      out += decodeBytes(bytes, charset);
    } else if (mode === 8) {   // Kanji: Shift JIS in thirteen bits
      const n = read([8, 10, 12][size]);
      const bytes: number[] = [];
      for (let i = 0; i < n; i++) {
        const v = read(13);
        let c = (Math.floor(v / 0xc0) << 8) | (v % 0xc0);
        c += c < 0x1f00 ? 0x8140 : 0xc140;
        bytes.push(c >> 8, c & 0xff);
      }
      out += new TextDecoder("shift_jis").decode(new Uint8Array(bytes));
    } else if (mode === 13) {   // the Chinese mode (GB/T 18284): GB 2312 in thirteen bits
      const subset = read(4), n = read([8, 10, 12][size]);
      if (subset !== 1) throw new Error("unknown Chinese subset");
      const bytes: number[] = [];
      for (let i = 0; i < n; i++) {
        const v = read(13);
        let c = (Math.floor(v / 0x60) << 8) | (v % 0x60);
        c += c < 0x00a00 ? 0x0a1a1 : 0x0a6a1;
        bytes.push((c >> 8) & 0xff, c & 0xff);
      }
      out += new TextDecoder("gb18030").decode(new Uint8Array(bytes));
    } else if (mode === 3) read(16);   // structured append: which of how many, and a parity byte; the text is this part's
    else if (mode === 5) { /* FNC1 first position: GS1 data follows in the usual modes */ }
    else if (mode === 9) read(8);      // FNC1 second position: an application indicator
    else throw new Error(`unknown mode ${mode}`);
  }
  return out;
}

// ---------------------------------------------------------------- 7. a sampled grid, read
/** The version bits name another size than the one sampled: sample again at that size. */
class OtherSize extends Error {
  readonly n: number;
  constructor(n: number) { super(`the version bits say ${n} modules`); this.n = n; }
}
type Grid = Uint8Array;   // n*n, 1 = dark
function readGrid(g: Grid, n: number): { text: string; version: number; level: Level; mask: number; corrected: number } {
  const at = (x: number, y: number) => g[y * n + x];
  // the format, from both copies
  let f1 = 0, f2 = 0;
  for (let i = 0; i <= 5; i++) f1 |= at(8, i) << i;
  f1 |= at(8, 7) << 6; f1 |= at(8, 8) << 7; f1 |= at(7, 8) << 8;
  for (let i = 9; i < 15; i++) f1 |= at(14 - i, 8) << i;
  for (let i = 0; i < 8; i++) f2 |= at(n - 1 - i, 8) << i;
  for (let i = 8; i < 15; i++) f2 |= at(8, n - 15 + i) << i;
  const fmt = nearest([f1, f2], FORMATS);
  if (fmt < 0) throw new Error("no format");
  const level = LEVEL_OF_BITS[fmt >> 3], mask = fmt & 7;
  let ver = (n - 17) / 4;
  if (ver >= 7) {
    let v1 = 0, v2 = 0;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3), c = Math.floor(i / 3);
      v1 |= at(a, c) << i; v2 |= at(c, a) << i;
    }
    const v = nearest([v1, v2], VERSIONS);
    if (v < 0) throw new Error("no version");
    if (v !== ver) throw new OtherSize(v * 4 + 17);
    ver = v;
  }
  // the codewords, in the zigzag, unmasked
  const fixed = fixedModules(ver), m = MASKS[mask];
  const words: number[] = [];
  let acc = 0, nb = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = up ? n - 1 - v : v;
      if (fixed[y * n + x]) continue;
      acc = (acc << 1) | (at(x, y) ^ (m(x, y) ? 1 : 0));
      if (++nb === 8) { words.push(acc); acc = 0; nb = 0; }
    }
  }
  // the blocks: short ones first, each data then error correction, interleaved a codeword at a time
  const nBlocks = BLOCKS[level][ver], ecLen = ECC[level][ver], total = words.length;
  const shortLen = Math.floor(total / nBlocks), nShort = nBlocks - (total % nBlocks);
  const dataLen = (i: number) => shortLen - ecLen + (i < nShort ? 0 : 1);
  const blocks = Array.from({ length: nBlocks }, () => [] as number[]);
  let k = 0;
  for (let i = 0; i < shortLen - ecLen + 1; i++) for (let b = 0; b < nBlocks; b++) if (i < dataLen(b)) blocks[b].push(words[k++]);
  for (let i = 0; i < ecLen; i++) for (let b = 0; b < nBlocks; b++) blocks[b].push(words[k++]);
  let corrected = 0;
  const data: number[] = [];
  blocks.forEach((blk, b) => { corrected += correct(blk, ecLen); data.push(...blk.slice(0, dataLen(b))); });
  return { text: readText(data, ver), version: ver, level, mask, corrected };
}

function sample(b: Bits, n: number, t: M3): Grid | null {
  const g = new Uint8Array(n * n);
  let out = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = apply(t, x + 0.5, y + 0.5);
    const px = Math.floor(p.x), py = Math.floor(p.y);
    if (px < 0 || py < 0 || px >= b.w || py >= b.h) { if (++out > n) return null; continue; }
    g[y * n + x] = b.d[py * b.w + px];
  }
  return g;
}
function transpose(g: Grid, n: number): Grid {
  const o = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[x * n + y] = g[y * n + x];
  return o;
}

/** From a finder's centre toward a point: how far to the outside of the finder (dark, light, dark, then light). */
function outward(b: Bits, f: Point, to: Point): number {
  const len = Math.hypot(to.x - f.x, to.y - f.y), ux = (to.x - f.x) / len, uy = (to.y - f.y) / len;
  let state = 0;
  for (let i = 0; ; i++) {
    const x = Math.round(f.x + ux * i), y = Math.round(f.y + uy * i);
    if (x < 0 || y < 0 || x >= b.w || y >= b.h) return state === 2 ? i : NaN;
    if (dark(b, x, y) === (state === 1)) { if (++state === 3) return i; }
  }
}
/** A module's size along the line between two finders, measured across each finder both ways (seven modules): a
 *  row through a turned finder is longer than seven modules, so the size a row scan found is not this. */
function moduleAlong(b: Bits, a: Point, c: Point): number {
  const back = (f: Point, to: Point) => ({ x: 2 * f.x - to.x, y: 2 * f.y - to.y });
  const one = (f: Point, to: Point) => (outward(b, f, to) + outward(b, f, back(f, to))) / 7;
  const m = [one(a, c), one(c, a)].filter((x) => Number.isFinite(x) && x > 0);
  return m.length ? m.reduce((x, y) => x + y) / m.length : NaN;
}

/** A finder's own module size, across it both ways along each of two directions (a slant makes the three differ). */
function finderScale(b: Bits, f: Point, a: Point, c: Point): number {
  const one = (to: Point) => { const back = { x: 2 * f.x - to.x, y: 2 * f.y - to.y }; return (outward(b, f, to) + outward(b, f, back)) / 7; };
  const s = [one(a), one(c)].filter((x) => Number.isFinite(x) && x > 0);
  return s.length === 2 ? Math.sqrt(s[0] * s[1]) : s[0] ?? NaN;
}

/** The size by counting the timing pattern: the row of alternating modules between two finders, 2.5 modules in
 *  from their centres (the line through a row stays a line under a slant). Modules: twice the dark runs, plus 11. */
function timingSize(b: Bits, f1: Point, f2: Point, side: Point, ms: number): number {
  const sl = Math.hypot(side.x, side.y), off = { x: (side.x / sl) * 3 * ms, y: (side.y / sl) * 3 * ms };
  const p = { x: f1.x + off.x, y: f1.y + off.y }, q = { x: f2.x + off.x, y: f2.y + off.y };
  const len = Math.hypot(q.x - p.x, q.y - p.y), steps = Math.ceil(len * 2);
  const runs: { dark: boolean; n: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(p.x + ((q.x - p.x) * i) / steps), y = Math.round(p.y + ((q.y - p.y) * i) / steps);
    if (x < 0 || y < 0 || x >= b.w || y >= b.h) return NaN;
    const v = dark(b, x, y), last = runs[runs.length - 1];
    if (last && last.dark === v) last.n++; else runs.push({ dark: v, n: 1 });
  }
  // a speck shorter than half a module joins its neighbours
  const min = ms;   // in half-pixel steps, half a module is ms
  for (let i = 1; i < runs.length - 1; i++) {
    if (runs[i].n < min) { runs[i - 1].n += runs[i].n + runs[i + 1].n; runs.splice(i, 2); i--; }
  }
  const darks = runs.filter((r) => r.dark).length;
  return darks % 2 === 1 && darks >= 5 ? 2 * darks + 11 : NaN;
}

/** A finder's outer edge on the quiet-zone side: two points on it, found by walking in from the quiet zone (the
 *  standard's four light modules) along two rows two modules either side of the centre. */
function outerEdge(b: Bits, c: Point, out: Point, side: Point, ms: number): [Point, Point] | null {
  const ol = Math.hypot(out.x, out.y), sl = Math.hypot(side.x, side.y);
  const o = { x: out.x / ol, y: out.y / ol }, sd = { x: side.x / sl, y: side.y / sl };
  const pts: Point[] = [];
  for (const k of [-2, 2]) {
    const sx = c.x + sd.x * k * ms + o.x * 5.5 * ms, sy = c.y + sd.y * k * ms + o.y * 5.5 * ms;
    let hit: Point | null = null;
    for (let i = 0; i <= 4 * ms; i += 0.5) {
      const x = Math.round(sx - o.x * i), y = Math.round(sy - o.y * i);
      if (x < 0 || y < 0 || x >= b.w || y >= b.h) return null;
      if (dark(b, x, y)) { hit = { x: sx - o.x * (i - 0.25), y: sy - o.y * (i - 0.25) }; break; }
    }
    if (!hit) return null;
    pts.push(hit);
  }
  return [pts[0], pts[1]];
}
function meet([a, b]: [Point, Point], [c, d]: [Point, Point]): Point | null {
  const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
  if (Math.abs(den) < 1e-6) return null;
  const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

function tryCorners(b: Bits, [tl, tr, bl]: [Finder, Finder, Finder]): QrRead | null {
  const along = [moduleAlong(b, tl, tr), moduleAlong(b, tl, bl)].filter(Number.isFinite);
  const ms = along.length ? along.reduce((x, y) => x + y) / along.length : (tl.ms + tr.ms + bl.ms) / 3;
  const est = (Math.hypot(tr.x - tl.x, tr.y - tl.y) + Math.hypot(bl.x - tl.x, bl.y - tl.y)) / 2 / ms + 7;
  let d = Math.round(est);
  switch ((((d - 1) % 4) + 4) % 4) { case 1: d -= 1; break; case 2: d += est >= d ? 2 : -2; break; case 3: d += 1; break; }
  // the sizes to try: what the two timing patterns count, then what the finders' spacing says, and either side
  const down = { x: bl.x - tl.x, y: bl.y - tl.y }, across = { x: tr.x - tl.x, y: tr.y - tl.y };
  const sTl = finderScale(b, tl, tr, bl), sTr = finderScale(b, tr, tl, { x: tr.x + down.x, y: tr.y + down.y }), sBl = finderScale(b, bl, tl, { x: bl.x + across.x, y: bl.y + across.y });
  const counted = [timingSize(b, tl, tr, down, Number.isFinite(sTl) ? sTl : ms), timingSize(b, tl, bl, across, Number.isFinite(sTl) ? sTl : ms)]
    .filter((n) => Number.isFinite(n) && n >= 21 && n <= 177 && Math.abs(n - est) < est * 0.35);
  const sizes = [...new Set([...counted.sort((a, c) => counted.filter((x) => x === c).length - counted.filter((x) => x === a).length), d, d - 4, d + 4])];
  let hints = 0;
  // how far each finder is, from how big it looks: the homogeneous weight w goes as scale^(-2/3) (area as w^-3)
  const wTr = Number.isFinite(sTl) && Number.isFinite(sTr) ? (sTl / sTr) ** (2 / 3) : 1;
  const wBl = Number.isFinite(sTl) && Number.isFinite(sBl) ? (sTl / sBl) ** (2 / 3) : 1;
  for (let si = 0; si < sizes.length; si++) {
    const n = sizes[si];
    if (n < 21 || n > 177) continue;
    const from: Point[] = [{ x: 3.5, y: 3.5 }, { x: n - 3.5, y: 3.5 }, { x: n - 3.5, y: n - 3.5 }, { x: 3.5, y: n - 3.5 }];
    const to: Point[] = [tl, tr, { x: tr.x + bl.x - tl.x, y: tr.y + bl.y - tl.y }, bl];
    // the fourth corner: where an alignment pattern is found, else where a parallelogram would put the corner
    const fourth: { from: Point; to: Point }[] = [{ from: from[2], to: to[2] }];
    // and where the slant the finders' sizes show would put that corner: image = (TL + u.bx + v.by) / w, with
    // w = 1 + gx.u + gy.v in modules from the top-left finder's centre
    const L = n - 7;
    const bx = { x: (tr.x * wTr - tl.x) / L, y: (tr.y * wTr - tl.y) / L }, by = { x: (bl.x * wBl - tl.x) / L, y: (bl.y * wBl - tl.y) / L };
    const gx = (wTr - 1) / L, gy = (wBl - 1) / L;
    const slanted = (u: number, v: number) => { const w = 1 + gx * u + gy * v; return { x: (tl.x + bx.x * u + by.x * v) / w, y: (tl.y + bx.y * u + by.y * v) / w }; };
    const tilted = Math.abs(wTr - 1) > 0.03 || Math.abs(wBl - 1) > 0.03;
    if (tilted) fourth.push({ from: from[2], to: slanted(L, L) });
    // the code's own bottom-right corner, where the top-right finder's right edge meets the bottom-left one's bottom
    const right = outerEdge(b, tr, across, down, Number.isFinite(sTr) ? sTr : ms), bottom = outerEdge(b, bl, down, across, Number.isFinite(sBl) ? sBl : ms);
    const corner = right && bottom ? meet(right, bottom) : null;
    if (corner && corner.x > -b.w && corner.y > -b.h && corner.x < 2 * b.w && corner.y < 2 * b.h) fourth.unshift({ from: { x: n, y: n }, to: corner });
    if (n > 21) {   // the bottom-right alignment pattern: looked for where a parallelogram would put it, and the slant
      const ux = { x: (tr.x - tl.x) / L, y: (tr.y - tl.y) / L }, uy = { x: (bl.x - tl.x) / L, y: (bl.y - tl.y) / L };
      const k = 1 - 3 / L;
      const guesses = [{ x: tl.x + k * (tr.x + bl.x - 2 * tl.x), y: tl.y + k * (tr.y + bl.y - 2 * tl.y) }];
      if (tilted) guesses.unshift(slanted(L - 3, L - 3));
      const found: Point[] = [];
      for (const e of guesses) for (const p of findAlignment(b, e.x, e.y, ms, ux, uy)) if (!found.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < ms)) found.push(p);
      fourth.unshift(...found.slice(0, 6).map((p) => ({ from: { x: n - 6.5, y: n - 6.5 }, to: p })));
    }
    for (const f of fourth) {
      from[2] = f.from; to[2] = f.to;
      const t = quadToQuad(from, to);
      const g = sample(b, n, t);
      if (!g) continue;
      for (const mirrored of [false, true]) {
        try {
          const r = readGrid(mirrored ? transpose(g, n) : g, n);
          const c = (x: number, y: number) => (mirrored ? apply(t, y, x) : apply(t, x, y));
          return { ...r, mirrored, corners: [c(0, 0), c(n, 0), c(n, n), c(0, n)] };
        } catch (e) {
          // the version bits name another size: try it next, once (a size that is far off reads noise there)
          if (e instanceof OtherSize && hints++ < 2 && !sizes.includes(e.n)) sizes.splice(si + 1, 0, e.n);
        }
      }
    }
  }
  return null;
}

/** Reads the QR code in a picture, or says null. Dark on light first, then light on dark. */
export function readQr(pic: Picture): QrRead | null {
  const lum = luminance(pic);
  for (const invert of [false, true]) {
    const b: Bits = { d: binarize(lum, pic.width, pic.height, invert), w: pic.width, h: pic.height };
    for (const t of triples(findFinders(b)).slice(0, 4)) {
      const r = tryCorners(b, t);
      if (r) return r;
    }
  }
  return null;
}

/** A grid of modules read straight (true is dark), as from an encoder, with no picture in between. */
export function readModules(dark: boolean[][]): QrRead {
  const n = dark.length, g = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g[y * n + x] = dark[y][x] ? 1 : 0;
  const r = readGrid(g, n), p = (x: number, y: number) => ({ x, y });
  return { ...r, mirrored: false, corners: [p(0, 0), p(n, 0), p(n, n), p(0, n)] };
}
