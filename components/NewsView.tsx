import Link from "next/link";
import { CategoryChip } from "@/components/CategoryChip";
import { SiteNav } from "@/components/SiteNav";
import { InlineSparkline } from "@/components/Sparkline";
import { formatCnDate } from "@/lib/date";
import { formatMove, formatPct, formatVolume } from "@/lib/format";
import { formatOutcomeLabel } from "@/lib/bilingual";
import type { MarketHistoryPoint, NewsItem } from "@/lib/types";

function MarketStrip({
  item,
  history,
}: {
  item: NewsItem;
  history?: MarketHistoryPoint[];
}) {
  const move = formatMove(item.move24h);
  const moveColor =
    move.dir === "up" ? "text-bull" : move.dir === "down" ? "text-bear" : "text-faint";
  return (
    <div className="tnum mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-faint">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="max-w-[14rem] truncate text-muted">
          {formatOutcomeLabel(item.leadOption)}
        </span>
        <span className="text-[17px] font-semibold text-bull">{formatPct(item.leadProb)}</span>
        <span className={moveColor}>{move.text}</span>
        <span>24h {formatVolume(item.volume24hr)}</span>
        <span>流动性 {formatVolume(item.liquidity)}</span>
        {item.endDate && <span>截止 {item.endDate.slice(0, 10)}</span>}
      </div>
      <InlineSparkline
        slug={item.slug}
        points={history?.map((h) => ({ date: h.date, prob: h.leadProb }))}
      />
    </div>
  );
}

function NewsBody({
  item,
  history,
}: {
  item: NewsItem;
  history?: MarketHistoryPoint[];
}) {
  return (
    <>
      <p className="mt-3 text-[14.5px] leading-[1.8] text-fg">{item.story}</p>
      <MarketStrip item={item} history={history} />
      <p className="mt-3 text-[13.5px] leading-[1.75]">
        <span className="font-medium text-fg">为什么重要 · </span>
        <span className="text-muted">{item.significance}</span>
      </p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-faint">
        <span>可信度 · {item.confidence}</span>
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
        >
          Polymarket 原盘口 ↗
        </a>
      </div>
    </>
  );
}

export function NewsView({
  date,
  items,
  generatedAt,
  badge,
  footnote,
  marketHistories,
}: {
  date: string;
  items: NewsItem[];
  generatedAt?: string;
  badge?: string;
  footnote?: string;
  marketHistories?: Map<string, MarketHistoryPoint[]>;
}) {
  const [lead, ...rest] = items;

  return (
    <div className="mx-auto w-full max-w-[680px] px-5 pb-16 sm:px-8">
      <header className="pt-10 sm:pt-14">
        <div className="flex items-center justify-center gap-2.5">
          <Link
            href="/"
            className="font-mono text-[22px] font-semibold tracking-[0.22em] text-fg sm:text-[26px]"
          >
            PREDICTION<span className="text-bull"> · </span>DAILY
          </Link>
          {badge && (
            <span className="border border-warn/50 px-1.5 py-0.5 text-[11px] font-medium text-warn">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-2.5 text-center text-[14px] text-muted">
          {formatCnDate(date)} · 全球大事要闻
        </p>
        <p className="mt-1 text-center text-[12.5px] text-faint">
          基于 Polymarket 真实市场数据，用真金白银的定价改写今日世界要闻
        </p>
        <SiteNav active="news" date={date} />
      </header>

      {/* 今日头条 */}
      {lead && (
        <article className="mt-8 border-y border-line border-t-2 border-t-bull py-6">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[11px] font-semibold tracking-[0.1em] text-bull">
              今日头条
            </span>
            <CategoryChip category={lead.category} />
          </div>
          <h2 className="font-editorial mt-3 text-[22px] font-semibold leading-[1.45] tracking-[-0.01em] text-fg sm:text-[26px]">
            <Link
              href={`/market/${lead.slug}`}
              className="transition-colors hover:text-bull"
            >
              {lead.title}
            </Link>
          </h2>
          <NewsBody item={lead} history={marketHistories?.get(lead.slug)} />
        </article>
      )}

      {/* 今日要闻 */}
      {rest.length > 0 && (
        <section className="mt-10">
          <h2 className="section-rule">今日要闻</h2>
          <div className="mt-2 divide-y divide-line border-b border-line">
            {rest.map((item, i) => (
              <article key={item.slug} className="py-6">
                <div className="flex items-center gap-2.5">
                  <span className="tnum text-[12px] font-medium text-faint">
                    {String(i + 2).padStart(2, "0")}
                  </span>
                  <CategoryChip category={item.category} />
                </div>
                <h3 className="mt-2 text-[17.5px] font-semibold leading-[1.5] tracking-[-0.01em] text-fg">
                  <Link
                    href={`/market/${item.slug}`}
                    className="transition-colors hover:text-bull"
                  >
                    {item.title}
                  </Link>
                </h3>
                <NewsBody item={item} history={marketHistories?.get(item.slug)} />
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 方法论 + 免责 */}
      <section className="mt-12 border-t border-line pt-5 text-[12px] leading-[1.8] text-faint">
        <p className="font-medium text-muted">新闻版 · 产品说明</p>
        <p className="mt-1.5">
          ① 数据源：Polymarket 公开市场数据（概率、24h变动、成交量、流动性）。②
          改写：LLM 把「市场在定价什么」改写成新闻叙述，标题必须含具体数字，绝不编造数据外的事件。
          ③ 选刊：新闻价值 = 事件的世界影响 × 市场确信度（量/流动性）× 今日新鲜度（异动/放量/临近揭晓），
          与信号版共用同一条数据管线。
        </p>
        {footnote && <p className="mt-2">{footnote}</p>}
        {generatedAt && (
          <p className="tnum mt-2">内容生成于 {generatedAt} · 每日 08:00 随主刊自动更新</p>
        )}
        <p className="mt-2">以上为公开数据的信息解读，不构成投资建议。</p>
      </section>
    </div>
  );
}
