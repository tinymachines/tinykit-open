// An app adds screens of its own beside them (ScreensPage's
// `extra`); layOut() puts any list on a grid `cols` wide in reading order, left to right then down.
import type { Cell } from "../components/Grid";

export interface Family {
  id: string;
  title: string;
  /** the screen's heading, a few words on what the family is for */
  kicker: string;
  /** one sentence naming what is in it */
  line: string;
  /** where the screen's button goes: the zoo's section for the kit's own */
  door?: { href: string; label: string };
}

export interface ScreenCell extends Cell { title: string; family: Family }

const zoo = (id: string) => ({ href: `/zoo#${id}`, label: "Open in the zoo" });

export const FAMILIES: Family[] = [
  { id: "foundations", title: "Foundations", kicker: "The page's bones", door: zoo("foundations"),
    line: "Kicker, title and lede; two kinds of button; the sheet and the panel; cards; main first with the tools beside it; the ink block." },
  { id: "controls", title: "Controls", kicker: "What a reader presses", door: zoo("controls"),
    line: "Toggle rows, segmented controls, a window kept in the address, parameters, chips, a working button, type-ahead, filters, a data table." },
  { id: "readouts", title: "Readouts", kicker: "Figures and charts", door: zoo("readouts"),
    line: "Stats, meters, bars, sparklines, lines, a heat grid, maps, tags, the key-value list, and where the numbers come from." },
  { id: "reading", title: "Reading", kicker: "Long text on paper", door: zoo("reading"),
    line: "Two texts word by word, a Markdown document as a page, a transcript with times, an hour of captions, a picture at any height." },
  { id: "states", title: "States", kicker: "Waiting, working, done", door: zoo("states"),
    line: "The busy portal, waiting and fetched, a long job step by step, a toast, confirm, agree, sign in first, and what a stream is doing." },
  { id: "frame", title: "The frame", kicker: "Around every page", door: zoo("frame"),
    line: "The header and footer, the Menu's doors and rooms, a drawer, macro slots, the share panel, install, an app as a badge." },
];

/** families on a grid `cols` wide, in reading order */
export function layOut<F extends Family>(families: F[], cols = 3): (ScreenCell & { family: F })[] {
  return families.map((f, i) => ({ id: f.id, c: i % cols, r: Math.floor(i / cols), title: f.title, family: f }));
}
