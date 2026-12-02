"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CATEGORIES, type Category, type TrackedMarketSummary } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { CategoryChip } from "./CategoryChip";
import { InlineSparkline } from "./Sparkline";
import { formatMove, formatPct, formatVolume } from "@/lib/format";
import { formatOutcomeLabel } from "@/lib/bilingual";

type SortKey = "latest" | "move" | "appearances" | "range" | "liquidity";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "latest", label: "最新上榜" },
  { key: "move", label: "24h异动" },
  { key: "appearances", label: "追踪期数" },
  { key: "range", label: "历史波幅" },
  { key: "liquidity", label: "流动性" },
];

export function MarketsDirectory({ markets }: { markets: TrackedMarketSummary[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [sortBy, setSortBy] = useState<SortKey>("latest");

  const catCounts = useMemo(() => {
    const m = new Map<Category, number>();
    for (const item of markets) {
      m.set(item.category, (m.get(item.category) ?? 0) + 1);
    }
    return m;
  }, [markets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = markets.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.zhTitle?.toLowerCase().includes(q) ?? false) ||
        m.slug.toLowerCase().includes(q) ||
        m.leadOption.toLowerCase().includes(q) ||
        (m.insight?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...base].sort((a, b) => {
      switch (sortBy) {
        case "move":
          return Math.abs(b.move24h ?? 0) - Math.abs(a.move24h ?? 0);
        case "appearances":
          return b.appearances - a.appearances || (a.latestDate < b.latestDate ? 1 : -1);
        case "range":
          return b.rangePt - a.rangePt || b.appearances - a.appearances;
        case "liquidity":
          return b.liquidity - a.liquidity;
        case "latest":
        default:
          if (a.latestDate !== b.latestDate) return a.latestDate < b.latestDate ? 1 : -1;
          return Math.abs(b.move24h ?? 0) - Math.abs(a.move24h ?? 0);
      }
    });
  }, [markets, query, category, sortBy]);

  return (
    <div className="mt-6">
      {/* Search + Sort bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索市场（如：美联储 / OpenAI / 降息 / tariff / BTC）…"
            aria-label="搜索追踪过的预测市场"
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14px] text-fg placeholder:text-faint focus:border-bull focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto text-[12px]">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setSortBy(opt.key)}
              className={`shrink-0 cursor-pointer rounded-lg border px-2.5 py-1.5 transition-colors ${
                sortBy === opt.key
                  ? "border-bull/40 bg-bull-dim font-medium text-bull"
                  : "border-line bg-surface text-muted hover:text-fg"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category tabs */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px]">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
            category === "all"
              ? "bg-surface-2 font-semibold text-fg"
              : "text-muted hover:text-fg"
          }`}
        >
          全部 <span className="tnum text-[11px] text-faint">{markets.length}</span>
        </button>
        {CATEGORIES.filter((c) => (catCounts.get(c) ?? 0) > 0).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              category === cat
                ? "bg-surface-2 font-semibold text-bull"
                : "text-muted hover:text-fg"
            }`}
          >
            {CATEGORY_META[cat].label}{" "}
            <span className="tnum text-[11px] text-faint">{catCounts.get(cat)}</span>
          </button>
        ))}
      </div>

      {/* Result count */}
      <p className="tnum mt-4 text-[12px] text-faint">
        共匹配 {filtered.length} 个已追踪世界事件市场
      </p>

      {/* Market list */}
      {filtered.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-surface p-6 text-center text-[14px] text-muted">
          没有匹配当前筛选条件的市场。
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
            className="ml-2 cursor-pointer text-bull underline underline-offset-4"
          >
            重置筛选
          </button>
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {filtered.map((m) => {
            const mv = formatMove(m.move24h);
            return (
              <li
                key={m.slug}
                className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-bull/35 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <CategoryChip category={m.category} />
                    <span className="tnum text-faint">最近上榜 {m.latestDate}</span>
                    {m.rangePt >= 3 && (
                      <span className="tnum rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">
                        波幅 {m.rangePt.toFixed(0)}pt
                      </span>
                    )}
                    {m.kalshiRef && (
                      <span className="tnum rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">
                        Kalshi {formatPct(m.kalshiRef.probability)}
                      </span>
                    )}
                  </div>
                  <InlineSparkline slug={m.slug} points={m.history} />
                </div>

                <h2 className="mt-2 text-[16px] font-semibold leading-snug text-fg">
                  <Link
                    href={`/market/${m.slug}`}
                    className="transition-colors hover:text-bull"
                  >
                    {m.zhTitle ?? m.title}
                  </Link>
                </h2>
                {m.zhTitle && (
                  <p className="mt-0.5 truncate text-[12px] text-faint">{m.title}</p>
                )}

                <div className="tnum mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12px] text-faint">
                  <span className="max-w-[14rem] truncate text-muted">
                    {formatOutcomeLabel(m.leadOption)}
                  </span>
                  <span className="text-lg font-bold text-bull">
                    {formatPct(m.leadProb)}
                  </span>
                  <span
                    className={
                      mv.dir === "up"
                        ? "text-bull"
                        : mv.dir === "down"
                          ? "text-bear"
                          : "text-faint"
                    }
                  >
                    {mv.text}
                  </span>
                  <span>流动性 {formatVolume(m.liquidity)}</span>
                  <span>累计 {formatVolume(m.volume)}</span>
                </div>

                {m.insight && (
                  <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted">
                    {m.insight}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
