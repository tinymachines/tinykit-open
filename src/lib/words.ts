// Small helpers for the words a page says around someone else's (an API's, an error's).

/** the common words a sentence may start with, lowered when it is carried on after a colon; any other first word (a
 * name: an app, YouTube, NVD) keeps its capital */
const COMMON = new Set(["The", "That", "This", "These", "Those", "There", "It", "It's", "Its", "Too", "Another", "A", "An", "No", "Not",
  "Nothing", "Nobody", "None", "Some", "Something", "Someone", "Your", "You", "We", "Our", "Each", "Every", "Only", "One", "Try", "Please"]);

/** An error's words carried on after a colon ("Could not read the postings: <these>."): without its closing full stop
 *  (the line adds its own), and its first word lowered when it is a common one ("The service ..." becomes "the service
 *  ..."), so a proper name keeps its capital. Takes an Error or its words. */
export function carryOn(err: Error | string): string {
  const m = (typeof err === "string" ? err : err.message).trim().replace(/\.$/, "");
  return m.replace(/^[A-Z][\w']*/, (w) => (COMMON.has(w) ? w.toLowerCase() : w));
}
