// A model's architecture drawn from its description: widgets/model-diagram.js as a component. Some apps each wrote
// this wrapper by hand, and a page file could not place the drawing at all. It is drawn in the page, not fetched as a
// picture, so it takes the theme's colours, the reader's language for the kit's own words, and the width there is.
// One too wide for the room is scrolled, by touch or by keys; `small` is a thumbnail for a list, the whole picture
// scaled to fit. A description that cannot be drawn says what is wrong with it, in the picture's place.
//
//   <ModelDiagram description={d.description} zoom="block" caption={d.what} />
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCopy } from "../lib/copy";
import { CSS, WIDTH, read, type Words } from "../widgets/model-diagram.js";

const SAID = ["training", "answering", "answeringBrief", "step", "stepOf", "frozen", "trained"] as const satisfies readonly (keyof Words)[];
/** the widths a drawing is made for: narrower it is scrolled, wider it gains nothing */
const LEAST = 320, MOST = 576;
// the figure's own rules stand with the drawing's, which come after the kit's sheets: in base.css the drawing's size won
const FIGURE = `
.model-figure { margin: 0 0 16px; }
.model-figure .model-box { overflow-x: auto; max-width: 100%; border: 1px solid var(--line); border-radius: 4px; background: var(--sheet); }
.model-figure .model-box svg { display: block; width: 100%; height: auto; margin: 0 auto; }
.model-figure .model-box .note, .model-figure .model-problems { margin: 12px; overflow-wrap: anywhere; }
.model-figure figcaption { margin-top: 6px; overflow-wrap: anywhere; }
.model-figure.small { display: inline-block; max-width: 100%; margin: 0; }
.model-figure.small .model-box { overflow: hidden; }
.model-figure.small .model-box svg { width: auto; height: 160px; max-width: 100%; }
`;
/** the least of its own width a drawing is shown at: past that its words would be too small, and it is scrolled */
const SHRINK = 0.85;
/** the drawing with its own width as the most it is shown at, and what it may shrink to as the least */
const sized = (svg: string) => { const w = Number(/viewBox="\S+ \S+ (\S+)/.exec(svg)?.[1]); return w ? svg.replace("<svg", `<svg style="max-width:${Math.round(w)}px;min-width:${Math.round(w * SHRINK)}px"`) : svg; };
/** what the description says, as JSON text; "" where there is none */
const textOf = (d: unknown): string => (d == null || d === "" ? "" : typeof d === "string" ? d : JSON.stringify(d));

export function ModelDiagram({ description, zoom = "model", small = false, caption }: {
  /** the model in the notation: an object, or the same as JSON text */
  description: unknown;
  /** the whole model, or one block of it */
  zoom?: "model" | "block";
  /** a thumbnail: the whole picture, at a list row's height */
  small?: boolean;
  /** words under the picture */
  caption?: ReactNode;
}) {
  const t = useCopy(), box = useRef<HTMLDivElement>(null), [w, setW] = useState(WIDTH);
  const text = textOf(description);
  useEffect(() => {
    const el = box.current; if (!el || small) return;
    const fit = () => setW(Math.max(LEAST, Math.min(MOST, Math.floor(el.clientWidth))));
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, [small]);
  const r = useMemo(() => (text ? read(text, JSON.parse, { zoom, width: small ? LEAST : w, words: Object.fromEntries(SAID.map((k) => [k, t(`kit.w.model.${k}`)])) }) : null), [text, zoom, small, w, t]);
  const name = r?.model?.name ?? "";
  return (
    <figure className={`model-figure${small ? " small" : ""}`} data-k="model-diagram" data-zoom={zoom} data-state={r?.ok ? "drawn" : r ? "problem" : "none"}>
      <style href="kit-model-diagram" precedence="kit">{`${CSS}${FIGURE}`}</style>
      {r?.ok ? <div ref={box} className="model-box" {...(small ? {} : { tabIndex: 0, role: "group", "aria-label": name })} dangerouslySetInnerHTML={{ __html: small ? r.svg : sized(r.svg) }} />
        : <div ref={box} className="model-box"><p className="note">{r ? t("kit.modelDiagram.problem") : t("kit.modelDiagram.none")}</p>
            {r ? <ul className="model-problems">{r.problems.map((p) => <li key={p.message}>{p.message}</li>)}</ul> : null}</div>}
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
