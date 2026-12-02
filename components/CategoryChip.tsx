import type { Category } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";

export function CategoryChip({ category }: { category: Category }) {
  const { label, en } = CATEGORY_META[category];
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium tracking-wide"
      style={{
        color: "var(--muted)",
        backgroundColor: "var(--surface-2)",
        border: "1px solid var(--line)",
      }}
      title={en}
    >
      {label}
    </span>
  );
}
