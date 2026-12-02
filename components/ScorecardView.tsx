"use client";

import { useState } from "react";
import Link from "next/link";
import type { ScorecardEntry, ScorecardSummary } from "@/lib/types";
import { CategoryChip } from "./CategoryChip";
import { formatCnDate } from "@/lib/date";

type FilterVerdict = "all" | "hit" | "miss" | "pending";

const VERDICT_BADGE: Record<
  ScorecardEntry["verdict"],
  { label: string; cls: string; icon: string }
> = {
  hit: { label: "兑现", cls: "border-bull/40 bg-bull-dim text-bull", icon: "✅" },
  miss: { label: "证伪", cls: "border-bear/40 bg-bear-dim text-bear", icon: "❌" },
  pending: { label: "未定", cls: "border-line bg-surface-2 text-muted", icon: "⏳" },
  unreviewed: { label: "待次日复盘", cls: "border-line bg-surface text-faint", icon: "🕒" },
};

export function ScorecardView({ summary }: { summary: ScorecardSummary }) {
  const [filter, setFilter] = useState<FilterVerdict>("all");

  const entries = summary.entries.filter((e) => {
    if (filter === "all") return true;
    return e.verdict === filter;
  });

  const hitRateText =
    summary.hitRate != null ? `${Math.round(summary.hitRate * 100)}%` : "—";

  return (
    <div className="mt-6">
      {/* KPI Dashboard */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[11px] text-faint">已判定方向兑现率</div>
          <div className="tnum mt-1 text-2xl font-bold text-bull">{hitRateText}</div>
          <div className="tnum mt-0.5 text-[11px] text-faint">
            已决 {summary.resolvedCount} 期（兑现 {summary.hitCount} / 证伪 {summary.missCount}）
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[11px] text-faint">✅ 判断兑现</div>
          <div className="tnum mt-1 text-2xl font-bold text-bull">{summary.hitCount}</div>
          <div className="mt-0.5 text-[11px] text-faint">同向变动 ≥1pt 验证</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[11px] text-faint">❌ 判断证伪</div>
          <div className="tnum mt-1 text-2xl font-bold text-bear">{summary.missCount}</div>
          <div className="mt-0.5 text-[11px] text-faint">反向变动 ≥1pt 记录</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-[11px] text-faint">⏳ 维持未定 / 总刊期</div>
          <div className="tnum mt-1 text-2xl font-bold text-fg">
            {summary.pendingCount}{" "}
            <span className="text-sm font-normal text-faint">/ {summary.totalIssues}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-faint">未达阈值如实标未定</div>
        </div>
      </div>

      {/* Methodology note */}
      <div className="mt-4 rounded-xl border border-line bg-surface-2/60 p-4 text-[12px] leading-relaxed text-muted">
        <strong className="text-fg">公开复盘纪律：</strong>
        每期早报发布次日，复盘程序自动对照昨日「今日论点 / 主线」与今日同{" "}
        <code>slug</code> 市场的真实概率变动：仅当同一市场仍在榜单且同向/反向变动 ≥1.0 个百分点（或事件正式揭晓）时才判定为「兑现」或「证伪」；变动不足 1pt 或盘口轮换出榜一律如实记为「未定」，绝不事后臆断或粉饰胜率。该指标衡量次日方向印证度，不代表投资收益。
      </div>

      {/* Filter pills */}
      <div className="mt-5 flex flex-wrap items-center gap-1.5 text-[12px]">
        {(
          [
            { key: "all", label: `全部 (${summary.entries.length})` },
            { key: "hit", label: `✅ 兑现 (${summary.hitCount})` },
            { key: "miss", label: `❌ 证伪 (${summary.missCount})` },
            { key: "pending", label: `⏳ 未定 (${summary.pendingCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`cursor-pointer rounded-full border px-3 py-1 transition-colors ${
              filter === tab.key
                ? "border-bull/40 bg-bull-dim font-semibold text-bull"
                : "border-line bg-surface text-muted hover:text-fg"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Audit ledger */}
      {entries.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-surface p-6 text-center text-[14px] text-muted">
          当前筛选下暂无记录。
        </div>
      ) : (
        <ol className="mt-4 flex flex-col gap-3">
          {entries.map((entry) => {
            const b = VERDICT_BADGE[entry.verdict];
            return (
              <li
                key={entry.issueDate}
                className="rounded-xl border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/daily/${entry.issueDate}`}
                      className="tnum text-[14px] font-semibold text-fg transition-colors hover:text-bull"
                    >
                      {formatCnDate(entry.issueDate)} 刊 →
                    </Link>
                    {entry.heroCategory && <CategoryChip category={entry.heroCategory} />}
                  </div>
                  <span
                    className={`tnum inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${b.cls}`}
                  >
                    <span aria-hidden>{b.icon}</span>
                    {b.label}
                  </span>
                </div>

                {/* Day D Thesis */}
                <p className="mt-2.5 text-[15px] font-semibold leading-snug text-fg">
                  {entry.thesis}
                </p>

                {entry.heroSlug && entry.heroTitle && (
                  <p className="mt-1 text-[12px] text-faint">
                    当日头条市场：
                    <Link
                      href={`/market/${entry.heroSlug}`}
                      className="text-muted underline-offset-2 hover:text-bull hover:underline"
                    >
                      {entry.heroTitle}
                    </Link>
                  </p>
                )}

                {/* Day D+1 Audit Result */}
                {entry.recapSummary ? (
                  <div className="mt-3 rounded-lg border border-line bg-surface-2/60 p-3 text-[13px]">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium text-fg">
                        次日复盘：{entry.recapSummary}
                      </span>
                      {entry.auditDate && (
                        <Link
                          href={`/daily/${entry.auditDate}`}
                          className="tnum text-[11px] text-faint hover:text-bull"
                        >
                          核对 {entry.auditDate.slice(5)} 刊 ↗
                        </Link>
                      )}
                    </div>
                    {entry.recapDetail && (
                      <p className="mt-1 text-[12px] leading-relaxed text-muted">
                        依据：{entry.recapDetail}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2.5 text-[12px] text-faint">
                    {entry.verdict === "unreviewed"
                      ? "最新刊或早期刊期，尚无次日自动复盘记录。"
                      : ""}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
