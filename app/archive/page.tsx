import type { Metadata } from "next";
import Link from "next/link";
import { listIssueHeads } from "@/lib/db/queries";
import { SiteNav } from "@/components/SiteNav";
import { EmptyState } from "@/components/EmptyState";
import { ArchiveBrowser } from "@/components/ArchiveBrowser";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "往期归档",
  description: "《预测市场中文早报》历史刊期检索与按月归档。",
  alternates: { canonical: "/archive" },
};

export default async function ArchivePage() {
  let heads: Awaited<ReturnType<typeof listIssueHeads>> = [];
  try {
    heads = await listIssueHeads();
  } catch (err) {
    console.error("[archive] failed to load:", err);
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 sm:px-6">
      <header className="pt-10 sm:pt-14">
        <Link href="/" className="block text-center">
          <h1 className="font-mono text-xl font-bold tracking-[0.2em] text-fg sm:text-2xl">
            PREDICTION<span className="text-bull"> · </span>DAILY
          </h1>
        </Link>
        <p className="mt-3 text-center text-[15px] text-muted">往期早报归档</p>
        <p className="mt-1.5 text-center text-[13px] text-faint">
          按月份浏览或搜索历期核心论点、信号早报与新闻版存档
        </p>
        <SiteNav active="archive" />
        <div className="masthead-rule mt-6 h-px w-full" />
      </header>

      {heads.length === 0 ? (
        <EmptyState title="暂无往期" message="首刊发布后，所有历史刊期会在这里归档。" />
      ) : (
        <ArchiveBrowser heads={heads} />
      )}
    </div>
  );
}
