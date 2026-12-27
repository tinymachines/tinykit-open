// The pages kit check's steps open, from the app's own config (src/app.config.ts `pages`): the outside-loads step
// (bin/outside.ts), the boot step and its install offer, and kit live's outside loads. Every page with an address of
// its own is opened. Until then only the first 30 were, with nothing said, so an app of 42 pages had 12 that no step
// ever opened. A page whose address has a parameter ("/slot/:id", "/docs/*") cannot be opened from the config alone:
// it is left out, and `pagesLine` says which. A page with a parameter names sample addresses (`samples`, from a page
// file's page.samples), and those are opened; only a page with a parameter and no sample is left out.
export interface PagePaths { paths: string[]; skipped: string[]; samples?: string[] }

const PARAM = /[:*[]/;

/** The page table as the data step reads it (bin/pagedata.ts): each page with what it declares, and after them each
 *  sample address a page with a parameter names, with what the page asks for there (v0.3.273; a function of its own
 * so a test holds it). */
export function declaredPages<T extends { path?: unknown; samples?: unknown }>(pages: readonly T[] | undefined): ((T & { path: string }) | { path: string; reads?: unknown; may?: unknown; feeds?: unknown })[] {
  const all = pages ?? [];
  return [...all.filter((p): p is T & { path: string } => typeof p.path === "string"), ...all.flatMap((p) => samplesOf(p))];
}

/** the sample addresses a page with a parameter names: fixed addresses on the app's own host */
export function samplesOf(page: { path?: unknown; samples?: unknown }): { path: string; reads?: unknown; may?: unknown; feeds?: unknown }[] {
  if (typeof page.path !== "string" || !PARAM.test(page.path) || !Array.isArray(page.samples)) return [];
  return (page.samples as unknown[]).flatMap((x) => { const path = typeof x === "string" ? x : x && typeof x === "object" ? (x as { path?: unknown }).path : undefined; return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !/[*[]/.test(path) && !path.split("/").some((x) => x.startsWith(":")) ? [{ path, reads: typeof x === "object" && x ? (x as { reads?: unknown }).reads : undefined, ...(typeof x === "object" && x && (x as { may?: unknown }).may !== undefined ? { may: (x as { may?: unknown }).may } : {}), ...(typeof x === "object" && x && (x as { feeds?: unknown }).feeds !== undefined ? { feeds: (x as { feeds?: unknown }).feeds } : {}) }] : []; });
}

export function pagePaths(pages: { path?: unknown; samples?: unknown }[] | undefined): PagePaths {
  const all = pages ?? [], own = all.map((p) => (typeof p.path === "string" ? p.path : "")).filter((p) => p.startsWith("/"));
  const samples = [...new Set(all.flatMap((p) => samplesOf(p).map((x) => x.path)))], sampled = new Set(all.filter((p) => samplesOf(p).length).map((p) => p.path as string));
  const paths = [...new Set(["/", ...own.filter((p) => !PARAM.test(p)), ...samples])];
  return { paths, skipped: [...new Set(own.filter((p) => PARAM.test(p) && !sampled.has(p)))], ...(samples.length ? { samples } : {}) };
}

/** what a check prints before those steps: how many pages they open, and each page they cannot */
export function pagesLine({ paths, skipped, samples = [] }: PagePaths): string {
  const n = (k: number) => `${k} page${k === 1 ? "" : "s"}`;
  const fixed = paths.length - samples.filter((x) => paths.includes(x)).length;
  return (samples.length ? `the steps that open every page open ${n(paths.length)}: ${fixed} with an address of their own in src/app.config.ts and ${samples.length} sample address${samples.length === 1 ? "" : "es"} of pages with a parameter (${samples.join(", ")})`
    : `the steps that open every page open ${n(paths.length)}, all with an address of their own in src/app.config.ts`)
    + (skipped.length ? `; not opened, ${n(skipped.length)} whose address has a parameter: ${skipped.join(", ")}` : "; none left out");
}
