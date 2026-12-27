// What kind of thing is on screen: measured data, a model's output, or wild data (chasers' video and the like). From
// an app widget zoo's status tags, re-skinned. Read-only: if it can be clicked it is a chip, not a tag. Each carries
// a glyph and a word, so colour is never the only signal.
export type Provenance = "measured" | "model" | "wild";

const TAGS: Record<Provenance, { glyph: string; text: string; title: string }> = {
  measured: { glyph: "●", text: "Measured", title: "Read off a real instrument or recorded by an observer" },
  model: { glyph: "◆", text: "Model output", title: "A model's output, not a measurement" },
  wild: { glyph: "▲", text: "Wild data", title: "Unmeasured material such as chase video. It is never shown as a measurement." },
};

export function StatusTag({ kind }: { kind: Provenance }) {
  const t = TAGS[kind];
  return (
    <span className={`tag status ${kind}`} title={t.title}>
      <span aria-hidden="true">{t.glyph}</span>{t.text}
    </span>
  );
}
