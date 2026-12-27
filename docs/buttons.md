# Buttons

The zoo's Buttons page shows the model live. This file is the inventory behind it: every pressable thing in the kit
and the apps, and what v0.3.153 changed.

## The model

- **Kinds:** `.btn` (solid, the one action that matters on a view), `.btn.quiet` (the rest), `.btn.danger` and
  `.btn.quiet.danger` (the press that loses something). For what cannot be undone, `tc-hold` (press and hold).
- **Presses that wait:**
  - `PressButton`, for a press that changes something (send, approve, delete). Its call is `io()` with a
    label, so the busy cover says what is happening; the button keeps its words, is busy while the call is out, and
    its result line stays until the next press, through the page's polls. `danger` makes it `.btn.danger`.
  - `WorkButton`, for a press that adds to what is being read (Show more). Its call is `io(..., { quiet: true })`;
    the button says what it is doing, and its line goes after 4 seconds.
  - Both share `lib/press` (`usePress`) and `components/PressResult` (a failure is an alert, the rest a status).
- **Close:** `CloseButton`, a quiet square with a cross, 44px each way, named "Close" (or its `label`). The share
  panel uses it.
- **States:**
  - rest;
  - hover, under `@media (hover: hover)` only;
  - `:focus-visible`, a 3px ring in `--c3` outside the button;
  - `:active`, a step down a pixel;
  - pressed, `aria-pressed="true"`: solid gains an inner ring in `--sheet`, quiet fills `--tint` with a solid edge;
  - busy, `aria-busy`;
  - disabled, `:disabled` or `aria-disabled`, now in controls.css so the kiosk pages have it.
- **Size:** `.btn` is `inline-flex`, `min-height: 44px` (it was about 38 to 41px from its padding alone).
- **The check:**
  - `/zoo/buttons`: every button 44px or more and named, each state drawn differently, danger in `--alert`, every
    built-in theme's contrasts.
  - Every style sheet on the page: no `:hover` outside `(hover: hover)`, except the drag target.
  - Every app: `kit check` and `kit live` walk the style sheets of every page the app's config lists
    (bin/outside.ts, the same pass as the outside loads) and fail a `:hover` not under `(hover: hover)` (or
    `(hover: none)`, which only undoes one).
  - That pass, and the boot step's, open every page the config lists (`bin/pagepaths.ts`; only the
    first 30 until then, with nothing said, so an app of 42 pages had 12 no step opened). A page whose address has a
    parameter (`/slot/:id`) cannot be opened from the config: the check prints each one as not opened.
  - The same pass fails any button (`button`, `a.btn`, `[role=button]`, an input button) under 44 by
    44px at a phone's width, measured in the page's px (an app's own `html { zoom }`, an app's 90%, is said on the OK
    line). Not counted: `.linkish`, source chips, file names, tc-param's tray, maplibre's own controls, and keys inside
    a `[data-dense]` block, a keyboard of ten letters across a phone (games' Words), where 44 each cannot fit.
  - v0.3.159 also took the wrap widgets' styles (`.w-pick`, `.w-choice`, `.w-trim`...) out of the 1200px block they had
    sat in: under 1200px the Pick drew unstyled, 18px tall. And `.seg button` is 44px wide at least.

## The control deck

The parts for controls over a full-screen view:

- **Plates** (`.plate`, controls.css): one frosted recipe for every overlay on a picture: `--plate-bg` (sheet at 90%),
  `--plate-line` (ink at 30%), `--plate-hi`, `--plate-r` 16px, `--plate-blur`. Set on the plate itself, so a scoped
  theme reaches it. `--inset-t/b/l/r` on the root: the safe areas with a 12px floor, for anything fixed to an edge.
- **`ControlDeck`**: one plate holding a `MacroGroup` (each slot an icon over its label, two lines at most, never
  cut), the group's Set as a tab of the frame (pressed changes colour and a brand underline only), and More. A tap on
  More or a swipe up opens the drawer (`Tray`) with the deck's children; Escape or a drag down closes it. The drawer
  is the deck's own or the page's (`open`, `onOpen`), so a macro can open it; it is drawn in the body (a portal: in a
  named slot an unslotted dialog has no box), and `moreId` and `drawerId` name the two. Slimmer on a short or
  landscape screen. In tc-look's full screen, `slot="bar"`.
- **`ReadPanel`**: a view's words on a plate, 12px mono: a bold head, a small key, a row each (name, rest on the
  right), `max` rows with "+N more". Taps go through. `spoken` is said in a polite live line once it holds for `hold`
  ms; `heightVar` puts its height on the root for what stands under it. The page places it.
- **`ControlTile`, `SelectTile`, `TileGroup`**: the drawer's standard content. A tile is one control: icon and name,
  the state's word under them ("Dome: small"), lit (`on`) while the state is not the off one, a step meter (`steps`,
  `step`) along its foot. `kind`: a toggle is a pressed button (its word hidden from a screen reader, so the state is
  said once), a cycle or an action says its content; no aria-label, so what is said is what is shown. `SelectTile`
  lays the phone's own picker unseen over the tile. `TileGroup`: a named group under a small heading, three across
  (`wide`: six on a wide or landscape screen).
- **`HudPlate`**: ReadPanel's sibling for a status over a full-screen view (a recording, a timelapse, a sync, a
  download): a small key line, a bold head, a meter with a mark and its reading, a foot line. Taps go through; nothing
  that ticks is live; `spoken` is said politely, events only.
- **The deck:** a macro may have `pressed()` (its slot lit, aria-pressed) and `value()` ("Dome: small");
  `refreshMacros()` redraws the slots when they change by another way than their own press. `keepDefaults`
  (ControlDeck or MacroGroup) writes the defaults as the reader's own slots on first mount, so a later change of
  defaults never moves a reader's buttons. ControlDeck's `title={false}` or `header` replaces the drawer's heading;
  its drawer has a close button (`close`, on unless false). Tray: `close`, a drag down anywhere from the top of its
  scroll, its rules in the kiosk layer, `--tray-dim` and `--tray-w`, a modal panel centred between the safe areas and
  wider and slimmer on a short screen.
- **`lib/lookRead`**: `lookReadParts(words, labels)`, tc-look's words (kit.w.look.inView) back into head, key, rows.
- **`lib/icons`**: `ICONS` (capture, zoom-in, zoom-out, level, labels, pin, reset, leave, more, read, sliders) and
  `svgIcon(body)` for an app's own in the same frame.

On `/zoo/buttons` (`#deck`): the deck and the read panel over a stand-in picture, checked (three slots with icons,
Set, a slot runs, More opens the drawer and Escape closes it, three rows and "+3 more", taps through, frosted). The
drawer is tiles in three groups, centred with a close button; Level's tile lights its slot; Timelapse runs a HUD plate
that ticks.

tc-look keeps its chips clear of the plates: `avoid="<selectors>"` or `el.avoid` (the same string, so a React prop
works, or elements, selectors or client rects), the bar's slotted things and the `--inset-*` safe areas always, read
four times a second and grown by 6px. Each chip moves along the axis that keeps its meaning:

- an altitude pill slides right along its line, and is left out past the middle;
- a compass chip moves above or below what covers it, its tick drawn to it;
- an off-view arrow slides along its edge, else to a free corner.

Labels stay. A chip placed first keeps the next clear too (altitude pills, then the compass, then the arrows), so
`el.chips` never overlaps itself. `el.chips` lists the last frame's chips in client px, for an app's check. The
buttons and the read line also follow a change of `ground`, `level`, `labels` or `el.zoom` at once, not at the next
frame; so does Reset view (a drag, `alignTo`, `nudge`, the zoom, `reset()`).

## The focus ring

`kit check` and `kit live` focus every button on every config page as the keyboard would and fail when one shows no
ring, or a ring that is cut off. A ring is an outline 2 px or wider, or a shadow, edge or fill that changes on focus.
It is cut off when a box that clips (any `overflow` but `visible`) ends inside the ring and cannot scroll further that
way. The rule for a scrolling row of chips: padding equal to the ring's reach (offset plus width: 4 px for the kit's
plain ring, 5 px for a pill's), as `.pills` has. A `.seg` clips to its rounded edge, so its buttons' rings are always
drawn inside (`outline-offset: -4px`, whatever ring an app gives its buttons). The first survey (23 live sites) found
the kit's `.pills` rows on four sites, and `.seg` buttons with an app's own ring on some apps. /zoo/buttons#walk is
the keyboard walk: the keys, and the name of the button the keyboard is on.

## Three weights, used together

A view has up to three weights:

| Class | Look | For |
|---|---|---|
| `.btn` | the ink fill | the one main action of a view or a row |
| `.btn.solid` | a tinted fill, ink text, no edge | the everyday actions beside it |
| `.btn.quiet` | the stock outline | the lesser ones: cancel, close, clear, a toggle, a link out |

`WorkButton` takes `solid` as it takes `quiet`.

Where the kit's own components use solid (each was an outline before):

- **The share panel:** Copy link (where the phone's own Share is the main action), Copy picture, Save picture. The
  social sites, the QR toggle and the Mastodon server stay outlines.
- **Your files:** Rename, beside Download; Send now, where files are held. Cancel and Try now stay outlines.
- **The device shelf:** Keep, the safe answer beside hold to delete.

The page's own Share button (`ShareButton`) is solid too: sharing is an everyday action on every page of every app.

## An action group

`components/ActionGroup` is the presses that answer one thing, sized and held together. Use it where two or more
buttons stand side by side for one decision; `WorkButton` stays the one press with its own line.

    <ActionGroup label="Close this conversation" acts={[
      { id: "done", label: "Done", working: "Closing it", kind: "main", run: () => settle("done") },
      { id: "later", label: "Later", kind: "solid", run: () => settle("later") },
      { id: "spam", label: "Spam", kind: "danger", run: () => settle("spam"),
        confirm: { title: "Move it to Spam?", text: "...", yes: "Yes, Spam" } },
      { id: "edit", label: "Edit", kind: "link", run: edit },
    ]} />

- **Size:** every button in a group is the same height, in a grid. How many across comes from the longest label
  (13 letters or fewer: three; up to 30: two; longer: one). A label wraps inside its button. A last odd one takes
  the whole row. `row` is the form beside a list row.
- **State:** while one press is out it says its `working` word (`aria-busy`) and the rest hold; the group carries
  `data-busy`. A rejection is said once, under the group, as an alert. `confirm` shows the kit's `Confirm` in the
  group's place. `held` and `onBusy` let several groups on one card hold each other.
- **Kinds:** `main` (ink), `solid`, `quiet` (the default), `danger`, and `link` for the foot line (`end` puts one at
  the far end).

The zoo's Buttons page has a live one, and the kit's check holds its sizes and its states.

## Links

The link rule (measured anew). The kit's own parts keep it, and `kit check` holds them, from the next release, every
app's own links to it.

| A link | Is | Held to |
|---|---|---|
| alone on its line | a target | a press lands on it over 44 px or more, and it is 24 px wide or more |
| in a breadcrumb | a target | the same, whatever words stand beside it |
| with words beside it on its line | in running text | nothing: its height is the line's |
| that is a button (`.btn`, `role="button"`) | a button | the button rule, 44 by 44 |

- **Alone on its line:** a record's title, a table cell's link, a link that is the whole of its paragraph or list
  item, a row of links with only marks between them (a menu, a breadcrumb made of links alone), a link after a line
  break, a link alone in a column of a grid.
- **In running text:** a link in a sentence. Words count when they are letters drawn on the link's own line and are
  in no link or button. A record's second line, under its title, is another line.

**Ruled:**

- **A breadcrumb's links get no exemption.** A link in a `nav` or in `.crumbs` is a target whatever stands beside
  it; the page's own name at the end of the trail does not make its links running text.
- **A link alone is 24 px wide or more** (WCAG 2.5.8's least target): a link of one letter or one digit.
- **An app's own short links fail the check.** They are still a note, which says so.

**What the kit does itself** (padded the inline link, and the padding lay over the next row):

- A record's title (`ul.records li > a`) and a table cell's link (`table.data td > a`) take a press over 44 px. The
  room is the row's own: the row has 44 px (padding of 11 px in a table, 10 px in a record), and the link is a box of
  its lines that reaches through that padding and no further. A table row with a link is 45 px tall (it was 39); a
  record is as tall as it was.
- On a phone, where a table's row is a card, the cell with the link is a 44 px line of the card.
- Three things are left alone, for the app to size: a link with a class (a `.btn`, a `.standalone`: a part that sizes
  itself); the links of a cell that holds two; a record's title where its second line has a link of its own.
- The header's mark, the footer's links, the map's box and the graph's panel keep the rule.
- `a.standalone` is a link alone on a line of an app's own markup: a box of its words, 44 px tall and 24 px wide at
  least.
- `.crumbs a`: the links of a trail with the kit's class are boxes of the same size, and the trail's line is as tall.
- The kit's own pages keep the rule too. The
  Developers page's two addresses (the OpenAPI document's, the docs page's) are
  `a.standalone`: an address is one long word, so at a phone's width it took a line to itself at the height of its
  words. The full-screen app pad keeps the boot drawer's tab its room under the grid, where the app shows the tab:
  the tab lay over the grid's bottom left tile, and presses in that tile's box landed on the tab. Where the apps
  and the tab's room cannot both fit at 36 px a mark (24 apps at 320 by 568), the pad scrolls, and its last row ends
  above the tab.

**What an app does itself:**

- A link alone on a line of its own markup takes `class="standalone"`, or becomes a `.btn`, a card, or a row of
  `ul.records`.
- A row of links (a menu of its own) the same, each link. A breadcrumb takes `class="crumbs"` on its trail.
- A list or a table of its own making uses `ul.records` or `components/Table`, or the class.
- A link in a sentence needs nothing.

**The check** (`bin/linktargets.ts`, in `kit check` and `kit live`):

- It measures where a press lands, not the link's box: the run of points, up and down from the middle of the link's
  words, where the browser gives the press to the link. A box of 45 px that lies under its neighbour is the 38 px a
  press lands on.
- A link alone on its line **fails** when it is one of the kit's own parts and a press lands on it over less than
  44 px; or a press in its box lands on another link; or its box reaches out of its row; or its table's wrapper
  scrolls a few px down because of it. The kit's own are measured at a phone's width and at 1280 px.
- In the app's own markup a short or thin link is a **note**, at a phone's width, naming each kind and the pages it is
  on, and a **failure from kit v0.3.268** (`OWN_LINKS_FAIL_FROM` in `bin/linktargets.ts`).
- A page the measurement throws on fails the step.

