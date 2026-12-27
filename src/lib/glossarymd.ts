// A glossary's definitions written in Markdown (docs/glossary.md), read by the kit's rule for Markdown that comes
// from data (lib/safemd's dataMarked): a tag typed in it is shown as typed, a link goes only into this site or to an
// https address of a host listed here, a picture comes only from this site.
//
// It is a file of its own because it brings the Markdown reader with it. The glossary helper does not: an app whose
// glossary says format: markdown tells the helper where this file is, in its src/app.ts,
//
//   defineApp({ ...APP, glossary: { src: "/glossary.json", markdown: () => import("@tinymachines/kit/lib/glossarymd") } });
//
// and the helper loads it when a definition is first shown. An app whose definitions are plain text ships none of it.
// It is named by a function, and not imported at the top of src/app.ts, for a reason: that file runs before the app
// is defined, and a kit file loaded there (this one reads the kit's words) would read the app's config too soon.
import { dataMarked } from "./safemd";

/** A definition's Markdown to HTML that is safe to show. hosts: the outside hosts its links may go to (none unless
 *  said; the same list the app gives the helper for a term's `link`). */
export const glossaryMarkdown = (hosts: readonly string[] = []) => (def: string): string => String(dataMarked(hosts).parse(def, { async: false }));
