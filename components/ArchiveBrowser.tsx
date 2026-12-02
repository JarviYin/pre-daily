"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ArchiveIssueHead } from "@/lib/db/queries";
import { formatCnDate } from "@/lib/date";

export function ArchiveBrowser({ heads }: { heads: ArchiveIssueHead[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return heads;
    return heads.filter(
      (h) =>
        h.date.includes(q) ||
        h.summary.toLowerCase().includes(q) ||
        (h.thesis?.toLowerCase().includes(q) ?? false)
    );
  }, [heads, query]);

  // Group by YYYY-MM
  const grouped = useMemo(() => {
    const map = new Map<string, ArchiveIssueHead[]>();
    for (const h of filtered) {
      const ym = h.date.slice(0, 7);
      const arr = map.get(ym) ?? [];
      arr.push(h);
      map.set(ym, arr);
    }
    return [...map.entries()];
  }, [filtered]);

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="按日期或关键词搜索往期早报（如：降息 / AI / 关税）…"
          aria-label="搜索往期归档"
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14px] text-fg placeholder:text-faint focus:border-bull focus:outline-none"
        />
      </div>

      <p className="tnum mt-3 text-[12px] text-faint">
        共 {filtered.length} 期归档记录
      </p>

      {grouped.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-surface p-6 text-center text-[14px] text-muted">
          未找到匹配的往期早报。
        </div>
      ) : (
        <div className="mt-4 space-y-6">
          {grouped.map(([ym, items]) => {
            const [y, m] = ym.split("-").map(Number);
            return (
              <section key={ym}>
                <h2 className="tnum flex items-center gap-2 text-sm font-semibold text-muted">
                  <span className="inline-block h-3 w-0.5 bg-bull" />
                  {y} 年 {m} 月（{items.length} 期）
                </h2>
                <ul className="mt-2.5 flex flex-col gap-2.5">
                  {items.map((h) => (
                    <li
                      key={h.date}
                      className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-bull/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/daily/${h.date}`}
                          className="tnum text-[14px] font-semibold text-fg transition-colors hover:text-bull"
                        >
                          {formatCnDate(h.date)}
                        </Link>
                        <div className="flex items-center gap-2 text-[11px]">
                          {h.hasNews && (
                            <Link
                              href={`/news/${h.date}`}
                              className="rounded border border-line bg-surface-2 px-2 py-0.5 text-muted transition-colors hover:border-bull/40 hover:text-bull"
                            >
                              新闻版 ↗
                            </Link>
                          )}
                          <Link
                            href={`/for-you?date=${h.date}`}
                            className="rounded border border-line bg-surface-2 px-2 py-0.5 text-muted transition-colors hover:border-bull/40 hover:text-bull"
                          >
                            我的三条
                          </Link>
                        </div>
                      </div>

                      {h.thesis && (
                        <p className="mt-1.5 text-[14px] font-medium leading-snug text-fg">
                          <Link href={`/daily/${h.date}`} className="hover:text-bull">
                            {h.thesis}
                          </Link>
                        </p>
                      )}
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">
                        {h.summary}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
