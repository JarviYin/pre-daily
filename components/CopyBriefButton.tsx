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
        className="inline-flex cursor-pointer items-center gap-1 text-[12px] text-muted transition-colors hover:text-bull"
        title="复制本条预测市场信号卡片摘要"
      >
        <span>{copied ? "✓ 已复制" : label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-fg transition-colors hover:border-bull/40 hover:text-bull"
    >
      <span aria-hidden>{copied ? "✓" : "📋"}</span>
      <span>{copied ? "已复制速览" : label}</span>
    </button>
  );
}
