// Indexed pixels on a pixelated canvas at a whole-number zoom: one value a pixel, row by row, `width` wide. With
// `palette` each value is an index into it (a CSS colour a value; "transparent", or a value past its end, is left
// clear); without one the values are grey, 0 black to 255 white, or to `top` when the values run past a byte. The
// canvas is the image, named by `label`.
//
//   <PixelView pixels={indices} width={16} zoom={10} palette={["transparent", "#0f0f0f", "#bcbcbc", "#f83800"]} label="The sprite, NES colours" />
import { useEffect, useRef } from "react";

export function PixelView({ pixels, width, zoom = 4, palette, top = 255, label, className }: {
  pixels: ArrayLike<number>; width: number; zoom?: number; palette?: string[]; top?: number; label: string; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.ceil(pixels.length / Math.max(1, width)), z = Math.max(1, Math.floor(zoom));
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = width * z; c.height = height * z;
    const g = c.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    for (let i = 0; i < pixels.length; i++) {
      const v = pixels[i];
      let fill: string | undefined;
      if (palette) { fill = palette[v]; if (!fill || fill === "transparent") continue; }
      else { const k = Math.max(0, Math.min(255, Math.round((Math.abs(v) * 255) / top))); fill = `rgb(${k},${k},${k})`; }
      g.fillStyle = fill;
      g.fillRect((i % width) * z, Math.floor(i / width) * z, z, z);
    }
  }, [pixels, width, height, z, palette, top]);
  return <canvas ref={ref} className={`tc-pixels${className ? ` ${className}` : ""}`} role="img" aria-label={label} data-k="pixels" width={width * z} height={height * z} />;
}
