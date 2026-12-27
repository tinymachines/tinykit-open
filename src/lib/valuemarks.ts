// A value from data on its way into a page file's prose (the app language, lib/pagerun proseValue and lib/safemd).
// The page's prose is Markdown, and a value placed in it must be shown as it is and obeyed in nothing.
//
// Until now every mark of a value went in as a decimal character reference ("-" as "&;", lib/pagerun proseSafe). In
// words Markdown reads the reference as the character. In two places it does not, and the reader got the reference
// itself:
//
//   - a link's address, [the slot](/dex/{id}): the address went out with "&#45;" in it, which is no such page;
//   - code, `{id}`: Markdown takes code as it is written, so the code said "&#45;".
//
// So a value's marks, and its spaces, now travel as characters Markdown has no rule for at all: one private character
// for each (Supplementary Private Use Area-B, U+10FF20 to U+10FF7E: the mark's own code above U+10FF00). Markdown
// sees a run of letters, wherever the value stands. The safe renderer (lib/safemd) then writes each one for the place
// it landed in:
//
//   - in a link's or a picture's address (`inAddress`): what one part of an address may hold. A hyphen, a dot, an
//     underscore and a tilde as they are; every other mark, and a space, by its percent code ("/" as "%2F"). So a value
//     adds no path, parameter, scheme or host of its own, as a value in any other address of a page file cannot
//     (bin/pagelang/emit.ts plain), and the address is held to the safe renderer's rules as it stands after that;
//   - anywhere else (`inPage`, over the finished HTML: words, a heading, code, a title, alt words): a character
//     reference, which the browser reads as the character and as nothing else. "<" opens no tag, a quote closes no
//     attribute, a backtick ends no code.
//
// A value that carries one of these private characters itself has it replaced first (U+FFFD), so no value can write a
// mark the page did not see. This file imports nothing: lib/pagerun and lib/safemd both read it.

//
// Letters have no mark to carry, so values of letters alone were joined by what the page file wrote between them:
// "{a}.{b}.{c}" with www, evil and example was a bare link to a host the data named, and so were "{s}://{h}.com" and
// "someone@{h}.com". A value now has an EDGE on each side, a private character that is no part of a host, a scheme or
// a name in an e-mail address, and that is taken out where the value is drawn.

const BASE = 0x10ff00, EDGE = "\u{10FF1F}";
const CARRIED = /[\u{10FF1F}-\u{10FF7E}]/gu;
/** the marks a part of an address holds as they are: - . _ ~ (RFC 3986's unreserved marks) */
const KEPT = new Set([45, 46, 95, 126]);

/** A value's text with each mark and each space as its private character; line ends and runs of spaces are one space
 *  first, so a value starts no block of its own. */
export const carry = (s: string): string => s.replace(CARRIED, "\uFFFD").replace(/\s+/g, " ").replace(/[ -/:-@[-`{-~]/g, (c) => String.fromCodePoint(BASE + c.charCodeAt(0)));
/** a value's text as prose holds it: its marks carried, and an edge on each side (none round nothing) */
export const carryEdged = (s: string): string => (s === "" ? "" : `${EDGE}${carry(s)}${EDGE}`);

/** An address as Markdown read it, with a value's marks written as one part of an address may hold them. */
export const inAddress = (href: string): string => href.replaceAll(EDGE, "").replace(CARRIED, (c) => { const n = c.codePointAt(0)! - BASE; return KEPT.has(n) ? String.fromCharCode(n) : `%${n.toString(16).toUpperCase().padStart(2, "0")}`; });

/** Finished HTML with a value's marks as character references: each is that character to the reader, and text to the browser. */
export const inPage = (html: string): string => html.replaceAll(EDGE, "").replace(CARRIED, (c) => `&#${c.codePointAt(0)! - BASE};`);
