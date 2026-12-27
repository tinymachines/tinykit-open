// A plan drawn on the page (lib/plan.ts): the SVG takes the page's tokens, so the reader's theme reaches it, and is
// laid out again for the width it has, so a phone gets the stacked drawing and a screen the wide one.
import { useEffect, useMemo, useRef, useState } from "react";
import { renderPlan, type Plan as PlanData } from "../lib/plan";

export function Plan({ plan, width }: { plan: PlanData; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(width ?? 640);
  useEffect(() => {
    if (width || !ref.current) return;
    const el = ref.current;
    const read = () => setW(Math.max(320, Math.floor(el.clientWidth)));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  const svg = useMemo(() => renderPlan(plan, { width: w, theme: "page" }).replace(/ width="\d+" height="\d+"/, ' width="100%"'), [plan, w]);
  return <div ref={ref} className="plan" style={{ margin: "0 0 16px" }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
