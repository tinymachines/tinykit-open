// A notebook whose entries are read from the app's own API: components/Notebook as a page file can say it, with the
// address of the shelf in place of a function. An entry's Markdown is a GET of `from`, "/" and the entry's name
// (lib/readentry), each value written as one part of the path, on this site and nowhere else.
//
// The answer is text from data, so it is held as a page file's Markdown from data is: its HTML is words, a link in it
// goes to this site or to a host `outside` lists, a picture comes from this site. An answer that is a web page is no
// entry: a server that knows no such address often sends the app's own page.
import { apiAddress, type OwnPath } from "../lib/apiaddress";
import { readEntry } from "../lib/readentry";
import { Notebook, type NotebookEntry } from "./Notebook";

const KINDS: readonly unknown[] = ["measured", "inferred", "model"];

export function ReadNotebook({ entries, from, label, param, outside }: {
  entries: { name: string; title?: string; line?: string; date?: string; size?: number; kind?: string; figures?: { src: string; alt: string; caption?: string }[] }[];
  /** the shelf's address on the app's own API; an entry is read at this, "/" and its name */
  from: OwnPath;
  /** the shelf's name for a screen reader */
  label: string;
  /** the address's key for the open entry, "entry" unless said; two notebooks on one page take two */
  param?: string;
  /** the hosts a link in an entry may point to, each written whole */
  outside?: string[];
}) {
  const shelf = apiAddress(from) ?? "";
  // a picture whose address is not this site's has none by now (lib/pagerun), and is left out
  // another shelf is another notebook: what was read from the last one is never shown under this one's names
  return <Notebook key={shelf} label={label} param={param || undefined} fromData outside={outside} read={(name) => readEntry(from, name, location.origin)}
    entries={entries.map((e) => ({ ...e, figures: e.figures?.filter((f) => f.src), kind: KINDS.includes(e.kind) ? (e.kind as NotebookEntry["kind"]) : undefined }))} />;
}
