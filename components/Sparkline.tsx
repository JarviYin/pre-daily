import Link from "next/link";
import { computeSparklineGeometry, type SparkPointInput } from "@/lib/sparkline";
import { formatPct, formatVolume } from "@/lib/format";

/**
 * Compact SSR inline sparkline + "追踪 N 期 →" link to `/market/[slug]`.
 * Renders cleanly with 2+ historical points; for 1st-time appearances shows a
 * subtle single-link to the market dossier.
 */
export function InlineSparkline({
  slug,
  points,
}: {
  slug: string;
  points?: SparkPointInput[];
}) {
  if (!points || points.length === 0) {
    return (
      <Link
        href={`/market/${slug}`}
        className="inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-bull"
      >
        市场档案 →
      </Link>
    );
  }

  if (points.length < 2) {
    return (
      <Link
        href={`/market/${slug}`}
        className="tnum inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-bull/40 hover:text-bull"
        title="查看该市场在 Prediction Daily 的追踪档案"
      >
        首期收录 · 档案 →
      </Link>
    );
  }

  const geo = computeSparklineGeometry(points, 76, 22, 2, 3);
  if (!geo) return null;

  const stroke =
    geo.dir === "up"
      ? "var(--bull)"
      : geo.dir === "down"
        ? "var(--bear)"
        : "var(--muted)";
  const last = geo.points[geo.points.length - 1];

  return (
    <Link
      href={`/market/${slug}`}
      className="group inline-flex items-center gap-2 rounded-md border border-line bg-surface-2/70 px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-bull/40 hover:text-fg"
      title={`已追踪 ${points.length} 期（区间 ${formatPct(geo.minProb)}–${formatPct(geo.maxProb)}），点击查看完整走势与历史解读`}
    >
      <svg
        width={geo.width}
        height={geo.height}
        viewBox={`0 0 ${geo.width} ${geo.height}`}
        aria-hidden
        className="shrink-0 overflow-visible"
      >
        <path
          d={geo.linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {last && <circle cx={last.x} cy={last.y} r="2.2" fill={stroke} />}
      </svg>
      <span className="tnum whitespace-nowrap group-hover:text-bull">
        追踪 {points.length} 期 →
      </span>
    </Link>
  );
}

/**
 * Full longitudinal SVG chart for `/market/[slug]`:
 * Probability trajectory curve + min/max reference lines + 24h volume bars.
 */
export function MarketTrajectoryChart({
  points,
  leadOption,
}: {
  points: { date: string; prob: number; volume24hr: number }[];
  leadOption: string;
}) {
  if (points.length < 2) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 text-[13px] text-muted">
        该市场目前在早报中收录 1 期（{points[0]?.date ?? "—"} · 领先项{" "}
        <span className="font-medium text-fg">{leadOption}</span>{" "}
        <span className="tnum font-semibold text-bull">
          {formatPct(points[0]?.prob ?? 0)}
        </span>
        ）。后续再度入选早报时，本页将自动绘制跨期概率走势曲线。
      </div>
    );
  }

  const W = 600;
  const H = 180;
  const geo = computeSparklineGeometry(points, W, H, 14, 18);
  if (!geo) return null;

  const stroke =
    geo.dir === "up"
      ? "var(--bull)"
      : geo.dir === "down"
        ? "var(--bear)"
        : "var(--muted)";

  const maxVol = Math.max(...points.map((p) => p.volume24hr || 0), 1);
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] text-faint">
        <span>
          跨期概率轨迹（{first.date} → {last.date}，共 {points.length} 期）
        </span>
        <span className="tnum">
          区间低点 <strong className="text-fg">{formatPct(geo.minProb)}</strong> · 区间高点{" "}
          <strong className="text-fg">{formatPct(geo.maxProb)}</strong>
        </span>
      </div>

      <div className="mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-44 w-full overflow-visible"
          role="img"
          aria-label={`市场概率历史曲线：从 ${first.date} 的 ${formatPct(first.prob)} 到 ${last.date} 的 ${formatPct(last.prob)}`}
        >
          {/* Subtle horizontal reference gridlines */}
          {[0.25, 0.5, 0.75].map((ratio) => {
            const y = 18 + ratio * (H - 36);
            return (
              <line
                key={ratio}
                x1={14}
                x2={W - 14}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          {/* Subtle volume bars along bottom */}
          {geo.points.map((pt, i) => {
            const vol = points[i]?.volume24hr ?? 0;
            const barH = Math.max((vol / maxVol) * 28, 2);
            const barW = Math.min(Math.max((W - 28) / (points.length * 2.5), 4), 18);
            return (
              <rect
                key={`vol-${pt.date}`}
                x={pt.x - barW / 2}
                y={H - 4 - barH}
                width={barW}
                height={barH}
                rx={1.5}
                fill="var(--line)"
                opacity={0.7}
              >
                <title>{`${pt.date} · 24h成交 ${formatVolume(vol)}`}</title>
              </rect>
            );
          })}

          {/* Shaded area under curve */}
          <path d={geo.areaPath} fill={stroke} opacity={0.1} />

          {/* Main trajectory line */}
          <path
            d={geo.linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data nodes */}
          {geo.points.map((pt) => (
            <circle
              key={`pt-${pt.date}`}
              cx={pt.x}
              cy={pt.y}
              r={points.length <= 20 ? 3.5 : 2}
              fill="var(--surface)"
              stroke={stroke}
              strokeWidth="2"
            >
              <title>{`${pt.date}：${formatPct(pt.prob)}`}</title>
            </circle>
          ))}
        </svg>
      </div>

      <div className="tnum mt-2 flex items-center justify-between text-[11px] text-faint">
        <span>
          {first.date}（{formatPct(first.prob)}）
        </span>
        <span>底部柱体为当日 24h 成交量相对规模</span>
        <span>
          {last.date}（{formatPct(last.prob)}）
        </span>
      </div>
    </div>
  );
}
