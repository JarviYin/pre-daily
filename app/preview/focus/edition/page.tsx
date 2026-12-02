import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { EditionView } from "@/components/EditionView";
import { focusPreviewIssue } from "@/lib/focus/preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "完整早报 · 本地虚构示例", robots: { index: false, follow: false } };

export default function FocusEditionPreview() {
  if (process.env.NODE_ENV === "production" || process.env.PREDAILY_LOCAL_PREVIEW !== "1") notFound();
  return <>
    <aside className="mx-auto max-w-2xl px-6 pt-6 text-xs leading-6 text-muted">本地 QA 虚构示例 · 非已发布早报。<Link href="/for-you" className="underline">返回我的三条</Link></aside>
    <EditionView issue={focusPreviewIssue} />
  </>;
}
