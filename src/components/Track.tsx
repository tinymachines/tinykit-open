// A path walked or driven, drawn to scale in metres, north up: one to three lines (the first in the brand colour and
// heavier, the rest in the series colours or quiet), the start ringed, a scale bar of 10 m or 50 m, the size said in
// words. From an app's PathView.
//   <Track lines={[{ x: path.x, y: path.y, name: "the filter" }, { x: path.net_x, y: path.net_y, name: "the network alone", quiet: true }]} />
export interface TrackLine { x: number[]; y: number[]; name: string; quiet?: boolean }

export function Track({ lines, label = "The path" }: { lines: TrackLine[]; label?: string }) {
  const xs = lines.flatMap((l) => l.x), ys = lines.flatMap((l) => l.y);
  if (!xs.length) return <p className="note">No path yet.</p>;
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0, 10), pad = size * 0.08, W = size + 2 * pad;
  const sx = (x: number) => x - x0 + pad + (size - (x1 - x0)) / 2, sy = (y: number) => y1 - y + pad + (size - (y1 - y0)) / 2;
  const d = (l: TrackLine) => l.x.map((x, i) => `${i ? "L" : "M"}${sx(x).toFixed(2)},${sy(l.y[i]).toFixed(2)}`).join("");
  const bar = size > 60 ? 50 : 10, stroke = W / 220, first = lines[0];
  const colour = (l: TrackLine, i: number) => (l.quiet ? "var(--mute)" : i === 0 ? "var(--brand)" : ["var(--c2)", "var(--c3)"][(i - 1) % 2]);
  return (
    <figure className="track" data-k="track">
      <svg viewBox={`0 0 ${W} ${W}`} role="img" aria-label={`${label}, ${Math.round(size)} m across: ${lines.map((l) => l.name).join(", ")}`}>
        {[...lines].reverse().map((l) => { const i = lines.indexOf(l); return <path key={l.name} d={d(l)} fill="none" stroke={colour(l, i)} strokeWidth={stroke * (i === 0 ? 1.8 : 1)} strokeLinejoin="round" strokeLinecap="round" />; })}
        <circle cx={sx(first.x[0])} cy={sy(first.y[0])} r={stroke * 4} fill="var(--sheet)" stroke="var(--ink)" strokeWidth={stroke} />
        <line x1={pad} x2={pad + bar} y1={W - pad / 2} y2={W - pad / 2} stroke="var(--ink)" strokeWidth={stroke} />
      </svg>
      <figcaption>The bar is {bar} m; the ring is the start. {lines.length > 1 ? lines.map((l, i) => <span key={l.name} className="track-key"><i style={{ background: colour(l, i) }} />{l.name}</span>) : null}</figcaption>
    </figure>
  );
}
