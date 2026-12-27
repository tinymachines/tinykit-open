// The type of metrics.js: IBM Plex's advance widths, made.

export interface FaceMetrics { asc: number; desc: number; w?: Record<string, number>; fixed?: number; has?: string }
declare const METRICS: { upm: number; faces: Record<"serif" | "serif-italic" | "sans" | "sans-600" | "mono" | "mono-600" | "math", FaceMetrics> };
export default METRICS;
