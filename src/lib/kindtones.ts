// Kinds that several figures share: each has a name and one of the theme's six tones, so one key above a row of bars
// says what a colour means in all of them (components/TimelineBar, components/Charts Legend and Parts).
export type KindTone = "blue" | "ochre" | "teal" | "deep" | "grey" | "alert";
export interface Kind { id: string; label: string; tone: KindTone }
const FILL: Record<KindTone, string> = { blue: "var(--series1)", ochre: "var(--c2)", teal: "var(--c3)", deep: "var(--deep)", grey: "var(--mute)", alert: "var(--alert)" };
/** a tone's colour, as the theme has it; the grey for one that is no tone */
export const kindFill = (tone: string | undefined): string => (tone && Object.prototype.hasOwnProperty.call(FILL, tone) ? FILL[tone as KindTone] : FILL.grey);
