// IBM Plex, the diagrams' one typeface: its family names, its seven faces and their files, and the @font-face rules a
// picture that stands alone carries inside itself. The seventh, Plex Math (v0.3.206, tinykit
// #17), holds the signs the other six lack (⟩ and ⁻ in all six, Greek in Mono): a font list names it after Plex, as
// `"IBM Plex Mono", "IBM Plex Math", ...`, and a browser or resvg takes from it only the glyphs the face before it lacks.
//
// On a page the faces come from src/styles/base.css, served from the app's own origin: nothing here fetches. A picture
// with no page around it (an SVG opened alone, a PNG drawn on a server) cannot ask a page for its type, so:
//   - an SVG file carries the faces it uses inside a <style>, as data: URIs: plexFaces(read, faces);
//   - a PNG renderer is given the TTF files: resvg reads TTF and OTF, not woff2 (FACES[k].ttf, beside the woff2).
// The files are src/fonts/plex/, cut from IBM's releases (OFL, the licence beside them).

/** The family names the kit's drawings ask for, first in their font stacks. */
export const PLEX = { serif: "IBM Plex Serif", sans: "IBM Plex Sans", mono: "IBM Plex Mono", math: "IBM Plex Math" } as const;

export type PlexFace = "serif" | "serif-italic" | "sans" | "sans-600" | "mono" | "mono-600" | "math";
type Face = { family: string; weight: 400 | 600; style: "normal" | "italic"; woff2: string; ttf: string };

/** The seven faces: each one's family, weight and style, and its files' names in src/fonts/plex/. */
export const FACES: Record<PlexFace, Face> = {
  "serif": { family: PLEX.serif, weight: 400, style: "normal", woff2: "IBMPlexSerif-Regular.woff2", ttf: "IBMPlexSerif-Regular.ttf" },
  "serif-italic": { family: PLEX.serif, weight: 400, style: "italic", woff2: "IBMPlexSerif-Italic.woff2", ttf: "IBMPlexSerif-Italic.ttf" },
  "sans": { family: PLEX.sans, weight: 400, style: "normal", woff2: "IBMPlexSans-Regular.woff2", ttf: "IBMPlexSans-Regular.ttf" },
  "sans-600": { family: PLEX.sans, weight: 600, style: "normal", woff2: "IBMPlexSans-SemiBold.woff2", ttf: "IBMPlexSans-SemiBold.ttf" },
  "mono": { family: PLEX.mono, weight: 400, style: "normal", woff2: "IBMPlexMono-Regular.woff2", ttf: "IBMPlexMono-Regular.ttf" },
  "mono-600": { family: PLEX.mono, weight: 600, style: "normal", woff2: "IBMPlexMono-SemiBold.woff2", ttf: "IBMPlexMono-SemiBold.ttf" },
  "math": { family: PLEX.math, weight: 400, style: "normal", woff2: "IBMPlexMath-Regular.woff2", ttf: "IBMPlexMath-Regular.ttf" },
};

/** The signs the six faces lack, each with the faces that lack it: Plex Math has them all (the kit's test holds it). */
export const MATH_SIGNS: Record<string, PlexFace[]> = {
  "⟩": ["serif", "serif-italic", "sans", "sans-600", "mono", "mono-600"],
  "⁻": ["serif", "serif-italic", "sans", "sans-600", "mono", "mono-600"],
  ...Object.fromEntries([..."αβγθτφ"].map((c) => [c, ["mono", "mono-600"] as PlexFace[]])),
};

/** The faces a Feynman picture sets: the particle names (serif italic), their sub- and superscripts (serif upright)
 *  and the labels on lines in and out (sans 600). */
export const FEYNMAN_FACES: PlexFace[] = ["serif-italic", "serif", "sans-600"];

const base64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** @font-face rules with the faces inside, as data: URIs, for a <style> in an SVG that has to look right with no
 *  page around it. read(file) gives a file's bytes, the file named as in FACES (for example, on a server:
 *  (f) => readFileSync(new URL(`../node_modules/@tinymachines/kit/src/fonts/plex/${f}`, import.meta.url))); the kit
 *  reads nothing itself. About 40 KB a face. */
export function plexFaces(read: (file: string) => Uint8Array, faces: PlexFace[] = FEYNMAN_FACES): string {
  return faces.map((k) => {
    const f = FACES[k];
    return `@font-face{font-family:"${f.family}";font-style:${f.style};font-weight:${f.weight};src:url(data:font/woff2;base64,${base64(read(f.woff2))}) format("woff2")}`;
  }).join("");
}
