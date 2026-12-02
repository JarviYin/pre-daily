import type { Metadata } from "next";
import Link from "next/link";
import { listTrackedMarkets } from "@/lib/db/market-queries";
import { SiteNav } from "@/components/SiteNav";
import { EmptyState } from "@/components/EmptyState";
import { MarketsDirectory } from "@/components/MarketsDirectory";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "市场雷达与历史检索",
  description:
    "检索并追踪 Prediction Daily 收录过的全部全球事件预测市场：跨期概率走势、24h异动、流动性规模与历期 AI 信号解读。",
  alternates: { canonical: "/markets" },
  openGraph: {
    title: "市场雷达与历史检索 · Prediction Daily",
    description: "按关键词、赛道、异动幅度与追踪期数检索全球预测市场信号档案。",
    type: "website",
    url: "/markets",
  },
};

export default async function MarketsPage() {
  let markets: Awaited<ReturnType<typeof listTrackedMarkets>> = [];
  try {
    markets = await listTrackedMarkets(300);
  } catch (err) {
    console.error("[markets] failed to load tracked markets:", err);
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
          市场雷达 · 全周期信号检索库
        </p>
        <p className="mt-1.5 text-center text-[13px] text-faint">
          点击任意市场进入全周期档案，回溯历次入刊的概率演变与分析师判断
        </p>
        <SiteNav active="markets" />
        <div className="masthead-rule mt-6 h-px w-full" />
      </header>

      {markets.length === 0 ? (
        <EmptyState
          title="暂无市场记录"
          message="早报发布后，所有入选过的世界事件市场会自动沉淀于此。"
        />
      ) : (
        <MarketsDirectory markets={markets} />
      )}
    </div>
  );
}
