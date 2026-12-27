// The line at the top of a page file whose data has no words in the reader's language yet: what they read is in
// English, and the page says so in their own language, once, however many of its sources it is so of. A compiled page
// puts it there for a source with `lang:` (lib/pagerun byLang, lib/pageapi useApiIn); a hand page may too, with
// lib/copy's langOf.
import { langName, useCopy } from "../lib/copy";

export function LangLine({ fell }: { /** some of what the page shows was only to be had in English */ fell: boolean }) {
  const t = useCopy();
  return fell ? <p className="note" role="note" data-k="lang-line">{t("kit.lang.fell", { language: langName() })}</p> : null;
}
