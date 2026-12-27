// Where a page file's page stands behind its door: beside a page it names, or after the door's own. Plain JavaScript,
// as boot.js is, and it imports nothing: src/gen/doors.ts takes it, the app's config takes that, and the app's
// vite.config.ts reads its config in Node, which refuses TypeScript under node_modules.

/** A door's own pages with the page files' among them: each that names a place is there, those of one place in the order
 *  they are given; the rest come last. A page whose place is not behind the door comes last too (kit gen says so). */
export function placed(own, made, places) {
  const seen = new Set();
  const at = (key, href) => made.filter((p) => places[p.href]?.[key] === href);
  const whole = (p) => { if (seen.has(p)) return []; seen.add(p); return [...at("before", p.href).flatMap(whole), p, ...at("after", p.href).flatMap(whole)]; };
  const out = [...own, ...made.filter((p) => !places[p.href])].flatMap(whole);
  return [...out, ...made.filter((p) => !seen.has(p))];
}
