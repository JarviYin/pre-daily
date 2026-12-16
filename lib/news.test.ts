import assert from "node:assert/strict";
import test from "node:test";
import { assembleNewsBriefingV2, buildNewsPromptV2 } from "./news";
import type { NormalizedPlatformMarket } from "./platforms";

function makeCandidate(
  overrides: Partial<NormalizedPlatformMarket> = {}
): NormalizedPlatformMarket {
  return {
    slug: "fed-decision-january",
    primaryPlatform: "polymarket",
    marketId: "pm-fed-jan",
    category: "macro",
    title: "Fed Decision in January?",
    leadOption: "25 bps increase",
    leadProb: 0.762,
    move24h: -0.01,
    volume24hr: 1_230_000,
    liquidity: 2_440_000,
    openInterest: null,
    endDate: "2027-01-29T00:00:00Z",
    sourceUrl: "https://polymarket.com/event/fed-decision-january",
    isPlayMoney: false,
    bettorCount: null,
    hasDossier: true,
    relevance: "direct",
    assetScope: "both",
    matchedAssets: ["US10Y", "SPX", "BTC"],
    quotes: [
      {
        platform: "polymarket",
        platformLabel: "Polymarket",
        marketId: "pm-fed-jan",
        title: "Fed Decision in January?",
        option: "25 bps increase",
        probability: 0.762,
        move24h: -0.01,
        volume24hr: 1_230_000,
        liquidity: 2_440_000,
        openInterest: null,
        isPlayMoney: false,
        bettorCount: null,
        url: "https://polymarket.com/event/fed-decision-january",
      },
      {
        platform: "kalshi",
        platformLabel: "Kalshi",
        marketId: "KXFEDDECISION-27JAN-H25",
        title: "Fed decision in Jan 2027?",
        option: "Hike 25bps",
        probability: 0.785,
        move24h: 0.005,
        volume24hr: 157_000,
        liquidity: null,
        openInterest: 762_000,
        isPlayMoney: false,
        bettorCount: null,
        url: "https://kalshi.com/markets/kxfeddecision",
      },
    ],
    crossPlatformSpreadPt: 2.3,
    ...overrides,
  };
}

function makeKalshiStandalone(): NormalizedPlatformMarket {
  return makeCandidate({
    slug: "kalshi-kxbtcminy-27jan01-b40000",
    primaryPlatform: "kalshi",
    marketId: "KXBTCMINY-27JAN01-B40000",
    category: "crypto",
    title: "How low will Bitcoin get in 2026?",
    leadOption: "Below $40,000.00",
    leadProb: 0.535,
    move24h: 0.135,
    volume24hr: 56_400,
    liquidity: null,
    openInterest: 578_500,
    sourceUrl: "https://kalshi.com/markets/kxbtcminy",
    hasDossier: false,
    relevance: "direct",
    assetScope: "crypto",
    matchedAssets: ["BTC", "CRYPTO"],
    quotes: [
      {
        platform: "kalshi",
        platformLabel: "Kalshi",
        marketId: "KXBTCMINY-27JAN01-B40000",
        title: "How low will Bitcoin get in 2026?",
        option: "Below $40,000.00",
        probability: 0.535,
        move24h: 0.135,
        volume24hr: 56_400,
        liquidity: null,
        openInterest: 578_500,
        isPlayMoney: false,
        bettorCount: null,
        url: "https://kalshi.com/markets/kxbtcminy",
      },
    ],
    crossPlatformSpreadPt: null,
  });
}

function makeManifoldStandalone(): NormalizedPlatformMarket {
  return makeCandidate({
    slug: "manifold-sp500-2026",
    primaryPlatform: "manifold",
    marketId: "mf-sp500",
    category: "macro",
    title: "Will S&P 500 increase in 2026?",
    leadOption: "Yes",
    leadProb: 0.654,
    move24h: null,
    volume24hr: null,
    liquidity: null,
    openInterest: null,
    sourceUrl: "https://manifold.markets/user/sp500-2026",
    isPlayMoney: true,
    bettorCount: 175,
    hasDossier: false,
    relevance: "direct",
    assetScope: "us_equities",
    matchedAssets: ["SPX", "SPY"],
    quotes: [
      {
        platform: "manifold",
        platformLabel: "Manifold (MANA)",
        marketId: "mf-sp500",
        title: "Will S&P 500 increase in 2026?",
        option: "Yes",
        probability: 0.654,
        move24h: null,
        volume24hr: null,
        liquidity: null,
        openInterest: null,
        isPlayMoney: true,
        bettorCount: 175,
        url: "https://manifold.markets/user/sp500-2026",
      },
    ],
    crossPlatformSpreadPt: null,
  });
}

function llmItem(slug: string, extra: Record<string, unknown> = {}) {
  return {
    slug,
    title: `测试标题 ${slug} 概率达 76.2%`,
    story: "盘口数据显示该合约最新定价维持高位，跨平台价差有限。",
    significance: "直接反映美股利率与加密风险偏好的核心预期。",
    tradingTakeaway: "关注美债 10Y 与现货成交量配合，防范临近事件波动。",
    confidence: "深度盘口，跨平台一致度较高。",
    relevance: "direct",
    assetScope: "both",
    ...extra,
  };
}

test("deterministically injects quotes, spread, hasDossier, and honest platforms from candidates", () => {
  const polyFed = makeCandidate();
  const kalshiBtc = makeKalshiStandalone();
  const manifoldSpx = makeManifoldStandalone();

  // Candidate pool has all 3 platforms, but LLM selects ONLY polyFed + kalshiBtc.
  const raw = JSON.stringify({
    marketDeskLead: "今日美股与加密盘口聚焦美联储 1 月利率与 BTC 下行防守位。",
    items: [
      {
        ...llmItem(polyFed.slug),
        // Attempted hallucinated fields from LLM must NEVER override candidate truth:
        leadProb: 0.99,
        sourceUrl: "https://evil.example.com/fake",
        affectedAssets: ["us10y", "$spx"],
      },
      {
        ...llmItem(kalshiBtc.slug, { assetScope: "crypto" }),
        // Omit affectedAssets to verify fallback to candidate matchedAssets
      },
    ],
  });

  const briefing = assembleNewsBriefingV2({
    date: "2026-12-16",
    raw,
    candidates: [polyFed, kalshiBtc, manifoldSpx],
    modelId: "test-model",
    costUsd: 0.0025,
    generatedAt: "2026-12-16T08:00:00.000Z",
  });

  assert.equal(briefing.schemaVersion, 2);
  assert.equal(briefing.date, "2026-12-16");
  assert.equal(briefing.marketDeskLead, "今日美股与加密盘口聚焦美联储 1 月利率与 BTC 下行防守位。");
  // Manifold was in pool but NOT in final selected items → MUST NOT be claimed in platforms!
  assert.deepEqual(briefing.platforms, ["polymarket", "kalshi"]);
  assert.equal(briefing.items.length, 2);

  // Item 0: Polymarket primary with Kalshi cross-platform quote & hasDossier: true
  const first = briefing.items[0];
  assert.equal(first.primaryPlatform, "polymarket");
  assert.equal(first.hasDossier, true);
  assert.equal(first.leadProb, 0.762);
  assert.equal(first.sourceUrl, "https://polymarket.com/event/fed-decision-january");
  assert.equal(first.quotes?.length, 2);
  assert.equal(first.crossPlatformSpreadPt, 2.3);
  assert.deepEqual(first.affectedAssets, ["US10Y", "SPX"]);

  // Item 1: Standalone Kalshi with hasDossier: false and fallback matchedAssets
  const second = briefing.items[1];
  assert.equal(second.primaryPlatform, "kalshi");
  assert.equal(second.hasDossier, false);
  assert.equal(second.quotes?.length, 1);
  assert.equal(second.quotes?.[0].openInterest, 578_500);
  assert.equal(second.liquidity, 0);
  assert.deepEqual(second.affectedAssets, ["BTC", "CRYPTO"]);
});

test("hard-caps assembled v2 briefing to <=5 items when LLM returns 7 valid slugs", () => {
  const candidates = Array.from({ length: 7 }, (_, i) =>
    makeCandidate({
      slug: `mkt-${i + 1}`,
      title: `Market ${i + 1}`,
      quotes: [
        {
          ...makeCandidate().quotes[0],
          marketId: `pm-${i + 1}`,
          url: `https://polymarket.com/event/mkt-${i + 1}`,
        },
      ],
      crossPlatformSpreadPt: null,
    }),
  );

  const raw = JSON.stringify({
    items: candidates.map((c) => llmItem(c.slug)),
  });

  const briefing = assembleNewsBriefingV2({
    date: "2026-12-16",
    raw,
    candidates,
    modelId: "test-model",
    costUsd: 0.001,
  });

  assert.equal(briefing.items.length, 5);
  assert.deepEqual(
    briefing.items.map((it) => it.slug),
    ["mkt-1", "mkt-2", "mkt-3", "mkt-4", "mkt-5"],
  );
  assert.deepEqual(briefing.platforms, ["polymarket"]);
});

test("enforces indirect transmission invariant even when LLM omits relevance on indirect candidate", () => {
  const indirectCand = makeCandidate({
    slug: "hormuz-closure",
    title: "Strait of Hormuz closure in 2026?",
    relevance: "indirect",
    assetScope: "both",
    matchedAssets: ["OIL", "SPX", "BTC"],
  });
  const directCand = makeKalshiStandalone();

  const raw = JSON.stringify({
    items: [
      // Omitted relevance + omitted transmission on an indirect candidate → must be dropped!
      {
        slug: indirectCand.slug,
        title: "霍尔木兹海峡封锁概率升至 32%",
        story: "盘口概率较前日温和走高，未见明确新闻催化。",
        significance: "影响全球航运与原油价格预期。",
        confidence: "流动性中等。",
      },
      llmItem(directCand.slug, { assetScope: "crypto" }),
    ],
  });

  const briefing = assembleNewsBriefingV2({
    date: "2026-12-16",
    raw,
    candidates: [indirectCand, directCand],
    modelId: "test-model",
    costUsd: 0.001,
  });

  assert.equal(briefing.items.length, 1);
  assert.equal(briefing.items[0].slug, directCand.slug);

  // When valid transmission IS provided, indirect item passes cleanly.
  const rawWithTx = JSON.stringify({
    items: [
      llmItem(indirectCand.slug, {
        relevance: "indirect",
        assetScope: "both",
        transmission: "原油供给冲击推升通胀预期与美债收益率，进而压制纳指成长股与加密流动性。",
      }),
    ],
  });
  const withTx = assembleNewsBriefingV2({
    date: "2026-12-16",
    raw: rawWithTx,
    candidates: [indirectCand],
    modelId: "test-model",
    costUsd: 0.001,
  });
  assert.equal(withTx.items.length, 1);
  assert.equal(withTx.items[0].relevance, "indirect");
  assert.match(withTx.items[0].transmission ?? "", /原油供给冲击/);
});

test("includes manifold in platforms only when a Manifold quote appears in final items", () => {
  const manifoldSpx = makeManifoldStandalone();
  const raw = JSON.stringify({
    items: [
      llmItem(manifoldSpx.slug, {
        assetScope: "us_equities",
        confidence: "Manifold 模拟盘情绪参考，175人参与。",
      }),
    ],
  });

  const briefing = assembleNewsBriefingV2({
    date: "2026-12-16",
    raw,
    candidates: [manifoldSpx],
    modelId: "test-model",
    costUsd: 0.001,
  });

  assert.deepEqual(briefing.platforms, ["manifold"]);
  assert.equal(briefing.items[0].primaryPlatform, "manifold");
  assert.equal(briefing.items[0].hasDossier, false);
  assert.equal(briefing.items[0].quotes?.[0].isPlayMoney, true);
  assert.equal(briefing.items[0].quotes?.[0].volume24hr, null);
});

test("throws cleanly when candidate pool is empty", () => {
  assert.throws(
    () =>
      assembleNewsBriefingV2({
        date: "2026-12-16",
        raw: JSON.stringify({ items: [llmItem("anything")] }),
        candidates: [],
        modelId: "test-model",
        costUsd: 0,
      }),
    /candidate pool is empty/,
  );
});

test("buildNewsPromptV2 renders multi-platform quotes honestly without USD labels on Manifold", () => {
  const prompt = buildNewsPromptV2(
    { date: "2026-12-16", summary: "宏观与加密风险资产重新定价。" },
    [makeCandidate(), makeKalshiStandalone(), makeManifoldStandalone()],
    ["polymarket", "kalshi", "manifold"],
    Date.parse("2026-12-16T00:00:00Z"),
  );

  assert.match(prompt, /Polymarket、Kalshi\(CFTC美元\)、Manifold\(MANA模拟盘\)/);
  assert.match(prompt, /跨平台分歧 2\.3pt/);
  assert.match(prompt, /175人参与\/模拟盘/);
  assert.match(prompt, /硬上限 5 条/);
  assert.match(prompt, /transmission/);
  // Manifold quote line should never attach `$` volume.
  const manifoldLine = prompt
    .split("\n")
    .find((l) => l.includes("Manifold(MANA模拟盘): Yes 65.4%"));
  assert.ok(manifoldLine, "expected Manifold quote line in prompt");
  assert.equal(manifoldLine.includes("$"), false);
});
