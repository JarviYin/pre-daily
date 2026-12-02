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
    <div id="edition-markets" className="mt-10">
      {/* Clean hairline filter & density strip */}
      {allMarkets.length > 1 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-1"
            role="tablist"
            aria-label="按赛道筛选本期市场"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCat === "all"}
              onClick={() => setActiveCat("all")}
              className={`cursor-pointer py-1 text-[12.5px] transition-colors ${
                activeCat === "all"
                  ? "border-b-[1.5px] border-fg font-semibold text-fg"
                  : "text-muted hover:text-fg"
              }`}
            >
              全部 <span className="tnum text-[11px] text-faint">{allMarkets.length}</span>
            </button>
            {availableCats.map(([cat, cnt]) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCat === cat}
                onClick={() => setActiveCat(cat)}
                className={`cursor-pointer py-1 text-[12.5px] transition-colors ${
                  activeCat === cat
                    ? "border-b-[1.5px] border-fg font-semibold text-fg"
                    : "text-muted hover:text-fg"
                }`}
              >
                {CATEGORY_META[cat].label}{" "}
                <span className="tnum text-[11px] text-faint">{cnt}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCompactMode((v) => !v)}
            className="cursor-pointer border border-line px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-fg hover:text-fg"
            title="切换紧凑速览或完整深度卡片"
          >
            {compactMode ? "展开深度解读" : "30秒速览模式"}
          </button>
        </div>
      )}

      {/* Filtered view */}
      {filteredList ? (
        <section>
          <h2 className="section-rule">
            {CATEGORY_META[activeCat as Category].label}赛道 · 本期入选（{filteredList.length}）
          </h2>
          <div className="mt-2">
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

          {heatList.length > 0 && (
            <section id="section-heat" className="mt-10">
              <h2 className="section-rule">今日热度榜</h2>
              <div className="mt-2">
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
                  className="mt-4 flex w-full cursor-pointer items-center justify-center border border-line py-2.5 text-[13px] font-medium text-muted transition-colors hover:border-fg hover:text-fg"
                >
                  {showAllHeat
                    ? "收起热度榜 ↑"
                    : `展开其余 ${heatList.length - HEAT_PREVIEW} 个市场 ↓`}
                </button>
              )}
            </section>
          )}

          {anchors.length > 0 && (
            <section id="section-anchors" className="mt-10">
              <h2 className="section-rule">持续高热 · 背景参照</h2>
              <div className="mt-2">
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

          {legacy.length > 0 && (
            <section className="mt-10">
              <h2 className="section-rule">市场解读</h2>
              <div className="mt-2">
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
