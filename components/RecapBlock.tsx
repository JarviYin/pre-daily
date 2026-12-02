import Link from "next/link";
import type { DailyRecap } from "@/lib/types";

const VERDICT_META: Record<
  DailyRecap["verdict"],
  { label: string; cls: string; borderCls: string }
> = {
  hit: { label: "兑现", cls: "text-bull", borderCls: "border-bull" },
  miss: { label: "证伪", cls: "text-bear", borderCls: "border-bear" },
  pending: { label: "未定", cls: "text-faint", borderCls: "border-line" },
};

export function RecapBlock({ recap }: { recap: DailyRecap }) {
  const v = VERDICT_META[recap.verdict] ?? VERDICT_META.pending;
  return (
    <section
      id="section-recap"
      className={`mt-7 border-l-2 ${v.borderCls} py-1 pl-4`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-[12px]">
          <h2 className="font-semibold tracking-wider text-muted">
            昨日判断复盘
          </h2>
          <span className={`tnum font-semibold ${v.cls}`}>
            · {v.label}
          </span>
          <span className="tnum text-faint">
            对照{" "}
            <Link
              href={`/daily/${recap.prevDate}`}
              className="underline-offset-4 hover:text-fg hover:underline"
            >
              {recap.prevDate}
            </Link>
          </span>
        </div>
        <Link
          href="/scorecard"
          className="text-[12px] text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
        >
          历期复盘账本 →
        </Link>
      </div>
      <p className="mt-2 text-[15px] font-medium leading-[1.65] text-fg">
        {recap.summary}
      </p>
      {recap.detail && (
        <p className="mt-1 text-[13.5px] leading-[1.7] text-muted">
          {recap.detail}
        </p>
      )}
    </section>
  );
}
