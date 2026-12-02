import Link from "next/link";
import { formatTimestamp } from "@/lib/date";
import { SubscribeLink } from "./SubscribeCTA";

export function Footer({
  modelId,
  summaryModelId,
  generatedAt,
}: {
  modelId: string;
  summaryModelId: string;
  generatedAt: string;
}) {
  const modelNote =
    modelId === summaryModelId
      ? `本刊解读由 ${modelId} 生成`
      : `逐市场解读由 ${modelId} 生成，今日信号摘要由 ${summaryModelId} 生成`;
  return (
    <footer className="mt-16 border-t border-line pt-6 pb-14 text-[12px] leading-relaxed text-faint">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href="/markets" className="text-muted transition-colors hover:text-fg">
          市场雷达
        </Link>
        <Link href="/scorecard" className="text-muted transition-colors hover:text-fg">
          复盘账本
        </Link>
        <Link href="/topic" className="text-muted transition-colors hover:text-fg">
          主题跟踪
        </Link>
        <Link href="/news" className="text-muted transition-colors hover:text-fg">
          新闻版
        </Link>
        <Link href="/archive" className="text-muted transition-colors hover:text-fg">
          往期归档
        </Link>
        <Link href="/about" className="text-muted transition-colors hover:text-fg">
          关于与方法论
        </Link>
        <Link href="/feed.xml" className="text-muted transition-colors hover:text-fg">
          RSS
        </Link>
        <SubscribeLink />
        <a
          href="https://polymarket.com"
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted transition-colors hover:text-fg"
        >
          Polymarket API
        </a>
      </div>
      <p className="tnum mt-4">
        {modelNote} · 数据抓取于 {formatTimestamp(generatedAt)}
      </p>
      <p className="mt-2 max-w-2xl leading-[1.8]">
        本站为预测市场信息聚合与中文解读，核心概率与成交量来自 Polymarket 公开数据（部分合约附
        Kalshi 合规盘口公开报价对照）；解读由 AI 严格基于上述真实数据生成，不构成任何投资建议。本站与
        Polymarket、Kalshi 无隶属关系。
      </p>
    </footer>
  );
}
