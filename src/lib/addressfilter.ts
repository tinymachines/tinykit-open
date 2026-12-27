// A list's filter kept in the address: the sources picked (?project=a,b) and the words typed (?q=words), so a
// filtered view is a link, opens filtered, and is kept by Back. Shaped to feed Pills and FilterField:
//
//   const f = useAddressFilter({ pick: "project", words: "q" });
//   <Pills items={...} picked={f.picked} onToggle={f.toggle} onClear={f.clear} label="Projects" />
//   <FilterField label="Find" value={f.q} onChange={f.setQ} />
//
// Every change replaces the address and keeps the scroll: a press or a letter typed is not a page of history, and the
// reader stays where they are. A key with nothing in it leaves the address. Several picked are joined by commas
// (written as %2C, read either way). One list a page: two lists on one page give each its own keys. From an app's
// useListQuery, whose addresses this keeps as they are.
import { navigate, useSearch, withQuery } from "./router";

export interface AddressFilterKeys { pick?: string; words?: string }
export interface AddressFilter {
  /** the ids picked, in the order they were picked, each once */
  picked: string[];
  /** the words typed, as typed */
  q: string;
  toggle: (id: string) => void;
  /** no source picked (All); the words stay */
  clear: () => void;
  setQ: (words: string) => void;
}

/** What an address's query says: the ids under `pick` (split at commas, blanks and repeats dropped) and the words. */
export function readAddressFilter(search: URLSearchParams | string, { pick = "pick", words = "q" }: AddressFilterKeys = {}): { picked: string[]; q: string } {
  const s = typeof search === "string" ? new URLSearchParams(search) : search;
  const picked = [...new Set((s.get(pick) ?? "").split(",").map((x) => x.trim()).filter(Boolean))];
  return { picked, q: s.get(words) ?? "" };
}

/** The address with this filter in it, the rest of the query kept; an empty key is taken out. */
export function addressFilterHref(picked: string[], q: string, { pick = "pick", words = "q" }: AddressFilterKeys = {}, from?: string): string {
  return withQuery({ [pick]: picked.join(",") || null, [words]: q || null }, from);
}

/** Put a filter in the address: the address replaced (no page of history) and the scroll kept. */
export function setAddressFilter(picked: string[], q: string, keys: AddressFilterKeys = {}): void {
  navigate(addressFilterHref(picked, q, keys), { replace: true, scroll: false });
}

export function useAddressFilter(keys: AddressFilterKeys = {}): AddressFilter {
  const { picked, q } = readAddressFilter(useSearch(), keys);
  const go = (p: string[], w: string) => setAddressFilter(p, w, keys);
  return {
    picked, q,
    toggle: (id) => go(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id], q),
    clear: () => go([], q),
    setQ: (w) => go(picked, w),
  };
}
