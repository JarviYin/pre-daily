import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { NewsView } from "@/components/NewsView";
import { getIssue, listNewsDates } from "@/lib/db/queries";
import { getMarketHistoriesBySlugs } from "@/lib/db/market-queries";
import { formatCnDate, formatTimestamp, isValidDate } from "@/lib/date";

export const revalidate = 300;
export const dynamicParams = true;

type Params = { params: Promise<{ date: string }> };

export async function generateStaticParams() {
  try {
    const dates = await listNewsDates();
    return dates.slice(0, 30).map((date) => ({ date }));
  } catch (err) {
    console.warn("[news/[date]] generateStaticParams: DB unavailable:", err);
    return [];
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { date } = await params;
  if (!isValidDate(date)) return {};
  try {
    const issue = await getIssue(date);
    const lead = issue?.news?.items[0];
    if (!issue?.news || !lead) return {};
    const prefix =
      issue.news.schemaVersion === 2
        ? `${formatCnDate(date)} 美股 & Crypto 交易快报`
        : `${formatCnDate(date)} 预测市场快报`;
    const title = `${prefix} · ${lead.title.slice(0, 30)}`;
    const desc = (issue.news.marketDeskLead || lead.story).slice(0, 120);
    return {
      title,
      description: desc,
      alternates: { canonical: `/news/${date}` },
      openGraph: { title, description: desc, type: "article" },
      twitter: { title, description: desc },
    };
  } catch {
    return {};
  }
}

export default async function NewsDatePage({ params }: Params) {
  const { date } = await params;
  if (!isValidDate(date)) notFound();

  const issue = await getIssue(date);
  if (!issue?.news) notFound();

  const news = issue.news;
  const visibleItems =
    news.schemaVersion === 2 ? news.items.slice(0, 5) : news.items;
  const dossierSlugs = visibleItems
    .filter(
      (it) =>
        it.hasDossier === true ||
        (it.hasDossier === undefined &&
          (!it.primaryPlatform || it.primaryPlatform === "polymarket"))
    )
    .map((it) => it.slug);
  let prevDate: string | null = null;
  let nextDate: string | null = null;
  let marketHistories = new Map();
  try {
    const [dates, histories] = await Promise.all([
      listNewsDates(),
      dossierSlugs.length > 0
        ? getMarketHistoriesBySlugs(dossierSlugs).catch(() => new Map())
        : Promise.resolve(new Map()),
    ]);
    marketHistories = histories;
    const idx = dates.indexOf(date);
    nextDate = idx > 0 ? dates[idx - 1] : null;
    prevDate = idx >= 0 ? dates[idx + 1] ?? null : null;
  } catch {
    /* nav degrades */
  }

  return (
    <>
      <NewsView
        date={news.date}
        items={news.items}
        generatedAt={formatTimestamp(news.generatedAt)}
        marketHistories={marketHistories}
        schemaVersion={news.schemaVersion}
        platforms={news.platforms}
        marketDeskLead={news.marketDeskLead}
      />
      <div className="mx-auto -mt-6 w-full max-w-2xl px-4 pb-12 text-center text-[13px] sm:px-6">
        <div className="flex items-center justify-center gap-4">
          {prevDate && (
            <Link href={`/news/${prevDate}`} className="text-muted transition-colors hover:text-bull">
              ← 前一期
            </Link>
          )}
          <Link href="/news" className="text-muted transition-colors hover:text-bull">
            最新交易快报
          </Link>
          {nextDate && (
            <Link href={`/news/${nextDate}`} className="text-muted transition-colors hover:text-bull">
              后一期 →
            </Link>
          )}
        </div>
        <p className="mt-3 text-faint">
          信号版完整市场清单 →{" "}
          <Link href={`/daily/${date}`} className="text-muted transition-colors hover:text-bull">
            {formatCnDate(date)} 早报
          </Link>
        </p>
      </div>
    </>
  );
}
