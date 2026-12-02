import Link from "next/link";
import type { DailyIssue, DailyMarket, MarketHistoryPoint } from "@/lib/types";
import { Masthead } from "./Masthead";
import { DailySummary } from "./DailySummary";
import { NarrativeBlock } from "./NarrativeBlock";
import { RecapBlock } from "./RecapBlock";
import { InvestmentBrief } from "./InvestmentBrief";
import { MacroView } from "./MacroView";
import { CatalystCalendar } from "./CatalystCalendar";
import { EditionMarketSection } from "./EditionMarketSection";
import { AudioBriefing } from "./AudioBriefing";
import { CopyBriefButton } from "./CopyBriefButton";
import { Footer } from "./Footer";
import { JsonLd } from "./JsonLd";
import { graph, newsArticleNode, breadcrumbNode, SITE } from "@/lib/seo";
import {
  buildAudioSegments,
  buildEditionShareText,
  buildNewsTitleMap,
  resolveMarketZhTitle,
} from "@/lib/bilingual";
import { WorldCupCard } from "./WorldCupCard";
import { WorldCupHero, type WcHeroData } from "./WorldCupHero";

export type WcCardData = { headline: string; leaderTeam?: string; leaderProb?: number };

function DateNav({
  prevDate,
  nextDate,
}: {
  prevDate?: string | null;
  nextDate?: string | null;
}) {
  return (
    <nav className="mt-5 flex items-center justify-between text-[13px]">
      {prevDate ? (
        <Link
          href={`/daily/${prevDate}`}
          className="tnum text-muted transition-colors hover:text-bull"
        >
          ← 前一刊 ({prevDate.slice(5)})
        </Link>
      ) : (
        <span />
      )}
      <Link href="/archive" className="text-muted transition-colors hover:text-bull">
        往期归档
      </Link>
      {nextDate ? (
        <Link
          href={`/daily/${nextDate}`}
          className="tnum text-muted transition-colors hover:text-bull"
        >
          后一刊 ({nextDate.slice(5)}) →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export function EditionView({
  issue,
  prevDate,
  nextDate,
  editionNumber,
  wcCard,
  wcHero,
  marketHistories,
}: {
  issue: DailyIssue;
  prevDate?: string | null;
  nextDate?: string | null;
  editionNumber?: number;
  wcCard?: WcCardData | null;
  wcHero?: WcHeroData | null;
  marketHistories?: Map<string, MarketHistoryPoint[]>;
}) {
  const hero = issue.markets.find((m) => m.role === "hero") ?? null;
  const heatList = hero ? issue.markets.filter((m) => m.role === "heat") : [];
  const anchors = hero ? issue.markets.filter((m) => m.role === "anchor") : [];
  const legacy: DailyMarket[] = hero ? [] : issue.markets;
  const maxHeat = Math.max(
    ...[...heatList, ...anchors, ...legacy].map((m) => m.heatScore),
    0.0001
  );

  // Convert Map -> plain serializable object for the client filter/density island.
  const historiesRecord: Record<string, MarketHistoryPoint[]> = {};
  if (marketHistories) {
    for (const [slug, pts] of marketHistories.entries()) {
      historiesRecord[slug] = pts;
    }
  }

  const newsTitleMap = buildNewsTitleMap(issue);
  const zhTitleRecord: Record<string, string> = {};
  for (const m of issue.markets) {
    const resolved = resolveMarketZhTitle(m, newsTitleMap);
    if (resolved) zhTitleRecord[m.slug] = resolved;
  }

  const audioSegments = buildAudioSegments(issue);
  const shareText = buildEditionShareText(issue, SITE);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
      <JsonLd data={graph(newsArticleNode(issue), breadcrumbNode(issue.date))} />
      <Masthead
        date={issue.date}
        generatedAt={issue.generatedAt}
        editionNumber={editionNumber}
      />
      {wcHero && <WorldCupHero data={wcHero} />}
      <DateNav prevDate={prevDate} nextDate={nextDate} />

      {/* Morning commuter toolbar: 3-min audio + 1-click brief copy + section anchors */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <AudioBriefing segments={audioSegments} />
          <CopyBriefButton text={shareText} label="复制早报速览" />
        </div>
        <div className="hidden items-center gap-3 text-[12px] text-faint sm:flex">
          <a href="#section-thesis" className="hover:text-bull">
            论点
          </a>
          <a href="#edition-markets" className="hover:text-bull">
            异动与热度
          </a>
          {issue.macro && (
            <a href="#section-macro" className="hover:text-bull">
              宏观
            </a>
          )}
          <a href="#section-catalyst" className="hover:text-bull">
            催化剂
          </a>
        </div>
      </div>

      {/* 连续性：昨日判断复盘 */}
      {issue.recap && <RecapBlock recap={issue.recap} />}

      {/* 论点线：今日论点 + 论据 + 反方 + 明日观察（替代 summary 卡） */}
      <div id="section-thesis">
        {issue.narrative ? (
          <NarrativeBlock narrative={issue.narrative} />
        ) : (
          <DailySummary summary={issue.summary} />
        )}
      </div>

      {/* 核心证据层：分类过滤 + 30秒速览/深度切换 + Hero + 热度榜 + 常青参照 */}
      <EditionMarketSection
        date={issue.date}
        hero={hero}
        heatList={heatList}
        anchors={anchors}
        legacy={legacy}
        maxHeat={maxHeat}
        historiesRecord={historiesRecord}
        zhTitleRecord={zhTitleRecord}
      />

      {/* 视角：资金信号 + 资产联动 */}
      {issue.briefing && <InvestmentBrief briefing={issue.briefing} />}

      {/* 视角：宏观与跨平台赔率对照 */}
      {issue.macro && <MacroView macro={issue.macro} />}

      {/* 时间：临近揭晓的催化剂日历 */}
      <div id="section-catalyst">
        <CatalystCalendar markets={issue.markets} />
      </div>

      {!wcHero && wcCard && (
        <section className="mt-6">
          <WorldCupCard
            headline={wcCard.headline}
            leaderTeam={wcCard.leaderTeam}
            leaderProb={wcCard.leaderProb}
          />
        </section>
      )}

      <Footer
        modelId={issue.modelId}
        summaryModelId={issue.summaryModelId}
        generatedAt={issue.generatedAt}
      />
    </div>
  );
}
