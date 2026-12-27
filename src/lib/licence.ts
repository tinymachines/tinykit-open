// A licence's short form, for a source chip (components/SourceChip). From an app's SourceChip: a manifest's
// licence_basis is a sentence, the chip has room for its point. The whole sentence stays the tooltip.
//
//   shortLicence("US federal work - public domain by statute (17 U.S.C. 105).")  // "public domain by statute"

/** The part after the last " - ", with any parenthesis and the closing full stop dropped. */
export function shortLicence(basis: string): string {
  const tail = basis.includes(" - ") ? basis.slice(basis.lastIndexOf(" - ") + 3) : basis;
  return tail.replace(/\s*\([^)]*\)/g, "").replace(/\.$/, "").trim();
}
