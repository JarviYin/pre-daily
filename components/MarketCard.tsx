import Link from "next/link";
import type { DailyMarket, KalshiBenchmark, MarketHistoryPoint } from "@/lib/types";
import { liquidityTier } from "@/lib/types";
import { CategoryChip } from "./CategoryChip";
import { BadgeRow } from "./BadgeRow";
import { MoverChip } from "./MoverChip";
import { ProbabilityBar } from "./ProbabilityBar";
import { InlineSparkline } from "./Sparkline";
import { CopyBriefButton } from "./CopyBriefButton";
import { formatVolume, formatPct, formatMove } from "@/lib/format";
import { buildCardShareText, formatOutcomeLabel } from "@/lib/bilingual";

const LIQ_LABEL: Record<string, string> = { high: "高", medium: "中", low: "低" };

function KalshiInlinePill({ kalshi }: { kalshi: KalshiBenchmark }) {
  const diff =
    Math.abs(kalshi.spreadPt) < 0.5
      ? "一致"
      : kalshi.spreadPt > 0
        ? `Poly +${kalshi.spreadPt.toFixed(1)}pt`
        : `Kalshi +${Math.abs(kalshi.spreadPt).toFixed(1)}pt`;
  return (
    <a
      href={kalshi.url}
      target="_blank"
      rel="noopener noreferrer"
      className="tnum inline-flex items-center gap-1 border border-line px-1.5 py-0.5 text-[11px] text-muted transition-colors hover:border-fg hover:text-fg"
      title={`Kalshi 合规盘口同题赔率（${kalshi.marketTicker}）`}
    >
      <span>Kalshi {formatPct(kalshi.probability)}</span>
      <span className="text-faint">({diff})</span>
    </a>
  );
}

export function MarketCard({
  market,
  date,
  rankLabel,
  maxHeat,
  compact = false,
  history,
  zhTitle,
}: {
  market: DailyMarket;
  date?: string;
  rankLabel: number;
  maxHeat: number;
  compact?: boolean;
  history?: MarketHistoryPoint[];
  zhTitle?: string;
}) {
  const {
    slug,
    title,
    category,
    outcomes,
    leadingChange,
    volume,
    volume24hr,
    surge,
    liquidity,
    heatScore,
    badges,
    sourceUrl,
    analysis,
    endDate,
  } = market;
  const leader = outcomes[0];
  const liq = liquidityTier(liquidity);
  const heft = maxHeat > 0 ? Math.max(heatScore / maxHeat, 0.04) : 0;

  const move7d =
    leader?.change7d != null && Math.abs(leader.change7d) >= 0.01
      ? formatMove(leader.change7d)
      : null;
  const spreadPt = leader?.spread != null ? (leader.spread * 100).toFixed(1) : null;
  const displayHeadline = zhTitle || analysis?.zhTitle || null;
  const shareText = buildCardShareText(market, date ?? "", undefined, displayHeadline);

  return (
    <article className="relative border-b border-line py-6 first:pt-2">
      {/* Subtle 1.5px top heat indicator */}
      <div
        className="absolute left-0 top-0 h-[1.5px] bg-bull/45"
        style={{ width: `${heft * 100}%` }}
        aria-hidden
      />

      {/* Meta row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="tnum text-[12px] font-medium text-faint">
            {String(rankLabel).padStart(2, "0")}
          </span>
          <CategoryChip category={category} />
        </div>
        <div className="tnum flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-faint">
          <span title="累计成交量">成交 {formatVolume(volume)}</span>
          <span title="24小时成交量">24h {formatVolume(volume24hr)}</span>
          {surge >= 2 && (
            <span className="text-bull" title="相对自身近7日日均放量倍数">
              放量 {surge.toFixed(1)}x
            </span>
          )}
          <span title="流动性（市场可信度）">流动性 {LIQ_LABEL[liq]}</span>
          {spreadPt && <span title="盘口买卖价差">价差 {spreadPt}pt</span>}
        </div>
      </div>

      {/* Title (links to longitudinal market dossier) */}
      <h3 className="mt-2.5 text-[16.5px] font-semibold leading-[1.5] tracking-[-0.01em] text-fg sm:text-[18px]">
        <Link
          href={`/market/${slug}`}
          className="transition-colors hover:text-bull"
        >
          {displayHeadline ?? title}
        </Link>
      </h3>
      {displayHeadline && (
        <p className="mt-0.5 text-[12px] leading-snug text-faint">{title}</p>
      )}

      {!compact && <BadgeRow badges={badges} className="mt-2.5" />}

      {/* Probability readout + inline sparkline */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="min-w-0 truncate text-[13.5px] text-muted">
            {formatOutcomeLabel(leader.option)}
          </span>
          <span className="tnum text-[24px] font-semibold leading-none tracking-tight text-bull">
            {formatPct(leader.probability)}
          </span>
          <MoverChip change={leadingChange} />
          {move7d && (
            <span className="tnum text-[11.5px] text-faint" title="领先项近 7 日累计概率变动">
              7日 {move7d.text}
            </span>
          )}
          {analysis?.kalshiRef && <KalshiInlinePill kalshi={analysis.kalshiRef} />}
        </div>
        <InlineSparkline
          slug={slug}
          points={history?.map((h) => ({ date: h.date, prob: h.leadProb }))}
        />
      </div>

      {/* Distribution */}
      {!compact && (
        <div className="mt-3.5">
          <ProbabilityBar outcomes={outcomes} />
        </div>
      )}

      {/* Real LLM analysis */}
      {analysis && (
        <div className="mt-4 space-y-1.5">
          <p className="text-[14.5px] leading-[1.75] text-fg">{analysis.insight}</p>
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
              <p className="text-[12px] leading-[1.7] text-faint">
                可信度 · {analysis.risk}
              </p>
            </>
          )}
        </div>
      )}

      {/* Row footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-faint">
        <span className="tnum">截止 {endDate ? endDate.slice(0, 10) : "—"}</span>
        <div className="flex items-center gap-4">
          <CopyBriefButton text={shareText} label="复制引用" compact />
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
          >
            Polymarket 原盘口 ↗
          </a>
        </div>
      </div>
    </article>
  );
}
