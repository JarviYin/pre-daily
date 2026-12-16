import assert from "node:assert/strict";
import test from "node:test";
import { formatNewsPushText } from "./telegram";
import type { NewsBriefing, NewsItem } from "./types";

const SITE_URL = "https://prediction-daily.vercel.app/";

function hasLoneSurrogate(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = str.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function makeV2Item(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    slug: "fed-decision-january",
    category: "macro",
    sourceUrl: "https://polymarket.com/event/fed-decision-january",
    endDate: "2027-01-29T00:00:00Z",
    leadOption: "25 bps increase",
    leadProb: 0.66,
    move24h: 0.08,
    volume24hr: 1_230_000,
    liquidity: 2_440_000,
    title: "美联储 1 月加息 25bp 概率升至 66.0%",
    story: "Polymarket 盘口显示 25bp 加息概率 24 小时上行 8.0pt，成交活跃。",
    significance: "利率定价转向鹰派将压制长久期成长股与加密高 β 资产估值。",
    confidence: "高流动性深度盘口，跨平台一致。",
    primaryPlatform: "polymarket",
    hasDossier: true,
    relevance: "direct",
    assetScope: "both",
    affectedAssets: ["US10Y", "SPX", "BTC"],
    tradingTakeaway: "关注美债 10Y 收益率突破情况，短线控制高杠杆多头仓位。",
    quotes: [
      {
        platform: "polymarket",
        platformLabel: "Polymarket",
        marketId: "pm-1",
        title: "Fed Decision in January?",
        option: "25 bps increase",
        probability: 0.66,
        move24h: 0.08,
        volume24hr: 1_230_000,
        liquidity: 2_440_000,
        url: "https://polymarket.com/event/fed-decision-january",
      },
      {
        platform: "kalshi",
        platformLabel: "Kalshi",
        marketId: "KXFEDDECISION-27JAN",
        title: "Fed decision in Jan 2027?",
        option: "25 bps increase",
        probability: 0.63,
        move24h: -0.01,
        volume24hr: 339_000,
        openInterest: 602_000,
        url: "https://kalshi.com/markets/kxfeddecision",
      },
    ],
    crossPlatformSpreadPt: 3.0,
    ...overrides,
  };
}

function makeV2Briefing(items: NewsItem[], overrides: Partial<NewsBriefing> = {}): NewsBriefing {
  return {
    date: "2026-12-16",
    items,
    modelId: "test-model",
    generatedAt: "2026-12-16T08:00:00Z",
    costUsd: 0.002,
    schemaVersion: 2,
    platforms: ["polymarket", "kalshi", "manifold"],
    marketDeskLead: "利率预期重定价与 BTC 关键价位博弈主导今日盘口。",
    ...overrides,
  };
}

test("formats v2 multi-platform trader briefing with quotes, spread, Manifold label and indirect transmission", () => {
  const directItem = makeV2Item();
  const indirectItem = makeV2Item({
    slug: "hormuz-oil-shock",
    sourceUrl: "https://kalshi.com/markets/kxhormuz",
    title: "霍尔木兹航运受阻概率升至 32.5%",
    relevance: "indirect",
    assetScope: "us_equities",
    affectedAssets: ["OIL", "SPX", "NDX"],
    transmission: "原油供应扰动推高通胀预期，抬升美债收益率并压制纳指估值。",
    tradingTakeaway: undefined,
    significance: "能源板块相对占优，关注通胀保值债与航空股承压信号。",
    quotes: [
      {
        platform: "kalshi",
        platformLabel: "Kalshi",
        marketId: "KXHORMUZ-26",
        title: "Hormuz disruption?",
        option: "Yes",
        probability: 0.325,
        move24h: null,
        volume24hr: null,
        openInterest: null,
        liquidity: null,
        url: "https://kalshi.com/markets/kxhormuz",
      },
      {
        platform: "manifold",
        platformLabel: "Manifold (MANA)",
        marketId: "mf-1",
        title: "Hormuz disruption 2026?",
        option: "YES",
        probability: 0.528,
        isPlayMoney: true,
        bettorCount: 103,
        url: "https://manifold.markets/user/hormuz-2026",
      },
    ],
    crossPlatformSpreadPt: 20.3,
  });

  const text = formatNewsPushText(makeV2Briefing([directItem, indirectItem]), SITE_URL);

  assert.match(text, /📰 Prediction Daily · 美股 & 加密快报/);
  assert.match(text, /共 2 条 · Polymarket · Kalshi · Manifold/);
  assert.match(text, /🎯 利率预期重定价与 BTC 关键价位博弈主导今日盘口。/);
  assert.match(text, /1\. \[直接·美股×加密\] US10Y · SPX · BTC/);
  assert.match(text, /📊 Polymarket 66\.0% \(\+8\.0pt\) 24h \$1\.2M 流动性 \$2\.4M ｜ Kalshi 63\.0% \(-1\.0pt\) 24h \$339K OI \$602K｜分歧 3\.0pt/);
  assert.match(text, /💡 关注美债 10Y 收益率突破情况/);
  assert.match(text, /2\. \[间接传导·美股\] OIL · SPX · NDX/);
  assert.match(text, /Manifold\(模拟盘\) 52\.8% 103人/);
  assert.match(text, /🔗 传导：原油供应扰动推高通胀预期/);
  assert.match(text, /💡 能源板块相对占优/);
  assert.match(text, /全文 → https:\/\/prediction-daily\.vercel\.app\/news\/2026-12-16/);
  assert.equal(text.includes("$0"), false, "must never display $0 for missing volume/liquidity/OI");
  assert.equal(text.includes("undefined"), false);
  assert.equal(text.length <= 4096, true);
});

test("hard-caps output to at most 5 items even when briefing contains 7 items", () => {
  const seven = Array.from({ length: 7 }, (_, i) =>
    makeV2Item({
      slug: `market-${i + 1}`,
      title: `第${i + 1}条市场概率升至 ${50 + i}%`,
      sourceUrl: `https://polymarket.com/event/market-${i + 1}`,
    }),
  );
  const text = formatNewsPushText(makeV2Briefing(seven), SITE_URL);
  assert.match(text, /共 5 条/);
  assert.match(text, /第5条市场概率升至 54%/);
  assert.equal(text.includes("第6条市场"), false);
  assert.equal(text.includes("第7条市场"), false);
  assert.equal(text.length <= 4096, true);
});

test("renders legacy v1 NewsBriefing cleanly without undefined leaks or $0", () => {
  const v1: NewsBriefing = {
    date: "2026-10-01",
    modelId: "legacy-model",
    generatedAt: "2026-10-01T08:00:00Z",
    costUsd: 0.001,
    items: [
      {
        slug: "btc-100k",
        category: "crypto",
        sourceUrl: "https://polymarket.com/event/btc-100k",
        endDate: "2026-12-31T00:00:00Z",
        leadOption: "Yes",
        leadProb: 0.58,
        move24h: 0.04,
        volume24hr: 0,
        liquidity: 850_000,
        title: "比特币年底突破 10 万美元概率升至 58%",
        story: "买盘回流推动该合约 24 小时上行 4 个百分点。",
        significance: "反映加密风险偏好回暖。",
        confidence: "流动性充足。",
      },
    ],
  };

  const text = formatNewsPushText(v1, SITE_URL);
  assert.match(text, /共 1 条 · Polymarket/);
  assert.match(text, /1\. \[加密\]/);
  assert.match(text, /📊 Yes 58\.0% \(▲ 4\.0pt\)｜流动性 \$850K/);
  assert.match(text, /💡 反映加密风险偏好回暖。/);
  assert.match(text, /→ https:\/\/polymarket\.com\/event\/btc-100k/);
  assert.equal(text.includes("$0"), false);
  assert.equal(text.includes("undefined"), false);
  assert.equal(text.includes("null"), false);
  assert.equal(text.includes("NaN"), false);
});

test("enforces strict <=4096 char budget on 5 max-length items without splitting URLs or surrogates", () => {
  const maxItems = Array.from({ length: 5 }, (_, i) => {
    const url = `https://polymarket.com/event/super-long-event-slug-number-${i + 1}-with-details`;
    return makeV2Item({
      slug: `max-${i + 1}`,
      sourceUrl: url,
      title: `🚀第${i + 1}条超长标题${"涨".repeat(65)}99%`,
      story: `🔥${"这是一段非常长的市场事件背景叙述用于验证字符预算保护机制。".repeat(20)}`,
      significance: `📈${"市场重要含义说明".repeat(45)}`,
      relevance: "indirect",
      transmission: `🔗${"宏观传导链条说明".repeat(22)}`,
      tradingTakeaway: `⚡${"交易观察与风险回报分析".repeat(25)}`,
      quotes: [
        {
          platform: "polymarket",
          platformLabel: "Polymarket",
          marketId: `pm-${i}`,
          title: "Max",
          option: "Yes",
          probability: 0.725,
          move24h: 0.123,
          volume24hr: 9_800_000,
          liquidity: 4_500_000,
          url,
        },
        {
          platform: "kalshi",
          platformLabel: "Kalshi",
          marketId: `ka-${i}`,
          title: "Max",
          option: "Yes",
          probability: 0.68,
          move24h: 0.05,
          volume24hr: 1_200_000,
          openInterest: 2_300_000,
          url: "https://kalshi.com/markets/kxmax",
        },
        {
          platform: "manifold",
          platformLabel: "Manifold (MANA)",
          marketId: `mf-${i}`,
          title: "Max",
          option: "YES",
          probability: 0.61,
          isPlayMoney: true,
          bettorCount: 250,
          url: "https://manifold.markets/user/max",
        },
      ],
      crossPlatformSpreadPt: 11.5,
    });
  });

  const text = formatNewsPushText(
    makeV2Briefing(maxItems, { marketDeskLead: `🎯${"今日核心主线".repeat(35)}` }),
    SITE_URL,
  );

  assert.equal(text.length <= 4096, true, `expected <=4096, got ${text.length}`);
  assert.equal(hasLoneSurrogate(text), false, "must not contain split UTF-16 surrogate pairs");

  // Every URL that appears in the message must be completely intact.
  const urlLines = text.split("\n").filter((l) => l.startsWith("→ "));
  assert.ok(urlLines.length >= 1, "at least one item URL should be rendered");
  for (const line of urlLines) {
    const renderedUrl = line.slice(2);
    assert.ok(
      maxItems.some((it) => it.sourceUrl === renderedUrl),
      `URL appears truncated or altered: ${renderedUrl}`,
    );
  }
  assert.match(text, /全文 → https:\/\/prediction-daily\.vercel\.app\/news\/2026-12-16/);
});

test("drops trailing whole items cleanly when pathological URLs exceed 4096 chars", () => {
  const hugeItems = Array.from({ length: 5 }, (_, i) => {
    const hugeUrl = `https://polymarket.com/event/item-${i + 1}-${"a".repeat(1100)}`;
    return makeV2Item({
      slug: `huge-${i + 1}`,
      sourceUrl: hugeUrl,
      title: `🚨极端长链条目 ${i + 1} 概率 80%`,
    });
  });

  const text = formatNewsPushText(makeV2Briefing(hugeItems), SITE_URL);
  assert.equal(text.length <= 4096, true, `expected <=4096, got ${text.length}`);
  assert.equal(hasLoneSurrogate(text), false);

  const urlLines = text.split("\n").filter((l) => l.startsWith("→ "));
  assert.ok(urlLines.length >= 1 && urlLines.length < 5, `expected partial whole items, got ${urlLines.length}`);
  // Header count must truthfully match the actually rendered items.
  assert.match(text, new RegExp(`共 ${urlLines.length} 条`));
  for (const line of urlLines) {
    const renderedUrl = line.slice(2);
    assert.ok(
      hugeItems.some((it) => it.sourceUrl === renderedUrl),
      "URL must never be truncated mid-link",
    );
  }
});

test("handles empty news items gracefully without throwing", () => {
  const empty = makeV2Briefing([]);
  const text = formatNewsPushText(empty, SITE_URL);
  assert.match(text, /共 0 条/);
  assert.match(text, /全文 → https:\/\/prediction-daily\.vercel\.app\/news\/2026-12-16/);
  assert.equal(text.length <= 4096, true);
});
