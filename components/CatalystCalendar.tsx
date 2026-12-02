import type { DailyMarket } from "@/lib/types";
import { catalystCalendar } from "@/lib/catalyst";
import { CategoryChip } from "./CategoryChip";
import { formatPct } from "@/lib/format";
import { formatOutcomeLabel } from "@/lib/bilingual";

export function CatalystCalendar({ markets }: { markets: DailyMarket[] }) {
  const entries = catalystCalendar(markets).slice(0, 8);
  if (entries.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="section-rule">催化日历 · 临近揭晓</h2>
      <div className="mt-2 divide-y divide-line border-b border-line">
        {entries.map((e, i) => {
          const when = e.daysLeft === 0 ? "今日揭晓" : `${e.daysLeft} 天后`;
          return (
            <a
              key={`${e.sourceUrl}-${i}`}
              href={e.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-surface-2/50"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <CategoryChip category={e.category} />
                  <span className="tnum text-[11.5px] text-faint">{when}</span>
                </div>
                <p className="mt-1 truncate text-[14px] text-fg">{e.title}</p>
              </div>
              <div className="shrink-0 text-right">
                <div className="tnum text-[15px] font-semibold text-bull">
                  {formatPct(e.leadProb)}
                </div>
                <div className="max-w-[8rem] truncate text-[11px] text-muted">
                  {formatOutcomeLabel(e.leadOption)}
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
