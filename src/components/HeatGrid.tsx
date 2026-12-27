// A small map of counts as a grid of cells, each cell's count as the depth of one series colour, its row, column and
// count on hover and in its title, the whole said by the figure's label: an 8 by 8 feature map, an hour by a weekday.
// `cols` across (the rows follow from the count); `max` the full colour (the largest count when left out). From
// An app's Grid8; an app's hours and an app could use it.
export function HeatGrid({ cells, cols, max, name, rowName = "row", colName = "column", unit = "" }: {
  cells: number[]; cols: number; max?: number; name: string; rowName?: string; colName?: string; unit?: string;
}) {
  const rows = Math.ceil(cells.length / cols), top = max ?? Math.max(1, ...cells), total = cells.reduce((a, b) => a + b, 0);
  return (
    <figure className="heat-grid" data-k="heat-grid">
      <svg viewBox={`0 0 ${cols} ${rows}`} role="img" aria-label={`${name}: ${total.toLocaleString("en-US")}${unit ? ` ${unit}` : ""} in all, the most in one cell ${Math.max(0, ...cells)}`}>
        {cells.map((v, i) => <rect key={i} x={i % cols} y={Math.floor(i / cols)} width="1" height="1" fillOpacity={Math.min(1, v / top)}><title>{`${rowName} ${Math.floor(i / cols) + 1}, ${colName} ${(i % cols) + 1}: ${v}`}</title></rect>)}
      </svg>
      <figcaption>{name} <b>{total.toLocaleString("en-US")}</b>{unit ? ` ${unit}` : ""}</figcaption>
    </figure>
  );
}
