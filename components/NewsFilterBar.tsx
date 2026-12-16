"use client";

import { useState, type ReactNode } from "react";
import type { NewsAssetScope, NewsRelevance } from "@/lib/types";

export type NewsFilterKey =
  | "all"
  | "us_equities"
  | "crypto"
  | "direct"
  | "indirect";

export type NewsFilterEntry = {
  key: string;
  rank: number; // 1-based original rank in the edition
  assetScope?: NewsAssetScope;
  relevance?: NewsRelevance;
  node: ReactNode;
};

type FilterOption = {
  key: NewsFilterKey;
  label: string;
  count: number;
  group: "all" | "scope" | "relevance";
};

function matchesFilter(entry: NewsFilterEntry, filter: NewsFilterKey): boolean {
  switch (filter) {
    case "all":
      return true;
    case "us_equities":
      return entry.assetScope === "us_equities" || entry.assetScope === "both";
    case "crypto":
      return entry.assetScope === "crypto" || entry.assetScope === "both";
    case "direct":
      return entry.relevance === "direct";
    case "indirect":
      return entry.relevance === "indirect";
  }
}

export function NewsFilterBar({
  entries,
  sectionLabel,
}: {
  entries: NewsFilterEntry[];
  sectionLabel: string;
}) {
  const [activeFilter, setActiveFilter] = useState<NewsFilterKey>("all");

  const usCount = entries.filter(
    (e) => e.assetScope === "us_equities" || e.assetScope === "both"
  ).length;
  const cryptoCount = entries.filter(
    (e) => e.assetScope === "crypto" || e.assetScope === "both"
  ).length;
  const distinctScopes = new Set(
    entries.map((e) => e.assetScope).filter((s): s is NewsAssetScope => Boolean(s))
  );
  const hasMultipleScopes = distinctScopes.size >= 2;

  const directCount = entries.filter((e) => e.relevance === "direct").length;
  const indirectCount = entries.filter((e) => e.relevance === "indirect").length;
  const hasMultipleRelevances = directCount > 0 && indirectCount > 0;

  const showFilterBar =
    entries.length > 1 && (hasMultipleScopes || hasMultipleRelevances);

  const scopeOptions: FilterOption[] = [];
  if (hasMultipleScopes) {
    if (usCount > 0) {
      scopeOptions.push({
        key: "us_equities",
        label: "美股",
        count: usCount,
        group: "scope",
      });
    }
    if (cryptoCount > 0) {
      scopeOptions.push({
        key: "crypto",
        label: "Crypto",
        count: cryptoCount,
        group: "scope",
      });
    }
  }

  const relevanceOptions: FilterOption[] = [];
  if (hasMultipleRelevances) {
    relevanceOptions.push(
      { key: "direct", label: "直接相关", count: directCount, group: "relevance" },
      { key: "indirect", label: "间接传导", count: indirectCount, group: "relevance" }
    );
  }

  const activeLabel =
    activeFilter === "us_equities"
      ? "美股"
      : activeFilter === "crypto"
        ? "Crypto"
        : activeFilter === "direct"
          ? "直接相关"
          : activeFilter === "indirect"
            ? "间接传导"
            : "全部";

  const filtered =
    activeFilter === "all"
      ? entries
      : entries.filter((e) => matchesFilter(e, activeFilter));

  const [lead, ...rest] = entries;

  const pillClass = (key: NewsFilterKey) => {
    const isActive = activeFilter === key;
    if (isActive) {
      if (key === "direct") {
        return "cursor-pointer border border-bull/60 bg-bull-dim px-2.5 py-1 text-[12px] font-medium text-bull transition-colors";
      }
      if (key === "indirect") {
        return "cursor-pointer border border-warn/60 bg-warn/10 px-2.5 py-1 text-[12px] font-medium text-warn transition-colors";
      }
      return "cursor-pointer border border-fg bg-surface-2 px-2.5 py-1 text-[12px] font-medium text-fg transition-colors";
    }
    return "cursor-pointer border border-line bg-transparent px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-fg/45 hover:text-fg";
  };

  return (
    <>
      {showFilterBar && (
        <div
          className="mt-5 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="按资产与传导层级筛选快报"
        >
          <button
            type="button"
            aria-pressed={activeFilter === "all"}
            onClick={() => setActiveFilter("all")}
            className={pillClass("all")}
          >
            全部{" "}
            <span className="tnum ml-0.5 text-[11px] opacity-75">
              {entries.length}
            </span>
          </button>

          {scopeOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={activeFilter === opt.key}
              onClick={() => setActiveFilter(opt.key)}
              className={pillClass(opt.key)}
            >
              {opt.label}{" "}
              <span className="tnum ml-0.5 text-[11px] opacity-75">
                {opt.count}
              </span>
            </button>
          ))}

          {scopeOptions.length > 0 && relevanceOptions.length > 0 && (
            <span
              className="mx-1 hidden h-3.5 w-px bg-line sm:inline-block"
              aria-hidden
            />
          )}

          {relevanceOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={activeFilter === opt.key}
              onClick={() => setActiveFilter(opt.key)}
              className={pillClass(opt.key)}
            >
              {opt.label}{" "}
              <span className="tnum ml-0.5 text-[11px] opacity-75">
                {opt.count}
              </span>
            </button>
          ))}
        </div>
      )}

      {activeFilter === "all" ? (
        <>
          {lead && (
            <article className="mt-6 border-y border-line border-t-2 border-t-bull py-6">
              {lead.node}
            </article>
          )}

          {rest.length > 0 && (
            <section className="mt-10">
              <h2 className="section-rule">{sectionLabel}</h2>
              <div className="mt-2 divide-y divide-line border-b border-line">
                {rest.map((entry) => (
                  <article key={entry.key} className="py-6">
                    {entry.node}
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5 text-[12px] text-faint">
            <span className="tnum">
              当前筛选：<strong className="font-medium text-fg">{activeLabel}</strong>{" "}
              · 共 {filtered.length} / {entries.length} 条
            </span>
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className="cursor-pointer text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
            >
              显示全部
            </button>
          </div>
          {filtered.length > 0 ? (
            <div className="divide-y divide-line border-b border-line">
              {filtered.map((entry) => (
                <article
                  key={entry.key}
                  className={
                    entry.rank === 1
                      ? "border-t-2 border-t-bull py-6"
                      : "py-6"
                  }
                >
                  {entry.node}
                </article>
              ))}
            </div>
          ) : (
            <div className="border-b border-line py-8 text-center text-[13px] text-muted">
              当前筛选条件下暂无条目。
            </div>
          )}
        </section>
      )}
    </>
  );
}
