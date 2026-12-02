import type { Category } from "@/lib/types";
import type { FocusTopicId } from "./types";

export type FocusTopic = Readonly<{
  id: FocusTopicId;
  label: string;
  description: string;
  categories: readonly Category[];
}>;

export const FOCUS_TOPICS: readonly FocusTopic[] = [
  { id: "macro", label: "宏观与利率", description: "利率、通胀、就业与重要经济数据如何改变市场预期。", categories: ["macro"] },
  { id: "crypto", label: "加密与链上", description: "加密资产、稳定币、链上基础设施与监管进展。", categories: ["crypto"] },
  { id: "ai", label: "AI进展", description: "模型、算力、产品发布和 AI 产业的关键变化。", categories: ["ai"] },
  { id: "geopolitics", label: "地缘局势", description: "冲突、谈判、制裁和跨国关系中的关键节点。", categories: ["geopolitics"] },
  { id: "politics", label: "政治与选举", description: "选举、政策与政治人物事件对预期的影响。", categories: ["politics"] },
  { id: "tech", label: "科技与商业", description: "科技公司、融资、上市、产品与商业竞争。", categories: ["tech"] },
] as const;

const TOPICS_BY_ID = new Map(FOCUS_TOPICS.map((topic) => [topic.id, topic]));

export function getFocusTopic(id: FocusTopicId): FocusTopic {
  return TOPICS_BY_ID.get(id)!;
}
