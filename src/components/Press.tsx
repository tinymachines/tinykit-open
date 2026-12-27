// A press that only changes what the page shows (the app language's tap-to-open batch): open a drawer, show more,
// pick a view. It sends nothing and calls nothing, so it is no PressButton (a press that changes something on a
// server) and no WorkButton (one that takes a moment); a page file sets state from it, `on: { press: { set: ... } }`.
// At least 44 px tall. `pressed` makes it a toggle a screen reader hears as one (aria-pressed), drawn ink-filled when
// on, never by colour alone. `tone` is the kit's three button looks: main (the ink fill, the one that matters), solid
// (the tinted fill) and quiet (the rest).
//
//   <Press label="Read the rules" onPress={() => setOpen(true)} />
export function Press({ label, onPress, tone = "solid", pressed, wide = false }: {
  label: string;
  onPress: () => void;
  tone?: "main" | "solid" | "quiet";
  /** a toggle: whether it is on now; left out, a plain press */
  pressed?: boolean;
  /** the column's whole width (a phone's one big press) */
  wide?: boolean;
}) {
  const cls = "btn press" + (tone === "main" ? "" : ` ${tone}`) + (wide ? " press-wide" : "");
  return (
    <button type="button" className={cls} data-k="press" aria-pressed={pressed === undefined ? undefined : pressed} onClick={onPress}>
      {label}
    </button>
  );
}
