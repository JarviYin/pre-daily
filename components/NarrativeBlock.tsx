import type { DailyNarrative, DailyPillar } from "@/lib/types";

function Pillar({ pillar, n }: { pillar: DailyPillar; n: number }) {
  return (
    <div className="flex items-start gap-4 py-4">
      <span className="tnum mt-0.5 w-6 shrink-0 text-[13px] font-medium text-faint">
        0{n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-[1.6] text-fg">
          {pillar.claim}
        </p>
        {pillar.evidence && (
          <p className="mt-1.5 text-[14px] leading-[1.75] text-muted">
            {pillar.evidence}
          </p>
        )}
        {pillar.soWhat && (
          <p className="mt-2 border-l-2 border-bull/50 pl-3 text-[13px] leading-[1.7] text-fg/85">
            <span className="font-medium text-bull">含义 · </span>
            {pillar.soWhat}
          </p>
        )}
      </div>
    </div>
  );
}

export function NarrativeBlock({ narrative }: { narrative: DailyNarrative }) {
  return (
    <section className="mt-10">
      <h2 className="section-rule">今日论点</h2>

      <p className="font-editorial mt-4 text-[22px] font-semibold leading-[1.45] tracking-[-0.01em] text-fg sm:text-[26px]">
        {narrative.thesis}
      </p>

      {narrative.pillars.length > 0 && (
        <div className="mt-5 divide-y divide-line border-y border-line">
          {narrative.pillars.map((p, i) => (
            <Pillar key={i} pillar={p} n={i + 1} />
          ))}
        </div>
      )}

      {(narrative.counterView || narrative.watch) && (
        <div className="mt-5 grid gap-6 sm:grid-cols-2 sm:gap-8">
          {narrative.counterView && (
            <div className="border-l-2 border-bear/50 pl-3.5">
              <p className="text-[12px] font-semibold tracking-wider text-bear">
                反方与分歧
              </p>
              <p className="mt-1.5 text-[13.5px] leading-[1.75] text-muted">
                {narrative.counterView}
              </p>
            </div>
          )}
          {narrative.watch && (
            <div className="border-l-2 border-bull/50 pl-3.5">
              <p className="text-[12px] font-semibold tracking-wider text-bull">
                明日观察
              </p>
              <p className="mt-1.5 text-[13.5px] leading-[1.75] text-muted">
                {narrative.watch}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
