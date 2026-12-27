// The config's own words as copy keys: the app's config keeps its English (the build reads it for the manifest, the
// sitemap and the card), and each line of it has a key a translation container may hold:
//   app.tagline                               app.notHere
//   app.pages.<path>.title | description | kicker
//   app.doors.<door>.title | hint             app.doors.<door>.groups.<group>
//   app.doors.<door>.pages.<href>.title | hint
//   app.account.mail | push
//   app.kinds.<id> (a kind's label)
//   app.website.description (what the app says of itself to a search engine)
// so es.json can say { "app": { "pages": { "/zoo": { "title": "Zoológico de widgets" } } } }. lib/copy's tc() shows a
// translation where the language has one, else the config's English; kit copy counts these lines as English source.
// Plain data in, no DOM, no React: bin/kit.ts imports it too.

interface Door { id: string; title: string; hint?: string; pages: { href: string; title: string; hint?: string; group?: string }[] }
interface Words { tagline?: string; notHere?: string; website?: { description?: string }; pages?: { path: string; title: string; description?: string; kicker?: string }[]; doors?: Door[]; account?: { mail?: string; push?: string }; kinds?: Record<string, { label?: string }> }

export function configWords(c: Words): Map<string, string> {
  const m = new Map<string, string>();
  const put = (k: string, v: string | undefined) => { if (typeof v === "string" && v.trim()) m.set(k, v); };
  put("app.tagline", c.tagline);
  put("app.notHere", c.notHere);
  put("app.website.description", c.website?.description);
  for (const p of c.pages ?? []) { put(`app.pages.${p.path}.title`, p.title); put(`app.pages.${p.path}.description`, p.description); put(`app.pages.${p.path}.kicker`, p.kicker); }
  for (const d of c.doors ?? []) {
    put(`app.doors.${d.id}.title`, d.title); put(`app.doors.${d.id}.hint`, d.hint);
    for (const p of d.pages) { put(`app.doors.${d.id}.pages.${p.href}.title`, p.title); put(`app.doors.${d.id}.pages.${p.href}.hint`, p.hint); if (p.group) put(`app.doors.${d.id}.groups.${p.group}`, p.group); }
  }
  put("app.account.mail", c.account?.mail); put("app.account.push", c.account?.push || undefined);
  for (const [id, k] of Object.entries(c.kinds ?? {})) put(`app.kinds.${id}`, k?.label);
  return m;
}
