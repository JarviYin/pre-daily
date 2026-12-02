"use client";

import { useState } from "react";

export function CopyBriefButton({
  text,
  label = "复制早报速览",
  compact = false,
}: {
  text: string;
  label?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard permission denied — fail silently */
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex cursor-pointer items-center gap-1 text-[12px] text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
        title="复制本条预测市场信号卡片摘要"
      >
        <span>{copied ? "已复制" : label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex cursor-pointer items-center gap-1.5 border border-line px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-fg hover:text-fg"
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden
      >
        {copied ? (
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <>
            <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1" />
            <path d="M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5" />
          </>
        )}
      </svg>
      <span>{copied ? "已复制速览" : label}</span>
    </button>
  );
}
