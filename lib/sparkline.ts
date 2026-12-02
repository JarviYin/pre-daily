// ─────────────────────────────────────────────────────────────
// Deterministic SVG Sparkline & Trajectory Chart Geometry
// Pure math — SSR-safe, zero client runtime dependencies, 100% testable.
// ─────────────────────────────────────────────────────────────

export type SparkPointInput = {
  date: string;
  prob: number; // 0..1
  volume24hr?: number;
};

export type SparkCoord = {
  x: number;
  y: number;
  date: string;
  prob: number;
};

export type SparklineGeometry = {
  width: number;
  height: number;
  points: SparkCoord[];
  linePath: string;
  areaPath: string;
  minProb: number;
  maxProb: number;
  delta: number; // last.prob - first.prob
  dir: "up" | "down" | "flat";
};

/**
 * Compute SVG path strings and coordinates for a probability series (0..1).
 * Auto-scales Y with a minimum 10pt visual span so tiny 0.5pt wiggles aren't
 * misleadingly exaggerated into full-height cliffs (honest visual scaling!).
 */
export function computeSparklineGeometry(
  series: SparkPointInput[],
  width = 120,
  height = 32,
  padX = 3,
  padY = 4
): SparklineGeometry | null {
  const clean = series.filter((p) => Number.isFinite(p.prob));
  if (clean.length < 2) return null;

  let rawMin = Infinity;
  let rawMax = -Infinity;
  for (const p of clean) {
    const clamped = Math.min(Math.max(p.prob, 0), 1);
    if (clamped < rawMin) rawMin = clamped;
    if (clamped > rawMax) rawMax = clamped;
  }

  // Enforce a minimum 10-percentage-point vertical window so flat markets look
  // genuinely calm rather than full-amplitude noisy.
  const MIN_SPAN = 0.10;
  let lo = rawMin;
  let hi = rawMax;
  if (hi - lo < MIN_SPAN) {
    const mid = (hi + lo) / 2;
    lo = Math.max(0, mid - MIN_SPAN / 2);
    hi = Math.min(1, lo + MIN_SPAN);
    lo = Math.max(0, hi - MIN_SPAN);
  }
  const span = Math.max(hi - lo, 0.01);

  const innerW = Math.max(width - padX * 2, 1);
  const innerH = Math.max(height - padY * 2, 1);

  const points: SparkCoord[] = clean.map((p, idx) => {
    const clamped = Math.min(Math.max(p.prob, 0), 1);
    const x = padX + (idx / (clean.length - 1)) * innerW;
    const y = padY + (1 - (clamped - lo) / span) * innerH;
    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      date: p.date,
      prob: clamped,
    };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x},${pt.y}`)
    .join(" ");

  const baselineY = Number((height - padY).toFixed(2));
  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${linePath} L${last.x},${baselineY} L${first.x},${baselineY} Z`;

  const delta = last.prob - first.prob;
  const dir: "up" | "down" | "flat" =
    Math.abs(delta) < 0.005 ? "flat" : delta > 0 ? "up" : "down";

  return {
    width,
    height,
    points,
    linePath,
    areaPath,
    minProb: rawMin,
    maxProb: rawMax,
    delta,
    dir,
  };
}
