# The glossary helper

A button that explains a page's words. When it is on, every word or phrase in the page's text that the app's glossary
defines is underlined, and a press on one shows what it means in a small box under it. It is off until a reader turns
it on.

| Piece | File |
|---|---|
| The glossary's data, read and checked; finding its terms in a text | `src/lib/glossary.ts` |
| Reading a page with it, marking the terms, telling of a press | `src/lib/glossarypage.ts` |
| Whether it is on, and what the page has | `src/lib/glossarystate.ts` |
| The button, the count, the list of a page's terms | `src/components/GlossaryToggle.tsx` |
| The part that reads a page, and the definition's box | `src/components/Glossary.tsx` |
| The kit's reader for definitions written in Markdown | `src/lib/glossarymd.ts` |
| The styles | `src/styles/chrome.css` (the lines marked) |
| YAML to the JSON a page reads, and its check | `bin/glossary.ts`, `kit glossary` |
| To try | the widget bench's "Explain words" (`/zoo/widgets#glossary-helper`); the example app's home page |

## For an app: three steps

1. **Write the glossary**, one file: `src/glossary.yaml` (or `.yml`, or `.json`).

        terms:
          - term: LoRA
            also: [low-rank adapter, adapter]
            def: A small pair of matrices trained beside a frozen weight.
            link: /glossary#lora
          - term: rank
            def: How many directions an adapter may change.

   Then `kit glossary`, which checks it and writes `public/glossary.json`. Commit both. `kit check` fails when the
   file has a problem or the JSON is not what the file gives.

2. **Name it** in the app's config (`src/app.config.ts`):

        glossary: { src: "/glossary.json" },

   An app whose glossary is served by its own API names that route instead (`src: "/api/v1/glossary"`): the answer has the same shape as the file.

3. **Put the button somewhere**: a page, a menu, a face of a header control.

        import { GlossaryToggle } from "@tinymachines/kit/components/GlossaryToggle";
        <GlossaryToggle />

That is all. The frame reads every page's text once the helper is on: a page written by hand and a page compiled from
a page file alike, with no wiring in either.

## The file

| Key | What | Needed |
|---|---|---|
| `term` | The word or phrase, as it should be shown | yes |
| `def` | What it means, in a sentence or two | yes |
| `also` | A list of other spellings | no |
| `link` | Where to read more: a path of this site, or an https address of a listed host | no |
| `plural` | `false`: do not look for its plural | no |
| `id` | Its id (letters, figures, `_`, `-`); made from the name without one | no |

At the top of the file: `terms` (the list), `about` (words, for whoever reads the file), and `format: markdown` when
the definitions are written in Markdown (plain text without it).

`term`, `also` and `def` may each be given by language: `term: {en: frozen, es: congelado}`. A page is read with its
own language's spellings and the English ones (a coined name is written as it was coined, whatever the page's
language), and shows its own language's definition, or the English where there is none.

A key the helper does not know is ignored, so an app's file may say more of a term than a page needs (an app's has
`factor` and `where`). What stops it, each said with its key (`terms[3].def: this is missing.`): a term with no name
or no definition, a spelling that two terms share, an id used twice.

## How a term is found

Every spelling is scrubbed once, and every word of a page the same way: accents off, capitals down, curly quotes
straight, hyphens and dashes as spaces, hidden characters out, spaces single. Then:

- **Whole words only.** "rank" is not found in "ranking".
- **The longest phrase wins.** With "adapter" and "low-rank adapter" both spellings, "a low-rank adapter" is the phrase.
- **A hyphen is a space.** "low-rank adapter", "low rank adapter" and "Low-Rank Adapter" are one spelling. Words parted
  by anything else (a comma, a full stop) are not a phrase, unless the term is written with it ("q, v").
- **A plural where it is safe.** A term's last word, of three letters or more, is found with `s`, `es`, or `ies` for
  `y`, and with `'s`: "adapters", "frozen weights", "the adapter's". "matrices" is not found for "matrix": write it in
  `also`. `plural: false` turns it off for a term.
- **Capitals mean it.** A spelling written all in capitals (OTHER, GPU) is found only in capitals, with a small `s` for
  more than one (GPUs). So a coined NAME is not found in the plain word.
- **Scripts that part no words.** A spelling in Japanese, Chinese or Thai is found wherever it is written, and a word
  in other letters inside such a line (LoRA in a Japanese sentence) is a whole word there.

A term parted by an element (half of it in bold) is not found: each run of text is read by itself.

## What is never read

Code (`code`, `pre`, `kbd`, `samp`), links, buttons and whatever acts as one (a fold's face, a label, anything with
the role of a button, a link or a tab), form fields, headings, drawings (`svg`, `canvas`), navigation, what is hidden
(`hidden`, `aria-hidden`), and anything inside `data-glossary="off"`. The frame around the page (the header, the
footer) is outside what is read. A page that lists the glossary itself marks its list `data-glossary="off"`.

## The page is not changed

A marked word is one of the browser's own highlights (the CSS Custom Highlight API): a range of text with a name,
drawn by `::highlight(kit-glossary)`. No element is put in, split or wrapped. So:

- **Nothing moves** when it is turned on or off. The check holds every box of the page to where and as it was.
- **A page that keeps itself up to date is safe.** Wrapping a word in an element of ours would break the next update
  of the text it was cut from; a highlight cannot.
- **A browser with no such highlight** (an old one) underlines nothing; the count and the list still open each
  definition.

A press is told apart by asking the browser which character is under the pointer.

## The definition's box

It opens under the word, over the page, no wider than the page. It has the term, what it means, "Read more" when the
term has a `link`, and Close (44 by 44). The keyboard is put in it, so a screen reader reads it. Escape, Close, or a
press anywhere else shuts it, and the keyboard goes back to where it was.

What it may show is held to the kit's address rule (`src/lib/addressrule.ts`):

- **Plain text** is shown as text.
- **Markdown** (`format: markdown` in the file) is shown by a reader the app hands the helper. The kit's is
  `glossaryMarkdown()` (`src/lib/glossarymd.ts`), Markdown read as data is (`dataMarked`): a tag typed in it is shown
  as typed; a link goes only into this site or to an https address of a host listed; a picture comes only from this
  site. The app says where the reader is, with a function that loads it. A function is no part of a config file, so
  it is given in `src/app.ts`:

        defineApp({ ...APP, glossary: { src: "/glossary.json", markdown: () => import("@tinymachines/kit/lib/glossarymd") } });

  Do not import it at the top of `src/app.ts` instead: that file runs before the app is defined, and a kit file
  loaded there reads the app's config too soon (the example lost a reader's chosen language that way, and its check
  caught it). The helper does not bring the Markdown reader itself: it is loaded when a definition is first shown,
  and an app whose definitions are plain text ships none of it. With no reader named, a Markdown definition is shown
  as its plain words. Its links go to the same listed hosts as a term's `link` (`hosts`).
- **`link`** is shown only when it is a path of this site, or an https address of a listed host. Hosts are listed in
  the config: `glossary: { src, hosts: ["docs.example.com"] }`.

## For a keyboard and a screen reader

A marked word is no element and takes no focus. The way in is the count beside the button: it is a button itself
("6 words explained on this page"), and opens the list of the page's terms. Each is a button, 44 tall; Enter on one
brings the word into view and opens its definition; Escape puts the keyboard back on the count. The count is also
said to a screen reader when the helper is turned on.

## On or off, and where that is kept

Off until the reader turns it on. The app's own helper is a preference in the kit's store (`src/lib/prefs.ts`),
scope `"app"`, key `glossary`: kept in this browser. Turning it on in one app says nothing of another. In this browser's storage it is `<prefix>:pref.app.glossary`.

## The button is a part

`<GlossaryToggle>` goes anywhere, as many times as wanted; every one turns the same helper.

| Prop | What |
|---|---|
| `mark` | `"aa"` (the letters with a dotted line under them: what a marked word looks like), `"book"`, or a node of the app's. The mark is not settled; it is made to be swapped |
| `label` | Its words ("Explain words" from the kit's copy, in the page's language, unless said) |
| `list` | `false` leaves out the count and the list beside it, for a place with no room; put `<GlossaryList />` elsewhere |
| `scope` | Whose helper it turns: the app's own unless said |

The count has its place whether or not it is shown, so the button's neighbours do not move when it is turned on.

**The header's corner**. An app that wants its own control in the header's top right corner says how the corner is
laid out. It is handed the kit's three buttons and gives back what the corner shows:

    frame: { header: { corner: ({ apps, mode, menu }) => <Roller faces={[<>{apps}{mode}{menu}</>, <TextSize />, <GlossaryToggle list={false} />]} /> } }

Draw `menu` somewhere: the Menu opens from it. Without `corner` the corner is the three buttons, as before. The kit
adds no fourth button. The app pad opens under the corner's own box, its right edge the corner's, wherever in the
corner its button is drawn.

## A helper over a part of a page

`<GlossaryScope name="mine" data={glossary} root={element} />` reads one element with a glossary of its own, and
`<GlossaryToggle scope="mine" />` turns it. Such a scope is on only while the page is open, and is kept nowhere. Mark
the element `data-glossary="off"` so the app's own helper leaves it alone. The widget bench's example is one.

## What it costs

- **Off: nothing.** The frame loads a file of a few lines for every app (the preference). The glossary is not asked
  for and the part that reads a page is not loaded until the helper is first turned on.
- **On.** The text is read in slices of 8 ms or less, so a long page never holds the reader's scroll. A run of text
  read once is not read again until its words change. When the page changes, what changed is read after a moment's
  quiet, and a run that is gone takes its marks with it.
- **How fast.** an app's glossary of 94 terms finds 337 of them in 2,200 words in about 5 ms; 20,000 words against 500
  terms is held under two seconds by a test, and takes far less.

## Words in other languages

The helper's own words ("Explain words", "6 words explained on this page", "Read more", "Close") are in the kit's
copy in English, Spanish and Japanese, under `kit.glossary`.
