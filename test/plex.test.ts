// IBM Plex, the diagrams' one typeface (lib/plex.ts, src/fonts/plex/): every face's files are in the kit and are what
// they say they are; base.css declares each one for a page; plexFaces() puts the faces a picture uses inside it, byte
// for byte; the Feynman picture names Plex first and sizes its names by Plex Serif's widths.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { FACES, FEYNMAN_FACES, MATH_SIGNS, PLEX, plexFaces } from "../src/lib/plex.ts";
import { CSS, read } from "../src/widgets/feynman.js";
import { SM } from "../src/widgets/feynman-sm.js";

const file = (f: string) => new Uint8Array(readFileSync(new URL(`../src/fonts/plex/${f}`, import.meta.url)));
const ascii = (b: Uint8Array, n: number) => String.fromCharCode(...b.subarray(0, n));

describe("the faces", () => {
  test("seven faces, each as woff2 for a page and TTF for a renderer, with the licence beside them", () => {
    expect(Object.keys(FACES).sort()).toEqual(["math", "mono", "mono-600", "sans", "sans-600", "serif", "serif-italic"]);
    for (const f of Object.values(FACES)) {
      const w = file(f.woff2), t = file(f.ttf);
      expect(ascii(w, 4)).toBe("wOF2");
      expect([...t.subarray(0, 4)]).toEqual([0, 1, 0, 0]);   // a TrueType outline font
      expect(w.length).toBeGreaterThan(15_000);
      expect(w.length).toBeLessThan(60_000);
    }
    expect(readFileSync(new URL("../src/fonts/plex/OFL.txt", import.meta.url), "utf8")).toContain("SIL Open Font License");
  });
  test("each TTF names the family and style a renderer matches on (names 16 and 17), the semibolds included", () => {
    // the name table holds UTF-16BE strings: look for the family's name in it
    const has = (bytes: Uint8Array, s: string) => Buffer.from(bytes).includes(Buffer.from(s, "utf16le").swap16());
    for (const f of Object.values(FACES)) expect(has(file(f.ttf), f.family)).toBe(true);
    expect(has(file(FACES["sans-600"].ttf), "SemiBold")).toBe(true);
  });
  test("Plex Math holds every sign the six lack, and each of the six really lacks it (v0.3.206)", () => {
    // the cmap, read from the TTF's own tables: format 4 (the BMP) is all these signs need
    const cmap = (b: Uint8Array) => {
      const v = new DataView(b.buffer, b.byteOffset), n = v.getUint16(4), at = new Set<number>();
      let table = 0;
      for (let i = 0; i < n; i++) if (String.fromCharCode(...b.subarray(12 + 16 * i, 16 + 16 * i)) === "cmap") table = v.getUint32(12 + 16 * i + 8);
      for (let i = 0; i < v.getUint16(table + 2); i++) {
        const o = table + v.getUint32(table + 4 + 8 * i + 4);
        if (v.getUint16(o) !== 4) continue;
        const segs = v.getUint16(o + 6) / 2;
        for (let s = 0; s < segs; s++) {
          const end = v.getUint16(o + 14 + 2 * s), start = v.getUint16(o + 16 + 2 * segs + 2 * s);
          for (let c = start; c <= end && c !== 0xffff; c++) at.add(c);
        }
      }
      return at;
    };
    const math = cmap(file(FACES.math.ttf));
    for (const [sign, lacking] of Object.entries(MATH_SIGNS)) {
      expect(math.has(sign.codePointAt(0)!)).toBe(true);
      for (const k of lacking) expect(cmap(file(FACES[k].ttf)).has(sign.codePointAt(0)!)).toBe(false);
    }
    expect(cmap(file(FACES.serif.ttf)).has("θ".codePointAt(0)!)).toBe(true);   // the serif and sans have Greek of their own
  });
  test("base.css declares every face for a page, from the kit's own files", () => {
    const css = readFileSync(new URL("../src/styles/base.css", import.meta.url), "utf8");
    for (const f of Object.values(FACES)) {
      // by the package's own path: an app's bundler finds it there (a relative url() is not rebased through @import)
      const rule = css.split("\n").find((l) => l.includes(`url("@tinymachines/kit/fonts/plex/${f.woff2}")`));
      expect(rule).toBeDefined();
      expect(rule).toContain(`font-family: "${f.family}"; font-style: ${f.style}; font-weight: ${f.weight};`);
    }
    expect(css).not.toMatch(/url\("?https?:/);   // nothing from another host
  });
});

describe("a picture that stands alone", () => {
  test("plexFaces() carries the Feynman picture's three faces inside it, byte for byte", () => {
    const css = plexFaces(file);
    const rules = css.match(/@font-face\{[^}]*\}/g) ?? [];
    expect(rules.length).toBe(FEYNMAN_FACES.length);
    FEYNMAN_FACES.forEach((k, i) => {
      const f = FACES[k], b64 = /base64,([^)]+)\)/.exec(rules[i])![1];
      expect(rules[i]).toContain(`font-family:"${f.family}";font-style:${f.style};font-weight:${f.weight}`);
      expect(Buffer.from(b64, "base64").equals(Buffer.from(file(f.woff2)))).toBe(true);
    });
  });
  test("the Feynman picture names Plex first: Serif for its names, Sans for the labels on lines in and out", () => {
    expect(CSS).toContain(`.fd .lbl { fill: currentColor; font: italic 15px "${PLEX.serif}",`);
    expect(CSS).toContain(`.fd .leg { fill: currentColor; font: 600 11px "${PLEX.sans}",`);
  });
  test("a name is sized by Plex Serif's widths: the bar over ū spans the u, 8.5 px less a pixel", () => {
    const svg = read("Up and anti-up\nu in -> a\n~u in -> a\ng a -> out", SM).svg;
    expect(svg).toMatch(/class="bar" d="M[\d.]+ [\d.]+h7\.5"/);
  });
});
