// Who this app is (the kit's starter, scripts/new-app.sh: a front page and the kit's own pages; add yours): plain data, no kit code, so vite.config.ts can import it too (for the manifest and
// /seo.json). src/app.ts hands it to the kit; main.tsx imports that first.
import type { AppConfig } from "@tinymachines/kit/app";
// the page files (src/pages/*.page.yaml): their entries in the page table and their places in the Menu, written by
// `bun run gen`
import { PAGES } from "./gen/pages";
import { withPages } from "./gen/doors";
// the app's words (the kit's lib/copy): English the source, Spanish and Japanese in full
import en from "./copy/en.json";
import es from "./copy/es.json";
import ja from "./copy/ja.json";

declare const __APP_VERSION__: string;
declare const __GIT_COMMIT__: string;
declare const __BUILD_DATE__: string;
const build = typeof __APP_VERSION__ === "string" ? { version: __APP_VERSION__, commit: __GIT_COMMIT__, date: __BUILD_DATE__ } : { version: "0.0.0", commit: "node", date: new Date().toISOString() };

export const APP: AppConfig = {
  name: "example",
  tagline: "a kit app, for the kit's own checks",
  site: "https://example.invalid",
  prefix: "ex",
  yourFiles: "/files",
  logo: "/logo.svg",
  protocol: "web+example",
  build,
  copy: { en, es, ja },
  // an API of the app's own: the kit's makes api/ and says the line to put here (api: { port })
  pages: [
    ...PAGES,   // the page files, the front page first
    { path: "/theme", title: "Themes", card: "theme", index: true, kicker: "theme", description: "Pick, build and share a theme, set the text size and the font. Every theme is checked for contrast before it can be kept." },
    { path: "/sensors", title: "Sensors", card: "plain", index: true, kicker: "sensors", description: "Everything your phone can sense that a web page may read, live. Nothing is recorded or sent." },
    { path: "/scan", title: "Scan a code", card: "plain", index: true, kicker: "scan", description: "Read a QR code with the camera or from a photo, on the phone, and see what it holds before anything opens." },
    { path: "/app", title: "This app", card: "plain", index: true, kicker: "app", description: "Install example on your phone or computer. It works offline." },
    { path: "/files", title: "Your files", card: "plain", index: false, kicker: "files", description: "Your files, kept on this device." },
    { path: "/share", title: "Shared with example", card: "plain", index: false, kicker: "share", description: "What you have shared here from other apps. It lands in Your files." },
  ],
  // paths the app's shell never answers: the API, and any page served as a file of its own (public/)
  outside: /^\/api(\/|$)/,
  notHere: "what is here, in a few words.",
  // a page file that says door: here comes after these
  doors: withPages([
    { id: "here", title: "Here", hint: "What this app has.", pages: [
      { href: "/", title: "Home", hint: "The front page." },
    ] },
    { id: "you", title: "You", hint: "Your files, how the app looks, this device.", pages: [
      { href: "/files", title: "Your files", hint: "Kept on this device." },
      { href: "/theme", title: "Themes", hint: "Colours, text size, the reading font." },
      { href: "/sensors", title: "Sensors", hint: "Everything the phone can sense that a page may read." },
      { href: "/scan", title: "Scan a code", hint: "A QR code, with the camera or from a photo." },
      { href: "/share", title: "Shared with example", hint: "What other apps sent here." },
      { href: "/app", title: "This app", hint: "Install it, and it works offline." },
    ] },
  ]),
  shortcuts: [
    { id: "theme", label: "Themes", href: "/theme" },
    { id: "app", label: "This app", href: "/app" },
  ],
  defaultShortcuts: ["theme", "app"],
  frame: { header: { look: true } },
};
