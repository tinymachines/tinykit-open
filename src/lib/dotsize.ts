// A map dot's size from a number (components/WorldMap), with no DOM so a test can hold it.
/** A dot's size runs from 2 to 9 by the square root of its share of the largest. A size that is not above zero (an
 * earthquake's magnitude under 0, as an app's eq_mag_lt1 has) or not a number is drawn as the smallest dot: its
 * square root was NaN, and every such circle said r="NaN". */
export const sizeOf = (size: number | undefined): number => (size != null && Number.isFinite(size) && size > 0 ? size : 0);
export const sizeTop = (points: { size?: number }[]): number => points.reduce((a, p) => Math.max(a, sizeOf(p.size)), 1);
export const dotRadius = (size: number, top: number): number => 2 + 7 * Math.sqrt(sizeOf(size) / top);
