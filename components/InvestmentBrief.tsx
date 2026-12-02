import type { DailyBriefing } from "@/lib/types";

export function InvestmentBrief({ briefing }: { briefing: DailyBriefing }) {
  const items = [
    { label: "资金信号", text: briefing.moneyFlow },
    { label: "资产联动", text: briefing.assetLink },
  ].filter((it) => it.text && it.text.trim().length > 0);
  if (items.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="section-rule">投资视角</h2>
      <div className="mt-3 divide-y divide-line border-b border-line">
        {items.map((it) => (
          <div key={it.label} className="py-4">
            <p className="text-[12px] font-semibold tracking-wider text-bull">
              {it.label}
            </p>
            <p className="mt-1.5 text-[14.5px] leading-[1.75] text-fg">{it.text}</p>
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-[12px] text-faint">
        以上为基于公开市场数据的信息解读，不构成投资建议。
      </p>
    </section>
  );
}
