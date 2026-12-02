import type { Outcome } from "@/lib/types";
import { formatPct, formatMove } from "@/lib/format";
import { formatOutcomeLabel } from "@/lib/bilingual";

const BAR_VARS = [
  "var(--bar-2)",
  "var(--bar-3)",
  "var(--bar-4)",
  "var(--bar-5)",
  "var(--bar-6)",
];

function colorFor(index: number, option: string): string {
  if (index === 0) return "var(--bull)";
  if (option === "其他") return "var(--bar-other)";
  return BAR_VARS[Math.min(index - 1, BAR_VARS.length - 1)];
}

export function ProbabilityBar({ outcomes }: { outcomes: Outcome[] }) {
  const leader = outcomes[0];
  return (
    <div>
      {/* Stacked distribution bar — leading outcome in signal green. */}
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
        role="img"
        aria-label={outcomes
          .map((o) => `${o.option} ${formatPct(o.probability)}`)
          .join("，")}
      >
        {outcomes.map((o, i) => (
          <div
            key={`${o.option}-${i}`}
            className="bar-fill h-full"
            style={{
              width: `${Math.max(o.probability * 100, 0.4)}%`,
              background: colorFor(i, o.option),
            }}
          />
        ))}
      </div>

      {/* Legend — leading row emphasised + optional per-outcome 24h delta. */}
      <ul className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {outcomes.map((o, i) => {
          const lead = i === 0;
          const label = formatOutcomeLabel(o.option);
          const hasDelta = o.change != null && Math.abs(o.change) >= 0.01;
          const mv = hasDelta ? formatMove(o.change ?? null) : null;
          return (
            <li
              key={`${o.option}-legend-${i}`}
              className="flex items-center justify-between gap-2 text-[13px]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-[2px]"
                  style={{ background: colorFor(i, o.option) }}
                />
                <span
                  className={`truncate ${lead ? "text-fg" : "text-muted"}`}
                  title={o.option}
                >
                  {label}
                </span>
              </span>
              <span className="tnum flex shrink-0 items-baseline gap-1.5">
                {mv && (
                  <span
                    className="text-[11px]"
                    style={{
                      color:
                        mv.dir === "up"
                          ? "var(--bull)"
                          : mv.dir === "down"
                            ? "var(--bear)"
                            : "var(--faint)",
                    }}
                  >
                    {mv.text}
                  </span>
                )}
                <span
                  className={lead ? "text-bull" : "text-muted"}
                  style={lead ? { fontWeight: 600 } : undefined}
                >
                  {formatPct(o.probability)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <span className="sr-only">最高概率选项：{leader?.option}</span>
    </div>
  );
}
