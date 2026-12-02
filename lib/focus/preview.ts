import type { Category, DailyIssue, DailyMarket } from "@/lib/types";

// Fictional fixtures for isolated UI QA, never presented as published data.
const examples: Array<{ title: string; category: Category; insight: string; risk: string }> = [
  { title: "美联储下一次会议是否降息？", category: "macro", insight: "示例：降息选项的市场定价发生变化，可结合会议时间与政策信息继续观察。", risk: "示例数据，不代表真实降息预期。" },
  { title: "美国通胀是否会在年末回落？", category: "macro", insight: "示例：这条市场关注物价路径，与利率预期相关，但两个问题不能混为一谈。", risk: "示例数据，不是实际通胀预测。" },
  { title: "稳定币相关法案是否会通过？", category: "crypto", insight: "示例：监管规则的变化可能影响链上业务，值得回到法案原文核对进展。", risk: "示例数据，不代表实际立法进度。" },
  { title: "以太坊下一次升级能否按期完成？", category: "crypto", insight: "示例：升级时间的预期发生变化，关注开发者公告与测试进展。", risk: "示例数据，不是上线时间承诺。" },
  { title: "下一代 AI 模型是否会在年内发布？", category: "ai", insight: "示例：发布节奏的预期值得关注，但市场概率不能代替公司的正式公告。", risk: "示例数据，不代表真实发布消息。" },
  { title: "科技公司是否会启动公开上市？", category: "tech", insight: "示例：这条市场关注科技企业融资进展，正式文件仍是核对信息的起点。", risk: "示例数据，不代表实际 IPO 计划。" },
  { title: "新一轮停火谈判能否在月底举行？", category: "geopolitics", insight: "示例：谈判时间的变化可能影响地缘预期，需区分正式公告和市场猜测。", risk: "示例数据，不代表真实谈判进展。" },
];

const markets: DailyMarket[] = examples.map((item, index) => ({
  rank: index + 1,
  marketId: `preview-${index + 1}`,
  slug: `local-example-${index + 1}`,
  sourceUrl: "https://polymarket.com",
  title: item.title,
  category: item.category,
  volume: 500_000 + index * 20_000,
  volume24hr: 80_000 + index * 5_000,
  volume1wk: 300_000,
  liquidity: 200_000,
  endDate: "2027-01-01T00:00:00.000Z",
  leadingChange: index % 2 ? -0.025 : 0.04,
  move24h: index === 0 ? -0.12 : index % 2 ? -0.025 : 0.04,
  headlineOption: index === 0 ? "维持利率" : "是",
  surge: 1.2,
  isNew: false,
  role: index === 0 ? "hero" : "heat",
  heatScore: 10 - index,
  badges: [],
  outcomes: index === 0
    ? [{ option: "降息 25 基点", probability: 0.62, change: 0.04 }, { option: "维持利率", probability: 0.30, change: -0.12 }, { option: "降息 50 基点", probability: 0.08, change: 0.08 }]
    : [{ option: "是", probability: 0.62 }, { option: "否", probability: 0.38 }],
  analysis: { insight: item.insight, signal: "仅用于体验筛选与阅读流程。", risk: item.risk },
}));

export const focusPreviewIssue: DailyIssue = {
  date: "2026-11-03",
  generatedAt: "2026-11-03T00:00:00.000Z",
  summary: "本地交互示例，所有市场、数值与解读均为虚构，不是已发布早报。",
  markets,
  briefing: null,
  macro: null,
  narrative: null,
  recap: null,
  news: null,
  modelId: "local-fixture",
  summaryModelId: "local-fixture",
  costUsd: 0,
};
