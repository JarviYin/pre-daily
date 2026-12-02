import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMarketDossier, listTrackedMarketSlugsForSitemap } from "@/lib/db/market-queries";
import { liquidityTier } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { formatCnDate } from "@/lib/date";
import { formatMove, formatPct, formatVolume } from "@/lib/format";
import { formatOutcomeLabel } from "@/lib/bilingual";
import { CategoryChip } from "@/components/CategoryChip";
import { BadgeRow } from "@/components/BadgeRow";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { MarketTrajectoryChart } from "@/components/Sparkline";
import { SiteNav } from "@/components/SiteNav";
import { JsonLd } from "@/components/JsonLd";
import { SITE } from "@/lib/seo";

export const revalidate = 300;
export const dynamicParams = true;

type Params = { params: Promise<{ slug: string }> };

const LIQ_LABEL: Record<string, string> = { high: "高", medium: "中", low: "低" };
const ROLE_LABEL: Record<string, string> = {
  hero: "⚡ 当日最大异动",
  heat: "🔥 热度榜",
  anchor: "🐋 常青参照",
};

export async function generateStaticParams() {
  try {
    const items = await listTrackedMarketSlugsForSitemap();
    return items.slice(0, 60).map(({ slug }) => ({ slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  let dossier = null;
  try {
    dossier = await getMarketDossier(slug);
  } catch {
    /* DB unavailable */
  }
  if (!dossier) {
    return { title: "市场未找到", robots: { index: false } };
  }
  const latest = dossier.appearances[dossier.appearances.length - 1];
  const displayTitle = dossier.zhTitle || dossier.title;
  const title = `${displayTitle} · 概率走势与历期解读`;
  const desc = `Prediction Daily 累计追踪 ${dossier.appearances.length} 期：最新领先项 ${latest.leadOption} ${formatPct(latest.leadProb)}，历史区间 ${formatPct(dossier.minProb)}–${formatPct(dossier.maxProb)}。`;
  return {
    title,
    description: desc,
    alternates: { canonical: `/market/${slug}` },
    openGraph: { title, description: desc, type: "article", url: `/market/${slug}` },
    twitter: { title, description: desc },
  };
}

export default async function MarketDossierPage({ params }: Params) {
  const { slug } = await params;
  const dossier = await getMarketDossier(slug).catch(() => null);
  if (!dossier) notFound();

  const latest = dossier.appearances[dossier.appearances.length - 1];
  const reverseAppearances = [...dossier.appearances].reverse();
  const netMove = formatMove(dossier.appearances.length >= 2 ? dossier.netChange : latest.move24h);
  const liq = liquidityTier(latest.liquidity);
  const kalshi = latest.analysis?.kalshiRef ?? null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首页", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "市场雷达", item: `${SITE}/markets` },
          {
            "@type": "ListItem",
            position: 3,
            name: dossier.zhTitle || dossier.title,
            item: `${SITE}/market/${dossier.slug}`,
          },
        ],
      },
      {
        "@type": "Article",
        headline: dossier.zhTitle || dossier.title,
        alternativeHeadline: dossier.zhTitle ? dossier.title : undefined,
        datePublished: `${dossier.firstSeen}T00:00:00+08:00`,
        dateModified: `${dossier.lastSeen}T00:00:00+08:00`,
        inLanguage: "zh-CN",
        mainEntityOfPage: `${SITE}/market/${dossier.slug}`,
      },
    ],
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 sm:px-6">
      <JsonLd data={jsonLd} />

      <header className="pt-10 sm:pt-14">
        <Link href="/" className="block text-center">
          <span className="font-mono text-xl font-bold tracking-[0.2em] text-fg sm:text-2xl">
            PREDICTION<span className="text-bull"> · </span>DAILY
          </span>
        </Link>
        <p className="mt-2 text-center text-[13px] text-muted">
          单市场全周期追踪档案 · 概率轨迹与历史判断回溯
        </p>
        <SiteNav active="markets" date={dossier.lastSeen} />
        <div className="masthead-rule mt-6 h-px w-full" />
      </header>

      {/* Market identity header */}
      <section className="mt-7">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <CategoryChip category={dossier.category} />
          {dossier.topicSlug && dossier.topicTitle && (
            <Link
              href={`/topic/${dossier.topicSlug}`}
              className="rounded border border-line bg-surface-2 px-2 py-0.5 text-muted transition-colors hover:border-bull/40 hover:text-bull"
            >
              主题：{dossier.topicTitle} →
            </Link>
          )}
          <span className="tnum text-faint">
            累计入刊 {dossier.appearances.length} 期（{dossier.firstSeen} 至 {dossier.lastSeen}）
          </span>
        </div>

        <h1 className="mt-3 text-[21px] font-bold leading-snug text-fg sm:text-[25px]">
          {dossier.zhTitle ?? dossier.title}
        </h1>
        {dossier.zhTitle && (
          <p className="mt-1.5 text-[13px] leading-snug text-muted">{dossier.title}</p>
        )}

        {/* KPI summary grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface p-3.5">
            <div className="text-[11px] text-faint">最新领先定价</div>
            <div className="tnum mt-1 text-2xl font-bold text-bull">
              {formatPct(latest.leadProb)}
            </div>
            <div className="mt-0.5 truncate text-[12px] text-muted" title={latest.leadOption}>
              {formatOutcomeLabel(latest.leadOption)}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-3.5">
            <div className="text-[11px] text-faint">
              {dossier.appearances.length >= 2 ? "追踪期累计变动" : "最近 24h 变动"}
            </div>
            <div
              className={`tnum mt-1 text-xl font-semibold ${
                netMove.dir === "up"
                  ? "text-bull"
                  : netMove.dir === "down"
                    ? "text-bear"
                    : "text-muted"
              }`}
            >
              {netMove.text}
            </div>
            <div className="tnum mt-0.5 text-[11px] text-faint">
              区间 {formatPct(dossier.minProb)}–{formatPct(dossier.maxProb)}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-3.5">
            <div className="text-[11px] text-faint">最新流动性 / 规模</div>
            <div className="tnum mt-1 text-lg font-semibold text-fg">
              {formatVolume(latest.liquidity)}
            </div>
            <div className="tnum mt-0.5 text-[11px] text-faint">
              可信度{LIQ_LABEL[liq]} · 总量 {formatVolume(latest.volume)}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-3.5">
            <div className="text-[11px] text-faint">解析截止 / 对照</div>
            <div className="tnum mt-1 text-base font-semibold text-fg">
              {dossier.endDate ? dossier.endDate.slice(0, 10) : "未定"}
            </div>
            <div className="mt-0.5 text-[11px] text-faint">
              {kalshi ? (
                <a
                  href={kalshi.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tnum text-bull hover:underline"
                >
                  Kalshi {formatPct(kalshi.probability)} ↗
                </a>
              ) : (
                <a
                  href={dossier.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted hover:text-bull"
                >
                  Polymarket 原盘口 ↗
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Longitudinal Probability Trajectory Chart */}
      <section className="mt-6">
        <MarketTrajectoryChart
          leadOption={formatOutcomeLabel(latest.leadOption)}
          points={dossier.appearances.map((a) => ({
            date: a.issueDate,
            prob: a.leadProb,
            volume24hr: a.volume24hr,
          }))}
        />
      </section>

      {/* Latest full probability distribution */}
      <section className="mt-6 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">
            最新入刊概率分布（{formatCnDate(latest.issueDate)}）
          </h2>
          <a
            href={dossier.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[12px] text-muted transition-colors hover:text-bull"
          >
            在 Polymarket 核对实时盘口 ↗
          </a>
        </div>
        <div className="mt-3">
          <ProbabilityBar outcomes={latest.outcomes} />
        </div>
      </section>

      {/* Chronological AI Analyst Signal Log */}
      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted">
          <span className="inline-block h-3 w-0.5 bg-bull" />
          历期入刊信号与 AI 解读时间轴（{reverseAppearances.length} 期）
        </h2>
        <ol className="mt-3 flex flex-col gap-3">
          {reverseAppearances.map((app) => {
            const mv = formatMove(app.move24h ?? app.leadingChange);
            return (
              <li
                key={app.issueDate}
                className="rounded-xl border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/daily/${app.issueDate}`}
                      className="tnum text-[14px] font-semibold text-fg transition-colors hover:text-bull"
                    >
                      {formatCnDate(app.issueDate)} 刊 →
                    </Link>
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">
                      {ROLE_LABEL[app.role] ?? `第 ${app.rank} 位`}
                    </span>
                    <BadgeRow badges={app.badges} />
                  </div>
                  <div className="tnum flex items-baseline gap-2 text-[13px]">
                    <span className="text-muted">
                      {formatOutcomeLabel(app.leadOption)}
                    </span>
                    <span className="font-semibold text-bull">
                      {formatPct(app.leadProb)}
                    </span>
                    <span
                      className={
                        mv.dir === "up"
                          ? "text-bull"
                          : mv.dir === "down"
                            ? "text-bear"
                            : "text-faint"
                      }
                    >
                      {mv.text}
                    </span>
                  </div>
                </div>

                {app.analysis ? (
                  <div className="mt-3 space-y-1.5 border-t border-line pt-2.5">
                    <p className="text-[14px] leading-relaxed text-fg">
                      {app.analysis.insight}
                    </p>
                    <p className="text-[13px] leading-relaxed">
                      <span className="font-medium text-bull">信号 </span>
                      <span className="text-muted">{app.analysis.signal}</span>
                    </p>
                    {app.analysis.trade && (
                      <p className="text-[13px] leading-relaxed">
                        <span className="font-medium text-bull">交易视角 </span>
                        <span className="text-muted">{app.analysis.trade}</span>
                      </p>
                    )}
                    <p className="text-[12px] text-faint">
                      可信度 · {app.analysis.risk}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] text-faint">该期无附加文字解读。</p>
                )}

                <div className="tnum mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-faint">
                  <span>24h成交 {formatVolume(app.volume24hr)}</span>
                  <span>流动性 {formatVolume(app.liquidity)}</span>
                  {app.surge >= 1.5 && <span>放量 {app.surge.toFixed(1)}x</span>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <footer className="mt-10 rounded-lg border border-line bg-surface p-4 text-[12px] leading-relaxed text-faint">
        <p>
          本档案汇总该市场在《预测市场中文早报》（{CATEGORY_META[dossier.category].label}赛道）历次入选时的快照与解读，全部概率来自公开市场定价，仅供参考，不构成投资建议。
        </p>
        <div className="mt-3 flex flex-wrap gap-4">
          <Link href="/markets" className="text-muted transition-colors hover:text-bull">
            ← 全部追踪市场
          </Link>
          <Link href="/" className="text-muted transition-colors hover:text-bull">
            最新早报 →
          </Link>
          {dossier.topicSlug && (
            <Link
              href={`/topic/${dossier.topicSlug}`}
              className="text-muted transition-colors hover:text-bull"
            >
              同主题聚合 →
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}
