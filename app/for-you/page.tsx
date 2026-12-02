import type { Metadata } from "next";
import Link from "next/link";
import { FocusReader } from "@/components/FocusReader";
import { readFocusIssue } from "@/lib/focus/source";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "我的三条",
  description: "选择你关心的主题，从已发布早报里先读最相关的三条。",
  robots: { index: false, follow: true },
};

export default async function ForYouPage({
  searchParams,
}: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  let source: Awaited<ReturnType<typeof readFocusIssue>> = { issue: null, preview: false };
  try {
    if (!date || /^\d{4}-\d{2}-\d{2}$/.test(date)) source = await readFocusIssue(date);
  } catch {
    // A missing edition must not trigger data generation or expose DB errors.
    console.warn("[focus] edition unavailable");
  }
  return (
    <div className="focus-shell">
      <header className="focus-header">
        <Link href="/" className="focus-brand" aria-label="Prediction Daily 首页">PREDICTION DAILY<span>预测市场中文早报</span></Link>
        <nav aria-label="主导航"><Link href="/news">新闻版</Link><Link href={source.issue ? source.preview ? "/preview/focus/edition" : `/daily/${source.issue.date}` : "/"}>完整早报 ↗</Link></nav>
      </header>
      {source.issue ? <FocusReader issue={source.issue} preview={source.preview} /> : (
        <main className="focus-empty-page">
          <p className="focus-eyebrow">我的三条</p>
          <h1>这期早报暂时无法读取</h1>
          <p>暂时无法为你筛选。可以稍后重试，或先查看已发布的完整早报。</p>
          <Link href="/">查看完整早报 →</Link>
        </main>
      )}
      <footer className="focus-footer">
        <p>从本期已发布内容中筛选。市场概率来自市场定价，不代表事件的真实发生概率。</p>
        <p>解读仅供信息参考，不构成投资建议。<Link href="/about">关于早报 ↗</Link></p>
      </footer>
    </div>
  );
}
