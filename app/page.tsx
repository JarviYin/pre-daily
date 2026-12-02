import type { Metadata } from "next";
import { EditionView } from "@/components/EditionView";
import { EmptyState } from "@/components/EmptyState";
import { getLatestIssue, listIssueDates } from "@/lib/db/queries";
import { getMarketHistoriesBySlugs } from "@/lib/db/market-queries";
import { formatCnDate } from "@/lib/date";
import { getWcHero } from "@/lib/wc-card";

// ISR: re-render at most every 5 min; cron also push-revalidates on publish.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  try {
    const dates = await listIssueDates();
    const date = dates[0];
    if (!date) return {};
    const title = `${formatCnDate(date)} · 预测市场中文早报`;
    return {
      alternates: { canonical: "/" },
      title,
      openGraph: { url: "/", title, type: "article" },
    };
  } catch {
    return {};
  }
}

export default async function Home() {
  let issue = null;
  let prevDate: string | null = null;
  let editionNumber: number | undefined;
  let marketHistories = new Map();
  try {
    issue = await getLatestIssue();
    if (issue) {
      const [dates, histories] = await Promise.all([
        listIssueDates(),
        getMarketHistoriesBySlugs(issue.markets.map((m) => m.slug)).catch(
          () => new Map()
        ),
      ]);
      marketHistories = histories;
      const idx = dates.indexOf(issue.date);
      prevDate = idx >= 0 ? dates[idx + 1] ?? null : null;
      editionNumber = idx >= 0 ? dates.length - idx : undefined;
    }
  } catch (err) {
    console.error("[home] failed to load latest issue:", err);
  }

  if (!issue) return <EmptyState />;
  return (
    <EditionView
      issue={issue}
      prevDate={prevDate}
      nextDate={null}
      editionNumber={editionNumber}
      wcHero={await getWcHero()}
      marketHistories={marketHistories}
    />
  );
}
