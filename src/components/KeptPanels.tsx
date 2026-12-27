// Panels a page file places: the kit's Panels, whose layout the reader arranges, kept as an app preference under a
// name the page gives (`keep`), so no page state holds it. A preference is kept in this browser, once the reader
// signs in, on their account (lib/prefs: the app scope), so a reader's desk follows them to their other devices. Each
// `Panel` child is one panel: its id, its title, its width and height to start with, and what it holds; KeptPanels
// reads them and draws nothing of a Panel on its own. Before the reader arranges anything, the layout is the panels
// in the order written at their sizes; a panel added to the page later joins at the end at its size, and one taken
// out is dropped from the layout, never an error.
//
//   <KeptPanels keep="desk" arrange={mode === "arrange"} cols={4}>
//     <Panel id="rain" title="Rain today" w={2}>...</Panel>
//     <Panel id="river" title="The river">...</Panel>
//   </KeptPanels>
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { usePref } from "../lib/prefs";
import { fitLayout, type PanelLayout } from "../lib/panels";
import { keptLayout } from "../lib/desk";
import { AppPlate } from "./AppPlate";
import { Panels } from "./Panels";
import { Tag } from "./Tag";

/** one panel of a KeptPanels: read by it, drawn by it */
export function Panel(props: { id: string; title: string; w?: number; h?: number;
  /** beside the title: a picture of this site before it, a tag in a tone after it */
  mark?: string; tag?: string; tone?: Parameters<typeof Tag>[0]["tone"]; children: ReactNode }): null { void props; return null; }
type PanelProps = Parameters<typeof Panel>[0];

export function KeptPanels({ keep, arrange = false, tray = false, cols = 4, rows = 4, row = 150, children }: {
  /** the name the layout is kept under, the app's own: two pages that name the same one share it */
  keep: string;
  /** the reader is arranging: the bars, handles and grips are shown */
  arrange?: boolean;
  /** panels off the page wait in a tray while arranging */
  tray?: boolean;
  cols?: number;
  rows?: number;
  row?: number;
  children: ReactNode;
}) {
  const pref = keptLayout(keep);
  const [stored, store] = usePref(pref);
  const specs = Children.toArray(children).filter((c): c is ReactElement<PanelProps> => isValidElement(c) && c.type === Panel);
  const start: PanelLayout = specs.map((e) => ({ id: e.props.id, w: e.props.w ?? 1, h: e.props.h ?? 1 }));
  const ids = specs.map((e) => e.props.id);
  const layout = fitLayout(pref.isSet() ? stored : start, ids, cols, rows, start, { fill: !tray || !pref.isSet() });
  const panels = Object.fromEntries(specs.map((e) => [e.props.id, { title: e.props.title, body: e.props.children, mark: e.props.mark ? <AppPlate logo={e.props.mark} size={26} /> : undefined, tag: e.props.tag ? <Tag tone={e.props.tone}>{e.props.tag}</Tag> : undefined }]));
  return <Panels layout={layout} onChange={store} panels={panels} edit={arrange} tray={tray} cols={cols} rows={rows} row={row} className="kept" />;
}
