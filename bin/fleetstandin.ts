// The fleet's atlas as a check finds it: `kit check` builds the app, and a build asks tinykit's live site for the
// apps on the kit (bin/kit.ts fleet(), KIT_FLEET), so a check could fail for what someone else's site said. It asks
// this instead: a made-up list as long as a real one, on loopback, each with a mark. An app that is the atlas reads
// its own.
export const APPS = 24;

export function fleetStandIn(): { url: string; asked: string[]; stop(): void } {
  const asked: string[] = [];
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(req) {
    const u = new URL(req.url);
    asked.push(u.pathname);
    if (u.pathname === "/data/apps.json")
      return Response.json({ generated: "2026-01-01T00:00:00Z", kit: null, apps: Array.from({ length: APPS }, (_, i) => ({ id: `made-up-${i + 1}`, name: `Made up ${i + 1}`, site: `https://made-up-${i + 1}.example.invalid`, what: "",
        logo: `/mark/${i}.svg`, logoDark: i % 3 ? null : `/mark/${i}d.svg`, theme: { ground: i % 2 ? "#10161f" : "#f7f9f5", brand: "#2f6f8f", dark: i % 2 === 1 } })) });
    if (/^\/mark\/\d+d?\.svg$/.test(u.pathname)) return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#2f6f8f"/></svg>`, { headers: { "content-type": "image/svg+xml" } });
    return new Response("", { status: 404 });
  } });
  s.unref();
  return { url: `http://127.0.0.1:${s.port}/data/apps.json`, asked, stop() { s.stop(true); } };
}
