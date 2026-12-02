"use client";

import { useState } from "react";
import type { Category, DailyMarket, MarketHistoryPoint } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { HeroMover } from "./HeroMover";
import { MarketCard } from "./MarketCard";

const HEAT_PREVIEW = 3;

export function EditionMarketSection({
  date,
  hero,
  heatList,
  anchors,
  legacy,
  maxHeat,
  historiesRecord,
  zhTitleRecord,
}: {
  date: string;
  hero: DailyMarket | null;
  heatList: DailyMarket[];
  anchors: DailyMarket[];
  legacy: DailyMarket[];
  maxHeat: number;
  historiesRecord: Record<string, MarketHistoryPoint[]>;
  zhTitleRecord: Record<string, string>;
}) {
  const allMarkets = hero ? [hero, ...heatList, ...anchors] : legacy;
  const [activeCat, setActiveCat] = useState<Category | "all">("all");
  const [compactMode, setCompactMode] = useState(false);
  const [showAllHeat, setShowAllHeat] = useState(false);

  // Category counts for today's edition.
  const counts = new Map<Category, number>();
  for (const m of allMarkets) {
    counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
  }
  const availableCats = [...counts.entries()];

  const matchesCat = (m: DailyMarket) =>
    activeCat === "all" || m.category === activeCat;

  const filteredList =
    activeCat === "all" ? null : allMarkets.filter(matchesCat);

  const visibleHeat =
    showAllHeat || compactMode ? heatList : heatList.slice(0, HEAT_PREVIEW);

  return (
    <div id="edition-markets" className="mt-8">
      {/* Interactive filter & density toolbar */}
      {allMarkets.length > 1 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2">
          <div
            className="flex flex-wrap items-center gap-1"
            role="tablist"
            aria-label="按赛道筛选本期市场"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCat === "all"}
              onClick={() => setActiveCat("all")}
              className={`cursor-pointer rounded-md px-2 py-1 text-[12px] transition-colors ${
                activeCat === "all"
                  ? "bg-surface font-semibold text-bull shadow-xs"
                  : "text-muted hover:text-fg"
              }`}
            >
              全部 <span className="tnum text-[11px] opacity-75">{allMarkets.length}</span>
            </button>
            {availableCats.map(([cat, cnt]) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCat === cat}
                onClick={() => setActiveCat(cat)}
                className={`cursor-pointer rounded-md px-2 py-1 text-[12px] transition-colors ${
                  activeCat === cat
                    ? "bg-surface font-semibold text-bull shadow-xs"
                    : "text-muted hover:text-fg"
                }`}
              >
                {CATEGORY_META[cat].label}{" "}
                <span className="tnum text-[11px] opacity-75">{cnt}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCompactMode((v) => !v)}
            className="cursor-pointer rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-bull/40 hover:text-fg"
            title="切换紧凑速览或完整深度卡片"
          >
            {compactMode ? "📖 展开深度解读" : "⚡ 30秒速览模式"}
          </button>
        </div>
      )}

      {/* Filtered view when a specific category is selected */}
      {filteredList ? (
        <section>
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted">
            <span className="inline-block h-3 w-0.5 bg-bull" />
            {CATEGORY_META[activeCat as Category].label}赛道 · 本期入选（{filteredList.length}）
          </h2>
          <div className="mt-3 flex flex-col gap-4">
            {filteredList.map((m, idx) => (
              <MarketCard
                key={m.marketId}
                market={m}
                date={date}
                rankLabel={idx + 1}
                maxHeat={maxHeat}
                compact={compactMode}
                history={historiesRecord[m.slug]}
                zhTitle={zhTitleRecord[m.slug]}
              />
            ))}
          </div>
        </section>
      ) : (
        <>
          {/* Hero mover */}
          {hero && (
            <section id="section-hero">
              <HeroMover
                market={hero}
                date={date}
                compact={compactMode}
                history={historiesRecord[hero.slug]}
                zhTitle={zhTitleRecord[hero.slug]}
              />
            </section>
          )}

          {/* Heat list */}
          {heatList.length > 0 && (
            <section id="section-heat" className="mt-8">
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted">
                <span className="inline-block h-3 w-0.5 bg-bull" />
                🔥 今日热度榜
              </h2>
              <div className="mt-3 flex flex-col gap-4">
                {visibleHeat.map((m, i) => (
                  <MarketCard
                    key={m.marketId}
                    market={m}
                    date={date}
                    rankLabel={i + 1}
                    maxHeat={maxHeat}
                    compact={compactMode}
                    history={historiesRecord[m.slug]}
                    zhTitle={zhTitleRecord[m.slug]}
                  />
                ))}
              </div>
              {!compactMode && heatList.length > HEAT_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setShowAllHeat((s) => !s)}
                  aria-expanded={showAllHeat}
                  className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-surface py-2.5 text-[13px] font-medium text-muted transition-colors hover:border-bull/40 hover:text-bull"
                >
                  {showAllHeat
                    ? "收起热度榜 ↑"
                    : `展开其余 ${heatList.length - HEAT_PREVIEW} 个市场 ↓`}
                </button>
              )}
            </section>
          )}

          {/* Anchors */}
          {anchors.length > 0 && (
            <section id="section-anchors" className="mt-8">
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted">
                <span className="inline-block h-3 w-0.5 bg-bull" />
                🐋 持续高热 · 背景参照
              </h2>
              <div className="mt-3 flex flex-col gap-4">
                {anchors.map((m, i) => (
                  <MarketCard
                    key={m.marketId}
                    market={m}
                    date={date}
                    rankLabel={heatList.length + i + 1}
                    maxHeat={maxHeat}
                    compact={compactMode}
                    history={historiesRecord[m.slug]}
                    zhTitle={zhTitleRecord[m.slug]}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Pre-v2.1 legacy fallback */}
          {legacy.length > 0 && (
            <section className="mt-8">
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted">
                <span className="inline-block h-3 w-0.5 bg-bull" />
                市场解读
              </h2>
              <div className="mt-3 flex flex-col gap-4">
                {legacy.map((m, i) => (
                  <MarketCard
                    key={m.marketId}
                    market={m}
                    date={date}
                    rankLabel={i + 1}
                    maxHeat={maxHeat}
                    compact={compactMode}
                    history={historiesRecord[m.slug]}
                    zhTitle={zhTitleRecord[m.slug]}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
