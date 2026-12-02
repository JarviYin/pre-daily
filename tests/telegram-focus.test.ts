import assert from "node:assert/strict";
import test from "node:test";

import { formatTelegramFocusPush } from "../lib/telegram-focus";
import type { DailyIssue, DailyMarket } from "../lib/types";

function market(overrides: Partial<DailyMarket> = {}): DailyMarket {
  return {
    rank: 1,
    marketId: "fed-cut",
    slug: "fed-cut",
    sourceUrl: "https://polymarket.com/event/fed-cut",
    title: "Will the Fed cut rates?",
    category: "macro",
    volume: 100,
    volume24hr: 10,
    volume1wk: 70,
    liquidity: 50,
    endDate: null,
    leadingChange: 0.04,
    move24h: -0.12,
    headlineOption: "No",
    surge: 1,
    isNew: false,
    role: "hero",
    heatScore: 1,
    badges: [],
    outcomes: [{ option: "Yes", probability: 0.62 }, { option: "No", probability: 0.38 }],
    analysis: { insight: "市场正在定价降息窗口。", signal: "", risk: "决议前波动可能扩大。" },
    ...overrides,
  };
}

function issue(markets: DailyMarket[]): DailyIssue {
  return {
    date: "2026-11-03",
    summary: "",
    briefing: null,
    macro: null,
    narrative: null,
    recap: null,
    news: null,
    modelId: "untrusted-model-id",
    summaryModelId: "untrusted-summary-id",
    generatedAt: "2026-11-03T01:23:00.000Z",
    costUsd: 0,
    markets,
  };
}

test("preview is explicitly a sample and category mode never claims Jev", () => {
  const push = formatTelegramFocusPush({
    issue: issue([market()]),
    mode: "category",
    siteUrl: "https://predictiondaily.example",
    preview: true,
  });

  assert.match(push.text, /预测市场早报 · 推送样稿/);
  assert.match(push.text, /用于新版推送体验，非正式日更/);
  assert.match(push.text, /无需选择兴趣标签；标签仅用于扫读/);
  assert.match(push.text, /历史样刊 2026-11-03 · 非今日资讯/);
  assert.match(push.text, /Jev 流程待接通，当前按公开栏目筛选/);
  assert.match(push.text, /#宏观/);
  assert.equal(push.inlineKeyboard, undefined);
  assert.ok(push.text.length <= 4096);
});

test("Jev mode labels the selection truthfully and pairs leader with leadingChange", () => {
  const push = formatTelegramFocusPush({
    issue: issue([market()]),
    items: [{ marketId: "fed-cut" }],
    mode: "jev",
    siteUrl: "https://predictiondaily.example/",
    preview: false,
  });

  assert.match(push.text, /由 Jev 对已刊市场做相关性筛选/);
  assert.match(push.text, /领先选项：Yes 62%｜24h ▲ 4.0pt/);
  assert.doesNotMatch(push.text, /▼ 12.0pt/);
  assert.match(push.text, /https:\/\/polymarket\.com\/event\/fed-cut/);
  assert.deepEqual(push.inlineKeyboard, {
    inline_keyboard: [[{ text: "阅读完整早报 →", url: "https://predictiondaily.example/daily/2026-11-03" }]],
  });
});

test("invalid and duplicate selected IDs are ignored; no analysis is not fabricated", () => {
  const noAnalysis = market({ marketId: "no-analysis", analysis: null, category: "ai" });
  const push = formatTelegramFocusPush({
    issue: issue([noAnalysis]),
    items: [{ marketId: "missing" }, { marketId: "no-analysis" }, { marketId: "no-analysis" }],
    mode: "editorial",
    siteUrl: "https://predictiondaily.example",
    preview: false,
  });

  assert.deepEqual(push.itemMarketIds, ["no-analysis"]);
  assert.match(push.text, /编辑精选/);
  assert.doesNotMatch(push.text, /Jev/);
  assert.match(push.text, /原刊解读：本刊未提供/);
  assert.match(push.text, /#AI/);
});

test("only trusted public event URLs and public edition links are emitted", () => {
  const unsafe = market({ sourceUrl: "https://polymarket.com.evil.test/event/fed-cut" });
  const push = formatTelegramFocusPush({
    issue: issue([unsafe]),
    mode: "editorial",
    siteUrl: "http://localhost:3000",
    preview: false,
  });

  assert.doesNotMatch(push.text, /evil\.test|localhost:3000/);
  assert.match(push.text, /完整早报：链接暂不可用/);
  assert.equal(push.inlineKeyboard, undefined);
});

test("an explicit empty selection stays empty and private edition origins are rejected", () => {
  const push = formatTelegramFocusPush({
    issue: issue([market()]),
    items: [],
    mode: "category",
    siteUrl: "https://172.20.0.1",
    preview: false,
  });

  assert.deepEqual(push.itemMarketIds, []);
  assert.match(push.text, /没有满足展示条件的市场条目/);
  assert.doesNotMatch(push.text, /Will the Fed cut rates/);
  assert.equal(push.inlineKeyboard, undefined);
});

test("oversized model text keeps complete URLs, valid Unicode, and drops whole items", () => {
  const giant = market({
    marketId: "giant",
    title: "🧪".repeat(4000),
    analysis: { insight: "𠮷".repeat(4000), signal: "", risk: "风险".repeat(4000) },
  });
  const push = formatTelegramFocusPush({
    issue: issue([giant, market({ marketId: "second" }), market({ marketId: "third" })]),
    mode: "editorial",
    siteUrl: "https://predictiondaily.example",
    preview: false,
  });

  assert.ok(push.text.length <= 4096);
  assert.match(push.text, /https:\/\/polymarket\.com\/event\/fed-cut/);
  assert.doesNotThrow(() => new TextDecoder("utf-8", { fatal: true }).decode(new TextEncoder().encode(push.text)));
});
