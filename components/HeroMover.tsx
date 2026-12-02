import Link from "next/link";
import type { DailyMarket, KalshiBenchmark, MarketHistoryPoint } from "@/lib/types";
import { liquidityTier } from "@/lib/types";
import { CategoryChip } from "./CategoryChip";
import { BadgeRow } from "./BadgeRow";
import { ProbabilityBar } from "./ProbabilityBar";
import { InlineSparkline } from "./Sparkline";
import { CopyBriefButton } from "./CopyBriefButton";
import { formatVolume, formatPct, formatMove } from "@/lib/format";
import { buildCardShareText, formatOutcomeLabel } from "@/lib/bilingual";

const LIQ_LABEL: Record<string, string> = { high: "高", medium: "中", low: "低" };

function KalshiBadge({ kalshi }: { kalshi: KalshiBenchmark }) {
  const diffLabel =
    Math.abs(kalshi.spreadPt) < 0.5
      ? "与 Polymarket 一致"
      : kalshi.spreadPt > 0
        ? `Poly +${kalshi.spreadPt.toFixed(1)}pt`
        : `Kalshi +${Math.abs(kalshi.spreadPt).toFixed(1)}pt`;
  return (
    <a
      href={kalshi.url}
      target="_blank"
      rel="noopener noreferrer"
      className="tnum inline-flex items-center gap-1.5 border border-line px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-fg hover:text-fg"
      title={`美国合规交易所 Kalshi 同题定价（${kalshi.marketTicker}）`}
    >
      <span className="font-medium text-fg">Kalshi</span>
      <span className="font-semibold text-bull">{formatPct(kalshi.probability)}</span>
      <span className="text-faint">· {diffLabel}</span>
    </a>
  );
}

/**
 * The day's headline: clean top-accented editorial lead row.
 */
export function HeroMover({
  market,
  date,
  compact = false,
  history,
  zhTitle,
}: {
  market: DailyMarket;
  date?: string;
  compact?: boolean;
  history?: MarketHistoryPoint[];
  zhTitle?: string;
}) {
  const {
    slug,
    title,
    category,
    outcomes,
    move24h,
    headlineOption,
    leadingChange,
    volume24hr,
    surge,
    liquidity,
    sourceUrl,
    analysis,
    endDate,
    badges,
  } = market;

  const movedByHeadline = headlineOption
    ? outcomes.find((o) => o.option === headlineOption)
    : undefined;
  const moved = movedByHeadline ?? outcomes[0];
  const change = movedByHeadline ? move24h : leadingChange;
  const after = moved?.probability ?? 0;
  const before = change == null ? null : Math.min(Math.max(after - change, 0), 1);
  const move = formatMove(change);
  const moveColor =
    move.dir === "up" ? "var(--bull)" : move.dir === "down" ? "var(--bear)" : "var(--faint)";
  const liq = liquidityTier(liquidity);

  const lead = outcomes[0];
  const move7d =
    lead?.change7d != null && Math.abs(lead.change7d) >= 0.01
      ? formatMove(lead.change7d)
      : null;
  const spreadPt = lead?.spread != null ? (lead.spread * 100).toFixed(1) : null;
  const displayHeadline = zhTitle || analysis?.zhTitle || null;
  const shareText = buildCardShareText(market, date ?? "", undefined, displayHeadline);

  return (
    <article className="border-y border-line border-t-2 border-t-bull py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-semibold tracking-[0.1em] text-bull">
            今日最大异动
          </span>
          <CategoryChip category={category} />
        </div>
        <InlineSparkline
          slug={slug}
          points={history?.map((h) => ({ date: h.date, prob: h.leadProb }))}
        />
      </div>

      <h2 className="font-editorial mt-3 text-[20px] font-semibold leading-[1.45] tracking-[-0.01em] text-fg sm:text-[23px]">
        <Link
          href={`/market/${slug}`}
          className="transition-colors hover:text-bull"
        >
          {displayHeadline ?? title}
        </Link>
      </h2>
      {displayHeadline && (
        <p className="mt-1 text-[12.5px] leading-snug text-faint">{title}</p>
      )}

      {/* The move IS the headline: outcome + before → after + delta. */}
      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <span className="min-w-0 truncate text-[13.5px] text-muted">
          {formatOutcomeLabel(moved?.option ?? "—")}
        </span>
        {before != null && (
          <span className="tnum text-[15px] text-faint">
            {formatPct(before)} →
          </span>
        )}
        <span className="tnum text-[34px] font-bold leading-none tracking-tight text-bull">
          {formatPct(after)}
        </span>
        <span
          className="tnum text-[14px] font-semibold"
          style={{ color: moveColor }}
          title="今日最大异动选项过去 24 小时的概率变动"
        >
          {move.text}
        </span>
        {move7d && (
          <span
            className="tnum text-[12px] text-faint"
            title="领先选项近 7 日累计变动"
          >
            7日 {move7d.text}
          </span>
        )}
        {analysis?.kalshiRef && <KalshiBadge kalshi={analysis.kalshiRef} />}
      </div>

      {!compact && <BadgeRow badges={badges} className="mt-3" />}

      {!compact && (
        <div className="mt-4">
          <ProbabilityBar outcomes={outcomes} />
        </div>
      )}

      {analysis && (
        <div className="mt-5 space-y-2 border-t border-line pt-4">
          <p className="text-[15px] leading-[1.75] text-fg">{analysis.insight}</p>
          {!compact && (
            <>
              <p className="text-[13.5px] leading-[1.75]">
                <span className="font-medium text-fg">信号 · </span>
                <span className="text-muted">{analysis.signal}</span>
              </p>
              {analysis.trade && (
                <p className="text-[13.5px] leading-[1.75]">
                  <span className="font-medium text-fg">交易视角 · </span>
                  <span className="text-muted">{analysis.trade}</span>
                </p>
              )}
              <p className="text-[12.5px] leading-[1.7] text-faint">
                可信度 · {analysis.risk}
              </p>
            </>
          )}
        </div>
      )}

      <div className="tnum mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-faint">
        <span title="24小时成交量">24h {formatVolume(volume24hr)}</span>
        {surge >= 2 && <span title="相对自身近7日日均放量倍数">放量 {surge.toFixed(1)}x</span>}
        <span title="流动性（市场可信度）">流动性 {LIQ_LABEL[liq]}</span>
        {spreadPt && <span title="盘口最优买卖价差">价差 {spreadPt}pt</span>}
        <span title="解析截止">截止 {endDate ? endDate.slice(0, 10) : "—"}</span>
        <div className="ml-auto flex items-center gap-4">
          <CopyBriefButton text={shareText} label="复制引用" compact />
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
          >
            Polymarket ↗
          </a>
        </div>
      </div>
    </article>
  );
}
