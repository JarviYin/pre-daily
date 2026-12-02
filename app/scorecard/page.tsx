import type { Metadata } from "next";
import Link from "next/link";
import { getScorecardSummary } from "@/lib/db/scorecard-queries";
import { SiteNav } from "@/components/SiteNav";
import { EmptyState } from "@/components/EmptyState";
import { ScorecardView } from "@/components/ScorecardView";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "复盘账本与历史判断验证",
  description:
    "公开透明的 Prediction Daily 历期判断复盘账本：逐日对照早报核心论点与次日真实市场赔率走势，如实记录兑现、证伪与未定。",
  alternates: { canonical: "/scorecard" },
  openGraph: {
    title: "复盘账本 · Prediction Daily",
    description: "每一期早报论点的次日真实赔率验证账本，公开透明、绝不粉饰。",
    type: "website",
    url: "/scorecard",
  },
};

export default async function ScorecardPage() {
  let summary: Awaited<ReturnType<typeof getScorecardSummary>> | null = null;
  try {
    summary = await getScorecardSummary();
  } catch (err) {
    console.error("[scorecard] failed to load scorecard:", err);
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 sm:px-6">
      <header className="pt-10 sm:pt-14">
        <Link href="/" className="block text-center">
          <h1 className="font-mono text-xl font-bold tracking-[0.2em] text-fg sm:text-2xl">
            PREDICTION<span className="text-bull"> · </span>DAILY
          </h1>
        </Link>
        <p className="mt-3 text-center text-[15px] text-muted">
          复盘账本 · 历期主编判断公开核验
        </p>
        <p className="mt-1.5 text-center text-[13px] text-faint">
          昨天说了什么、今天市场给了什么答案——用真实数据检验每一期判断
        </p>
        <SiteNav active="scorecard" />
        <div className="masthead-rule mt-6 h-px w-full" />
      </header>

      {!summary || summary.totalIssues === 0 ? (
        <EmptyState
          title="暂无复盘记录"
          message="连续两期早报发布后，系统会自动生成每日判断复盘账本。"
        />
      ) : (
        <ScorecardView summary={summary} />
      )}
    </div>
  );
}
