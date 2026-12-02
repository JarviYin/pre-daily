import Link from "next/link";
import type { DailyMacro, MacroCalendarItem } from "@/lib/types";
import { formatCnKickoff } from "@/lib/date";
import { formatPct } from "@/lib/format";
import { formatOutcomeLabel } from "@/lib/bilingual";

const DELTA_TONE: Record<NonNullable<DailyMacro["chips"][number]["tone"]>, string> = {
  up: "text-bull",
  down: "text-bear",
  flat: "text-muted",
};

function calDate(item: MacroCalendarItem): string {
  if (item.date.length > 10) return formatCnKickoff(item.date);
  const [, m, d] = item.date.split("-").map(Number);
  return `${m}月${d}日`;
}

export function MacroView({ macro }: { macro: DailyMacro }) {
  const texts = [
    { label: "宏观定价", text: macro.view },
    { label: "分歧信号", text: macro.divergence },
    { label: "一周前瞻", text: macro.watch },
  ].filter((t) => t.text && t.text.trim().length > 0);
  const chips = macro.chips ?? [];
  const calendar = macro.calendar ?? [];
  const crossVenue = macro.crossVenue ?? [];
  if (
    chips.length === 0 &&
    calendar.length === 0 &&
    texts.length === 0 &&
    crossVenue.length === 0
  ) {
    return null;
  }

  return (
    <section id="section-macro" className="mt-10">
      <h2 className="section-rule">宏观与跨市场视角</h2>

      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-b border-line pb-4">
          {chips.map((c) => (
            <span
              key={c.label}
              className="tnum whitespace-nowrap text-[12.5px] text-fg"
            >
              <span className="text-faint">{c.label}</span>{" "}
              <span className="font-medium">{c.value}</span>
              {c.delta ? (
                <span className={`ml-1 ${DELTA_TONE[c.tone ?? "flat"]}`}>{c.delta}</span>
              ) : null}
            </span>
          ))}
        </div>
      )}

      {/* Polymarket × Kalshi cross-venue radar */}
      {crossVenue.length > 0 && (
        <div className="border-b border-line py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[12px] font-semibold tracking-wider text-bull">
              跨平台赔率对照（Polymarket vs Kalshi 合规盘口）
            </p>
            <span className="text-[11px] text-faint">公开免鉴权实时数据对照</span>
          </div>
          <ul className="mt-2.5 divide-y divide-line">
            {crossVenue.map((cv) => {
              const absDiff = Math.abs(cv.spreadPt);
              const diffCls = absDiff >= 3 ? "text-warn font-medium" : "text-muted";
              const spreadText =
                absDiff < 0.5
                  ? "高度一致"
                  : cv.spreadPt > 0
                    ? `Poly +${cv.spreadPt.toFixed(1)}pt`
                    : `Kalshi +${absDiff.toFixed(1)}pt`;
              return (
                <li
                  key={`${cv.polySlug}-${cv.kalshiTicker}`}
                  className="flex flex-col gap-1 py-2.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/market/${cv.polySlug}`}
                      className="block truncate text-[13.5px] font-medium text-fg transition-colors hover:text-bull"
                    >
                      {cv.polyTitle}
                    </Link>
                    <span className="text-[11.5px] text-faint">
                      {formatOutcomeLabel(cv.polyOption)} · Kalshi {cv.kalshiTicker}
                    </span>
                  </div>
                  <div className="tnum flex shrink-0 items-center gap-2.5 text-[12px]">
                    <span className="text-muted">
                      Poly <strong className="text-fg">{formatPct(cv.polyProb)}</strong>
                    </span>
                    <span className="text-faint">/</span>
                    <a
                      href={cv.kalshiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted transition-colors hover:text-bull"
                    >
                      Kalshi <strong className="text-fg">{formatPct(cv.kalshiProb)}</strong>
                    </a>
                    <span className={`text-[11.5px] ${diffCls}`}>{spreadText}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {texts.length > 0 && (
        <div className="divide-y divide-line border-b border-line">
          {texts.map((t) => (
            <div key={t.label} className="py-4">
              <p className="text-[12px] font-semibold tracking-wider text-bull">
                {t.label}
              </p>
              <p className="mt-1.5 text-[14.5px] leading-[1.75] text-fg">{t.text}</p>
            </div>
          ))}
        </div>
      )}

      {calendar.length > 0 && (
        <div className="border-b border-line py-4">
          <p className="text-[12px] font-semibold tracking-wider text-muted">
            未来一周宏观日历
          </p>
          <ul className="mt-2.5 space-y-2">
            {calendar.map((e, i) => (
              <li
                key={`${e.date}-${e.label}-${i}`}
                className="flex items-baseline gap-3 text-[13px]"
              >
                <span className="tnum shrink-0 text-faint">{calDate(e)}</span>
                <span className="min-w-0 flex-1 break-words text-fg">
                  {e.label}
                  {e.impact === "high" ? (
                    <span className="ml-1.5 text-[10px] text-bear">●</span>
                  ) : null}
                </span>
                {(e.forecast || e.previous) && (
                  <span className="tnum shrink-0 whitespace-nowrap text-[12px] text-muted">
                    {e.forecast ? `预期 ${e.forecast}` : ""}
                    {e.forecast && e.previous ? " / " : ""}
                    {e.previous ? `前值 ${e.previous}` : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {chips.length > 0 && (
        <p className="mt-2.5 text-[12px] text-faint">
          行情快照来自公开数据源（美国财政部 / 纽约联储 / CBOE / CoinGecko / Kalshi 等），延迟以各源为准。
        </p>
      )}
    </section>
  );
}
