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
      className="tnum inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-bull/40 hover:text-fg"
      title={`美国合规交易所 Kalshi 同题定价（${kalshi.marketTicker}）`}
    >
      <span className="font-medium text-fg">Kalshi</span>
      <span className="font-semibold text-bull">{formatPct(kalshi.probability)}</span>
      <span className="text-faint">· {diffLabel}</span>
    </a>
  );
}

/**
 * The day's headline: the single biggest 24h probability swing. Shows the
 * moved outcome's before→after so the change is the hero, not the level.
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
  const move7d = lead?.change7d != null && Math.abs(lead.change7d) >= 0.01 ? formatMove(lead.change7d) : null;
  const spreadPt = lead?.spread != null ? (lead.spread * 100).toFixed(1) : null;
  const displayHeadline = zhTitle || analysis?.zhTitle || null;
  const shareText = buildCardShareText(market, date ?? "", undefined, displayHeadline);

  return (
    <article className="relative overflow-hidden rounded-2xl border border-bull/30 bg-gradient-to-b from-bull-dim to-surface">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-bull">
              <span aria-hidden>⚡</span> 今日最大异动
            </span>
            <CategoryChip category={category} />
          </div>
          <InlineSparkline
            slug={slug}
            points={history?.map((h) => ({ date: h.date, prob: h.leadProb }))}
          />
        </div>

        <h2 className="mt-3 text-[19px] font-semibold leading-snug text-fg sm:text-[22px]">
          <Link
            href={`/market/${slug}`}
            className="transition-colors hover:text-bull"
          >
            {displayHeadline ?? title}
          </Link>
        </h2>
        {displayHeadline && (
          <p className="mt-1 text-[12px] leading-snug text-faint">
            {title}
          </p>
        )}

        {/* The move IS the headline: outcome + before → after + delta. */}
        <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
          <span className="min-w-0 truncate text-sm text-muted">
            {formatOutcomeLabel(moved?.option ?? "—")}
          </span>
          {before != null && (
            <span className="tnum text-base text-faint">
              {formatPct(before)} <span className="text-faint">→</span>
            </span>
          )}
          <span className="tnum text-4xl font-bold leading-none text-bull">
            {formatPct(after)}
          </span>
          <span
            className="tnum text-sm font-semibold"
            style={{ color: moveColor }}
            title="今日最大异动选项过去 24 小时的概率变动"
          >
            {move.text}
          </span>
          {move7d && (
            <span
              className="tnum rounded border border-line bg-surface px-1.5 py-0.5 text-[11px] text-muted"
              title="领先选项近 7 日累计变动"
            >
              7d {move7d.text}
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
          <div className="mt-4 space-y-1.5 border-t border-line pt-3">
            <p className="text-[15px] leading-relaxed text-fg">{analysis.insight}</p>
            {!compact && (
              <>
                <p className="text-[13px] leading-relaxed">
                  <span className="font-medium text-bull">信号 </span>
                  <span className="text-muted">{analysis.signal}</span>
                </p>
                {analysis.trade && (
                  <p className="text-[13px] leading-relaxed">
                    <span className="font-medium text-bull">交易视角 </span>
                    <span className="text-muted">{analysis.trade}</span>
                  </p>
                )}
                <p className="text-[12px] leading-relaxed text-faint">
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
          <div className="ml-auto flex items-center gap-3">
            <CopyBriefButton text={shareText} label="复制引用" compact />
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted transition-colors hover:text-bull"
            >
              Polymarket ↗
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
