import Link from "next/link";
import { CategoryChip } from "@/components/CategoryChip";
import { NewsFilterBar, type NewsFilterEntry } from "@/components/NewsFilterBar";
import { SiteNav } from "@/components/SiteNav";
import { InlineSparkline } from "@/components/Sparkline";
import { formatOutcomeLabel } from "@/lib/bilingual";
import { formatCnDate } from "@/lib/date";
import { formatMove, formatPct, formatVolume } from "@/lib/format";
import type {
  MarketHistoryPoint,
  NewsAssetScope,
  NewsItem,
  PlatformQuote,
  PredictionPlatform,
} from "@/lib/types";

const MAX_V2_ITEMS = 5;
const MAX_TICKER_CHIPS = 4;

const PLATFORM_HEADER_LABEL: Record<PredictionPlatform, string> = {
  polymarket: "Polymarket",
  kalshi: "Kalshi",
  manifold: "Manifold (模拟盘)",
};

const ASSET_SCOPE_LABEL: Record<NewsAssetScope, string> = {
  us_equities: "美股",
  crypto: "Crypto",
  both: "美股 × Crypto",
};

export type NewsViewProps = {
  date: string;
  items: NewsItem[];
  generatedAt?: string;
  badge?: string;
  footnote?: string;
  marketHistories?: Map<string, MarketHistoryPoint[]>;
  schemaVersion?: 2;
  platforms?: PredictionPlatform[];
  marketDeskLead?: string;
};

/**
 * Only link to internal `/market/[slug]` when the item is backed by an
 * `issue_items` dossier row (prevents 404s on standalone Kalshi/Manifold items).
 */
function hasInternalDossier(item: NewsItem): boolean {
  return (
    item.hasDossier === true ||
    (item.hasDossier === undefined &&
      (!item.primaryPlatform || item.primaryPlatform === "polymarket"))
  );
}

function safeHttpsUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function formatValidEndDate(endDate?: string | null): string | null {
  if (!endDate) return null;
  const trimmed = endDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null;
  const ts = Date.parse(trimmed);
  if (Number.isNaN(ts)) return null;
  return trimmed.slice(0, 10);
}

function formatProbExact(p: number): string {
  if (!Number.isFinite(p)) return "—";
  const clamped = Math.min(Math.max(p, 0), 1);
  const pct = clamped * 100;
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return `${pct.toFixed(1)}%`;
}

function formatDeltaPt(
  delta: number | null | undefined
): { text: string; dir: "up" | "down" | "flat" } | null {
  if (delta == null || !Number.isFinite(delta)) return null;
  const pts = delta * 100;
  if (Math.abs(pts) < 0.05) return { text: "0.0pt", dir: "flat" };
  return {
    text: `${pts > 0 ? "+" : "-"}${Math.abs(pts).toFixed(1)}pt`,
    dir: pts > 0 ? "up" : "down",
  };
}

function isPlayMoneyQuote(q: PlatformQuote): boolean {
  return Boolean(q.isPlayMoney) || q.platform === "manifold";
}

function buildQuoteMetrics(q: PlatformQuote): string[] {
  const parts: string[] = [];
  if (isPlayMoneyQuote(q)) {
    if (
      typeof q.bettorCount === "number" &&
      Number.isFinite(q.bettorCount) &&
      q.bettorCount > 0
    ) {
      parts.push(
        `${Math.round(q.bettorCount).toLocaleString("en-US")} 人参与 · MANA`
      );
    } else {
      parts.push("模拟盘 · MANA");
    }
    return parts;
  }
  if (
    typeof q.volume24hr === "number" &&
    Number.isFinite(q.volume24hr) &&
    q.volume24hr > 0
  ) {
    parts.push(`24h ${formatVolume(q.volume24hr)}`);
  }
  if (
    typeof q.liquidity === "number" &&
    Number.isFinite(q.liquidity) &&
    q.liquidity > 0
  ) {
    parts.push(`流动性 ${formatVolume(q.liquidity)}`);
  }
  if (
    typeof q.openInterest === "number" &&
    Number.isFinite(q.openInterest) &&
    q.openInterest > 0
  ) {
    parts.push(`OI ${formatVolume(q.openInterest)}`);
  }
  return parts;
}

function collectActivePlatforms(
  platforms: PredictionPlatform[] | undefined,
  renderedItems: NewsItem[]
): PredictionPlatform[] {
  if (renderedItems.length === 0) return [];
  const itemPlatforms = new Set<PredictionPlatform>();
  const itemOrder: PredictionPlatform[] = [];
  const recordItemPlatform = (p?: PredictionPlatform) => {
    if (!p || itemPlatforms.has(p)) return;
    itemPlatforms.add(p);
    itemOrder.push(p);
  };
  for (const item of renderedItems) {
    for (const q of item.quotes ?? []) recordItemPlatform(q.platform);
    if (item.primaryPlatform) recordItemPlatform(item.primaryPlatform);
  }
  if (itemOrder.length > 0) {
    const out: PredictionPlatform[] = [];
    const seen = new Set<PredictionPlatform>();
    for (const p of platforms ?? []) {
      if (itemPlatforms.has(p) && !seen.has(p)) {
        seen.add(p);
        out.push(p);
      }
    }
    for (const p of itemOrder) {
      if (!seen.has(p)) {
        seen.add(p);
        out.push(p);
      }
    }
    return out;
  }
  const out: PredictionPlatform[] = [];
  const seen = new Set<PredictionPlatform>();
  for (const p of platforms ?? []) {
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  return out;
}

function PlatformBadge({ quote }: { quote: PlatformQuote }) {
  if (isPlayMoneyQuote(quote)) {
    return (
      <span className="inline-flex shrink-0 items-center border border-dashed border-warn/50 bg-surface px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-none text-warn">
        Manifold · 模拟盘
      </span>
    );
  }
  if (quote.platform === "kalshi") {
    return (
      <span className="inline-flex shrink-0 items-center border border-fg/25 bg-surface px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-none text-fg">
        Kalshi
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center border border-bull/35 bg-bull-dim px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-none text-bull">
      Polymarket
    </span>
  );
}

function MultiPlatformQuoteBox({
  item,
  history,
}: {
  item: NewsItem;
  history?: MarketHistoryPoint[];
}) {
  const quotes = item.quotes ?? [];
  const showSparkline =
    hasInternalDossier(item) && Boolean(history && history.length >= 2);
  const sparkPoints = showSparkline
    ? history!.map((h) => ({ date: h.date, prob: h.leadProb }))
    : undefined;

  if (quotes.length > 0) {
    const hasSpread =
      item.crossPlatformSpreadPt != null &&
      Number.isFinite(item.crossPlatformSpreadPt);
    const absSpread = hasSpread ? Math.abs(item.crossPlatformSpreadPt!) : 0;
    const isWideSpread = hasSpread && absSpread >= 5;
    const showSubBar = hasSpread || showSparkline;

    return (
      <div className="mt-4 border border-line bg-surface-2/50">
        {quotes.length >= 2 && (
          <div className="flex items-center justify-between gap-2 border-b border-line bg-surface/50 px-3.5 py-1.5 text-[11px] text-faint">
            <span className="font-medium tracking-[0.04em] text-muted">
              多平台实时定价对照
            </span>
            <span className="tnum">{quotes.length} 个平台</span>
          </div>
        )}

        <div className="divide-y divide-line">
          {quotes.map((quote, idx) => {
            const delta = formatDeltaPt(quote.move24h);
            const deltaColor =
              delta?.dir === "up"
                ? "text-bull"
                : delta?.dir === "down"
                  ? "text-bear"
                  : "text-faint";
            const metrics = buildQuoteMetrics(quote);
            const safeUrl = safeHttpsUrl(quote.url);
            const optionLabel = formatOutcomeLabel(quote.option);

            return (
              <div
                key={`${quote.platform}-${quote.marketId}-${idx}`}
                className="px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <div className="flex min-w-0 max-w-full items-center gap-2">
                    <PlatformBadge quote={quote} />
                    <span
                      className="min-w-0 truncate text-[12.5px] text-muted"
                      title={quote.title || optionLabel}
                    >
                      {optionLabel}
                    </span>
                  </div>
                  <div className="tnum ml-auto flex shrink-0 items-baseline gap-2">
                    <span
                      className={
                        idx === 0
                          ? "text-[17px] font-semibold tracking-tight text-bull"
                          : "text-[15.5px] font-semibold tracking-tight text-fg"
                      }
                    >
                      {formatProbExact(quote.probability)}
                    </span>
                    {delta && (
                      <span className={`text-[12px] font-medium ${deltaColor}`}>
                        {delta.text}
                      </span>
                    )}
                  </div>
                </div>

                {(metrics.length > 0 || safeUrl) && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-faint">
                    <div className="tnum flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      {metrics.map((metric) => (
                        <span key={metric}>{metric}</span>
                      ))}
                    </div>
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-auto shrink-0 text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
                      >
                        原盘口 ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {showSubBar && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface/60 px-3.5 py-2 text-[11.5px]">
            {hasSpread ? (
              <span
                className={`tnum inline-flex items-center gap-1.5 ${
                  isWideSpread ? "font-medium text-warn" : "text-muted"
                }`}
              >
                <span>跨平台分歧 {absSpread.toFixed(1)}pt</span>
                {isWideSpread && (
                  <span className="border border-warn/45 bg-warn/10 px-1 py-0.5 text-[10px] leading-none text-warn">
                    显著分歧
                  </span>
                )}
              </span>
            ) : (
              <span className="text-faint">历史定价轨迹</span>
            )}
            {showSparkline && sparkPoints && (
              <InlineSparkline slug={item.slug} points={sparkPoints} />
            )}
          </div>
        )}
      </div>
    );
  }

  // Legacy v1 single-row quote strip (zero `$0` artifacts)
  const move = formatMove(item.move24h);
  const moveColor =
    move.dir === "up"
      ? "text-bull"
      : move.dir === "down"
        ? "text-bear"
        : "text-faint";
  const legacyMetrics: string[] = [];
  if (Number.isFinite(item.volume24hr) && item.volume24hr > 0) {
    legacyMetrics.push(`24h ${formatVolume(item.volume24hr)}`);
  }
  if (Number.isFinite(item.liquidity) && item.liquidity > 0) {
    legacyMetrics.push(`流动性 ${formatVolume(item.liquidity)}`);
  }
  const safeSource = safeHttpsUrl(item.sourceUrl);

  return (
    <div className="mt-4 border border-line bg-surface-2/50 px-3.5 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 max-w-full truncate text-[12.5px] text-muted">
          {formatOutcomeLabel(item.leadOption)}
        </span>
        <div className="tnum ml-auto flex shrink-0 items-baseline gap-2">
          <span className="text-[17px] font-semibold tracking-tight text-bull">
            {formatPct(item.leadProb)}
          </span>
          <span className={`text-[12px] ${moveColor}`}>{move.text}</span>
        </div>
      </div>

      {(legacyMetrics.length > 0 || showSparkline || safeSource) && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-faint">
          <div className="tnum flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {legacyMetrics.map((metric) => (
              <span key={metric}>{metric}</span>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
            {showSparkline && sparkPoints && (
              <InlineSparkline slug={item.slug} points={sparkPoints} />
            )}
            {safeSource && (
              <a
                href={safeSource}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
              >
                原盘口 ↗
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NewsItemContent({
  item,
  rank,
  isLead,
  isV2,
  history,
}: {
  item: NewsItem;
  rank: number;
  isLead: boolean;
  isV2: boolean;
  history?: MarketHistoryPoint[];
}) {
  const indexLabel = String(rank).padStart(2, "0");
  const canLinkInternal = hasInternalDossier(item);
  const safeExternalUrl = safeHttpsUrl(item.sourceUrl);
  const tickers = (item.affectedAssets ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, MAX_TICKER_CHIPS);
  const validEndDate = formatValidEndDate(item.endDate);
  const hasTransmission =
    item.relevance === "indirect" && Boolean(item.transmission?.trim());
  const hasTakeaway = Boolean(item.tradingTakeaway?.trim());

  const headlineClass = isLead
    ? "font-editorial mt-3 break-words text-[21px] font-semibold leading-[1.42] tracking-[-0.015em] text-fg sm:text-[25px]"
    : "font-editorial mt-2.5 break-words text-[17.5px] font-semibold leading-[1.48] tracking-[-0.01em] text-fg sm:text-[18.5px]";

  const headlineLink = canLinkInternal ? (
    <Link
      href={`/market/${item.slug}`}
      className="transition-colors hover:text-bull"
    >
      {item.title}
    </Link>
  ) : safeExternalUrl ? (
    <a
      href={safeExternalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="transition-colors hover:text-bull"
    >
      {item.title}
      <span
        className="ml-1 inline-block font-sans text-[0.76em] font-normal text-faint"
        aria-hidden
      >
        ↗
      </span>
    </a>
  ) : (
    item.title
  );

  return (
    <>
      {/* Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {isLead ? (
            <span className="tnum inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.08em] text-bull">
              <span>{indexLabel}</span>
              <span className="font-sans tracking-[0.06em]">
                {isV2 ? "头条" : "今日头条"}
              </span>
            </span>
          ) : (
            <span className="tnum mr-0.5 text-[12px] font-semibold text-faint">
              {indexLabel}
            </span>
          )}

          {item.relevance === "direct" && (
            <span className="border border-bull/40 bg-bull-dim px-1.5 py-0.5 text-[11px] font-medium leading-none text-bull">
              直接相关
            </span>
          )}
          {item.relevance === "indirect" && (
            <span className="border border-warn/45 bg-warn/10 px-1.5 py-0.5 text-[11px] font-medium leading-none text-warn">
              间接传导
            </span>
          )}

          {item.assetScope && (
            <span className="border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium leading-none text-fg">
              {ASSET_SCOPE_LABEL[item.assetScope]}
            </span>
          )}

          {tickers.map((ticker) => (
            <span
              key={ticker}
              className="tnum border border-line/80 px-1.5 py-0.5 text-[10.5px] font-medium leading-none tracking-wide text-muted"
            >
              {ticker}
            </span>
          ))}
        </div>

        <CategoryChip category={item.category} />
      </div>

      {/* Headline */}
      {isLead ? (
        <h2 className={headlineClass}>{headlineLink}</h2>
      ) : (
        <h3 className={headlineClass}>{headlineLink}</h3>
      )}

      {/* Event Narrative */}
      <p className="mt-3 break-words text-[14.5px] leading-[1.72] text-fg">
        {item.story}
      </p>

      {/* Multi-Platform Quote Comparison Table / Legacy Strip */}
      <MultiPlatformQuoteBox item={item} history={history} />

      {/* Transmission Path (indirect items) */}
      {hasTransmission && (
        <div className="mt-4 border-l-2 border-warn/70 pl-3">
          <p className="text-[11.5px] font-semibold tracking-[0.06em] text-warn">
            传导路径
          </p>
          <p className="mt-0.5 break-words text-[13.5px] leading-[1.7] text-fg">
            {item.transmission}
          </p>
        </div>
      )}

      {/* Market Significance & Trader Read */}
      <div className="mt-3.5 space-y-2.5">
        <p className="break-words text-[13.5px] leading-[1.72]">
          <span className="font-semibold text-fg">
            {isV2 ? "市场含义" : "为什么重要"}
          </span>
          <span className="mx-1.5 text-faint">·</span>
          <span className="text-muted">{item.significance}</span>
        </p>

        {hasTakeaway && (
          <div className="border-l-2 border-bull/60 pl-3">
            <p className="break-words text-[13.5px] leading-[1.72]">
              <span className="font-semibold text-bull">交易视角</span>
              <span className="mx-1.5 text-faint">·</span>
              <span className="text-fg">{item.tradingTakeaway}</span>
            </p>
          </div>
        )}
      </div>

      {/* Footer: Confidence + Deadline */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[12px] text-faint">
        <span className="min-w-0 break-words">可信度 · {item.confidence}</span>
        {validEndDate && (
          <span className="tnum shrink-0 border border-line px-1.5 py-0.5 text-[11px] leading-none text-muted">
            截止 {validEndDate}
          </span>
        )}
      </div>
    </>
  );
}

export function NewsView({
  date,
  items,
  generatedAt,
  badge,
  footnote,
  marketHistories,
  schemaVersion,
  platforms,
  marketDeskLead,
}: NewsViewProps) {
  const isV2 = schemaVersion === 2;
  const displayItems = isV2 ? items.slice(0, MAX_V2_ITEMS) : items;
  const activePlatforms = collectActivePlatforms(platforms, displayItems);
  const directCount = displayItems.filter(
    (it) => it.relevance === "direct"
  ).length;
  const indirectCount = displayItems.filter(
    (it) => it.relevance === "indirect"
  ).length;
  const crossPlatformCount = displayItems.filter(
    (it) => (it.quotes?.length ?? 0) >= 2
  ).length;
  const hasRelevanceCounts = directCount > 0 || indirectCount > 0;
  const deskLead = marketDeskLead?.trim() || "";

  const distinctScopes = new Set(
    displayItems
      .map((it) => it.assetScope)
      .filter((s): s is NewsAssetScope => Boolean(s))
  );
  const needsClientFilter =
    isV2 &&
    displayItems.length > 1 &&
    (distinctScopes.size >= 2 || (directCount > 0 && indirectCount > 0));

  const sectionLabel = isV2 ? "更多重点关注" : "今日要闻";

  const entries: NewsFilterEntry[] = displayItems.map((item, idx) => ({
    key: `${item.slug}-${idx}`,
    rank: idx + 1,
    assetScope: item.assetScope,
    relevance: item.relevance,
    node: (
      <NewsItemContent
        item={item}
        rank={idx + 1}
        isLead={idx === 0}
        isV2={isV2}
        history={marketHistories?.get(item.slug)}
      />
    ),
  }));

  const [leadEntry, ...restEntries] = entries;

  return (
    <div className="mx-auto w-full max-w-[680px] px-5 pb-16 sm:px-8">
      <header className="pt-10 sm:pt-14">
        <div className="flex items-center justify-center gap-2.5">
          <Link
            href="/"
            className="font-mono text-[22px] font-semibold tracking-[0.22em] text-fg sm:text-[26px]"
          >
            PREDICTION<span className="text-bull"> · </span>DAILY
          </Link>
          {badge && (
            <span className="border border-warn/50 px-1.5 py-0.5 text-[11px] font-medium text-warn">
              {badge}
            </span>
          )}
        </div>

        <p className="mt-2.5 text-center text-[14px] text-muted">
          {formatCnDate(date)} · {isV2 ? "美股 & Crypto 交易快报" : "全球大事要闻"}
        </p>

        {isV2 ? (
          <p className="mt-1 text-center text-[12.5px] text-faint">
            {activePlatforms.length > 0
              ? activePlatforms.map((p) => PLATFORM_HEADER_LABEL[p]).join(" · ")
              : "多平台预测市场真实盘口定价"}
          </p>
        ) : (
          <p className="mt-1 text-center text-[12.5px] text-faint">
            基于 Polymarket 真实市场数据，用真金白银的定价改写今日世界要闻
          </p>
        )}

        <SiteNav active="news" date={date} />

        {/* v2 Executive Desk Strip */}
        {isV2 && (
          <div className="mt-5 border-b border-line pb-4">
            <div className="tnum flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12px] text-muted">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  精选{" "}
                  <strong className="font-semibold text-fg">
                    {displayItems.length}
                  </strong>{" "}
                  条（上限 5 条）
                </span>
                {hasRelevanceCounts && (
                  <>
                    <span className="text-faint" aria-hidden>
                      ·
                    </span>
                    <span>
                      直接相关{" "}
                      <strong className="font-semibold text-bull">
                        {directCount}
                      </strong>
                    </span>
                    <span className="text-faint" aria-hidden>
                      ·
                    </span>
                    <span>
                      间接传导{" "}
                      <strong className="font-semibold text-warn">
                        {indirectCount}
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {crossPlatformCount > 0 ? (
                <span className="border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] leading-none text-muted">
                  跨平台对照 {crossPlatformCount} 条
                </span>
              ) : activePlatforms.length > 1 ? (
                <span className="border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] leading-none text-muted">
                  覆盖 {activePlatforms.length} 个平台
                </span>
              ) : null}
            </div>

            {deskLead && (
              <div className="mt-3.5 border-l-2 border-bull pl-3.5">
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-bull">
                  DESK LEAD · 今日盘面主线
                </p>
                <p className="mt-1 break-words text-[14px] leading-relaxed text-fg">
                  {deskLead}
                </p>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main News Feed (interactive client filtering only when v2 has multiple facets) */}
      {displayItems.length === 0 ? (
        <div className="mt-8 border-y border-line py-10 text-center text-[13.5px] text-muted">
          本期暂无符合筛选标准的快报条目。
        </div>
      ) : needsClientFilter ? (
        <NewsFilterBar entries={entries} sectionLabel={sectionLabel} />
      ) : (
        <>
          {leadEntry && (
            <article className="mt-8 border-y border-line border-t-2 border-t-bull py-6">
              {leadEntry.node}
            </article>
          )}

          {restEntries.length > 0 && (
            <section className="mt-10">
              <h2 className="section-rule">{sectionLabel}</h2>
              <div className="mt-2 divide-y divide-line border-b border-line">
                {restEntries.map((entry) => (
                  <article key={entry.key} className="py-6">
                    {entry.node}
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Methodology + Disclaimer */}
      <section className="mt-12 border-t border-line pt-5 text-[12px] leading-[1.8] text-faint">
        {isV2 ? (
          <>
            <p className="font-medium text-muted">
              美股 & Crypto 交易快报 · 编选说明
            </p>
            <p className="mt-1.5">
              ① 多平台数据源：动态聚合
              {activePlatforms.length > 0
                ? ` ${activePlatforms.map((p) => PLATFORM_HEADER_LABEL[p]).join("、")} `
                : "多平台预测市场"}
              公开盘口定价，真金白银盘口与模拟盘（MANA）明确分标，每条报价均附可核验原盘口链接。
              ② 聚焦与分级：围绕美股与 Crypto 交易决策筛选，区分「直接相关」与「间接传导」（附明确传导路径），每期硬上限
              5 条，宁缺毋滥。 ③ 零编造纪律：概率、24h
              变动、成交量、流动性、未平仓量与跨平台分歧全部由公开接口确定性注入，不虚构任何指标。
            </p>
          </>
        ) : (
          <>
            <p className="font-medium text-muted">新闻版 · 产品说明</p>
            <p className="mt-1.5">
              ① 数据源：Polymarket 公开市场数据（概率、24h变动、成交量、流动性）。②
              改写：LLM 把「市场在定价什么」改写成新闻叙述，标题必须含具体数字，绝不编造数据外的事件。
              ③ 选刊：新闻价值 = 事件的世界影响 × 市场确信度（量/流动性）×
              今日新鲜度（异动/放量/临近揭晓），与信号版共用同一条数据管线。
            </p>
          </>
        )}
        {footnote && <p className="mt-2">{footnote}</p>}
        {generatedAt && (
          <p className="tnum mt-2">
            内容生成于 {generatedAt} · 每日 08:00 随主刊自动更新
          </p>
        )}
        <p className="mt-2">以上为公开数据的信息解读，不构成投资建议。</p>
      </section>
    </div>
  );
}
