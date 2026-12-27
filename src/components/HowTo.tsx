// The steps of a how-to: numbered steps to read, each a title, its words and a picture where one helps, one under
// another. It asks nothing of the reader: a sheet that takes answers a step at a time is Steps. The number is drawn
// large in a box beside the title and is part of the list, so a screen reader hears "1 of 4"; a picture is lazy, fits
// the column and never sets the step's width.
//
//   <HowTo label="Fit the gauge" steps={[{ title: "Turn off the water", text: "At the stopcock under the sink." }]} />
export function HowTo({ steps, label }: {
  steps: { title: string; text?: string; picture?: string; alt?: string }[];
  /** what the steps are for, for a screen reader */
  label?: string;
}) {
  return (
    <ol className="howto" aria-label={label} data-k="howto">
      {steps.map((s, i) => (
        <li key={`${i}-${s.title}`} className="howto-step">
          <span className="howto-n" aria-hidden="true">{i + 1}</span>
          <div className="howto-words">
            <b className="howto-title">{s.title}</b>
            {s.text ? <p className="howto-text">{s.text}</p> : null}
            {s.picture ? <img className="howto-pic" src={s.picture} alt={s.alt ?? ""} loading="lazy" decoding="async" /> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
