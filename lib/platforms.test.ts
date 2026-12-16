import assert from "node:assert/strict";
import test from "node:test";
import { classifyFinanceRelevance, curate } from "./curation";
import {
  KALSHI_FINANCE_SERIES,
  normalizeKalshiEvents,
  type RawKalshiEvent,
} from "./kalshi";
import { normalizeManifoldMarkets, type RawManifoldMarket } from "./manifold";
import {
  computeCrossPlatformMatchScore,
  isTrustedPlatformUrl,
  matchCrossPlatformQuotes,
  type NormalizedPlatformMarket,
} from "./platforms";

test("Kalshi normalization parses *_fp fields, computes move24h, and keeps legacy fallback", () => {
  const futureClose = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const pastClose = new Date(Date.now() - 2 * 86_400_000).toISOString();

  const rawEvents: RawKalshiEvent[] = [
    {
      event_ticker: "KXBTCMINY-27JAN01",
      series_ticker: "KXBTCMINY",
      title: "How low will Bitcoin get in 2026?",
      category: "Crypto",
      markets: [
        {
          ticker: "KXBTCMINY-27JAN01-40000.00",
          yes_sub_title: "Below $40,000.00",
          status: "active",
          yes_bid_dollars: "0.5300",
          yes_ask_dollars: "0.5500",
          last_price_dollars: "0.5300",
          previous_price_dollars: "0.4000",
          // Zero legacy volume/open_interest fields — strictly *_fp schema
          volume_fp: "3203295.26",
          volume_24h_fp: "56439.21",
          open_interest_fp: "578529.69",
          close_time: futureClose,
        },
        {
          ticker: "KXBTCMINY-EXPIRED",
          yes_sub_title: "Below $30,000.00",
          status: "active",
          yes_bid_dollars: "0.2000",
          yes_ask_dollars: "0.2200",
          volume_fp: "50000.00",
          close_time: pastClose,
        },
      ],
    },
    {
      event_ticker: "KXFED-LEGACY",
      series_ticker: "KXFED",
      title: "Fed funds rate above 4.00% after Dec 2027?",
      category: "Economics",
      markets: [
        {
          ticker: "KXFED-LEGACY-T400",
          yes_sub_title: "Above 4.00%",
          status: "open",
          yes_bid: 80,
          yes_ask: 84,
          previous_price: 82,
          volume: 15_000,
          volume_24h: 2_500,
          open_interest: 9_000,
        },
      ],
    },
  ];

  const contracts = normalizeKalshiEvents(rawEvents);
  assert.equal(contracts.length, 2);

  const btc = contracts.find((c) => c.marketTicker === "KXBTCMINY-27JAN01-40000.00");
  assert.ok(btc);
  assert.equal(btc.probability, 0.54);
  assert.equal(btc.move24h, 0.14);
  assert.equal(btc.volume, 3203295.26);
  assert.equal(btc.volume24h, 56439.21);
  assert.equal(btc.openInterest, 578529.69);
  assert.equal(btc.url, "https://kalshi.com/markets/kxbtcminy");

  const legacy = contracts.find((c) => c.marketTicker === "KXFED-LEGACY-T400");
  assert.ok(legacy);
  assert.equal(legacy.probability, 0.82);
  // Delta 0.82 - 0.82 = 0 (< 0.005) -> null
  assert.equal(legacy.move24h, null);
  assert.equal(legacy.volume, 15_000);
  assert.equal(legacy.volume24h, 2_500);
  assert.equal(legacy.openInterest, 9_000);

  assert.ok(KALSHI_FINANCE_SERIES.includes("KXFEDDECISION"));
  assert.ok(KALSHI_FINANCE_SERIES.includes("KXBTCMINY"));
  assert.ok(KALSHI_FINANCE_SERIES.includes("KXRECSSNBER"));
});

test("Curation preserves flagship recurring AI/equities markets while blocking price-ladder churn", () => {
  // Flagship Polymarket markets tagged "recurring" MUST be kept.
  assert.equal(
    curate(
      ["tech", "ai", "openai", "anthropic", "recurring"],
      "Which company has best AI model end of 2026?"
    ).keep,
    true
  );
  assert.equal(
    curate(
      ["economy", "business", "finance", "big-tech", "recurring"],
      "Largest Company end of December 2026?"
    ).keep,
    true
  );
  assert.equal(
    curate(
      ["finance", "anthropic", "ai", "recurring"],
      "Will Anthropic’s valuation hit __ by December 31?"
    ).keep,
    true
  );
  assert.equal(
    curate(
      ["ai", "nvidia", "compute", "finance", "recurring"],
      "B300 average rental price in January 2027?"
    ).keep,
    true
  );

  // Intraday / price-ladder / sports churn MUST still be dropped.
  assert.equal(
    curate(["crypto", "crypto-prices", "recurring", "hit-price"], "Bitcoin above $100k?").keep,
    false
  );
  assert.equal(
    curate(["bitcoin", "multi-strikes", "recurring"], "Bitcoin above ___ on December 16?").keep,
    false
  );
  assert.equal(curate(["up-or-down", "5-min"], "BTC Up or Down in 5 minutes?").keep, false);
  assert.equal(curate(["hourly"], "ETH hourly close").keep, false);
  assert.equal(curate([], "What price will Bitcoin hit in December?").keep, false);
  assert.equal(
    curate(["Financials"], "S&P price range on Dec 18, 2026 at 4pm EST?").keep,
    false
  );
});

test("classifyFinanceRelevance cleanly separates direct, indirect, and non-investment noise", () => {
  const fed = classifyFinanceRelevance({ title: "Fed Decision in January?", tags: ["economy"] });
  assert.ok(fed);
  assert.equal(fed.relevance, "direct");
  assert.equal(fed.assetScope, "both");

  const btc = classifyFinanceRelevance({ title: "How low will Bitcoin get in 2026?" });
  assert.ok(btc);
  assert.equal(btc.relevance, "direct");
  assert.equal(btc.assetScope, "crypto");
  assert.ok(btc.matchedAssets.includes("BTC"));

  const aiModel = classifyFinanceRelevance({
    title: "Which company has best AI model end of 2026?",
    tags: ["ai", "tech"],
  });
  assert.ok(aiModel);
  assert.equal(aiModel.relevance, "direct");
  assert.equal(aiModel.assetScope, "us_equities");

  const tariffs = classifyFinanceRelevance({
    title: "Will the US impose 60% tariffs on China before July?",
  });
  assert.ok(tariffs);
  assert.equal(tariffs.relevance, "indirect");
  assert.equal(tariffs.assetScope, "both");

  const hormuz = classifyFinanceRelevance({
    title: "Will Iran close the Strait of Hormuz in 2026?",
  });
  assert.ok(hormuz);
  assert.equal(hormuz.relevance, "indirect");
  assert.ok(hormuz.matchedAssets.includes("OIL"));

  // Counter-examples: celebrity gossip, math trivia, sports, pop culture, local politics, personal blog.
  assert.equal(
    classifyFinanceRelevance({
      title: "How many Jensen Huang affairs will be reported by December 31?",
      tags: ["ai", "tech", "nvidia", "pop-culture", "finance", "celebrities"],
    }),
    null
  );
  assert.equal(
    classifyFinanceRelevance({
      title: "Anthropic announces a Millennium Prize solution by...?",
      tags: ["ai", "math", "science", "anthropic"],
    }),
    null
  );
  assert.equal(
    classifyFinanceRelevance({ title: "NBA Finals Game 1 Winner", category: "sports" }),
    null
  );
  assert.equal(
    classifyFinanceRelevance({ title: "Will Taylor Swift win Album of the Year at the Grammys?" }),
    null
  );
  assert.equal(
    classifyFinanceRelevance({ title: "Who will win the New York City Mayoral Election?" }),
    null
  );
  assert.equal(
    classifyFinanceRelevance({ title: "Will I think all AI hell broke loose by EOY 2027?" }),
    null
  );
  assert.equal(
    classifyFinanceRelevance({ title: "South Africa Annual Inflation 2026" }),
    null
  );
});

test("Manifold normalization enforces bettor/liquidity/binary/URL gates and play-money marking", () => {
  const futureMs = Date.now() + 30 * 86_400_000;
  const raw: RawManifoldMarket[] = [
    {
      id: "good-sp500",
      question: "Will the S&P 500 finish 2026 at 6850.00 or higher?",
      slug: "will-the-sp-500-finish-2026-at-6850",
      creatorUsername: "Jack1",
      url: "https://manifold.markets/Jack1/will-the-sp-500-finish-2026-at-6850",
      outcomeType: "BINARY",
      probability: 0.681,
      isResolved: false,
      closeTime: futureMs,
      uniqueBettorCount: 38,
      totalLiquidity: 1250,
      volume24Hours: 1149,
    },
    // Below bettor gate (24 < 25)
    {
      id: "thin-bettors",
      question: "US Recession in 2027?",
      url: "https://manifold.markets/u/us-recession-2027",
      outcomeType: "BINARY",
      probability: 0.27,
      isResolved: false,
      closeTime: futureMs,
      uniqueBettorCount: 24,
      totalLiquidity: 1000,
    },
    // Below liquidity gate (499 < 500)
    {
      id: "thin-liq",
      question: "Will Bitcoin reach $100,000 in 2027?",
      url: "https://manifold.markets/u/btc-100k",
      outcomeType: "BINARY",
      probability: 0.45,
      isResolved: false,
      closeTime: futureMs,
      uniqueBettorCount: 80,
      totalLiquidity: 499,
    },
    // Non-binary
    {
      id: "multi-choice",
      question: "Which company will have the highest market cap in 2027?",
      url: "https://manifold.markets/u/highest-cap",
      outcomeType: "MULTIPLE_CHOICE",
      probability: 0.5,
      isResolved: false,
      closeTime: futureMs,
      uniqueBettorCount: 100,
      totalLiquidity: 2000,
    },
    // Untrusted URL
    {
      id: "evil-url",
      question: "Will Bitcoin fall below $40,000 in 2026?",
      url: "https://manifold.markets.evil.com/phish",
      outcomeType: "BINARY",
      probability: 0.5,
      isResolved: false,
      closeTime: futureMs,
      uniqueBettorCount: 100,
      totalLiquidity: 2000,
    },
    // Personal opinion non-finance noise
    {
      id: "personal-blog",
      question: "Will I think all AI hell broke loose by EOY 2027?",
      url: "https://manifold.markets/u/ai-hell",
      outcomeType: "BINARY",
      probability: 0.35,
      isResolved: false,
      closeTime: futureMs,
      uniqueBettorCount: 170,
      totalLiquidity: 15000,
    },
  ];

  const normalized = normalizeManifoldMarkets(raw);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].id, "good-sp500");
  assert.equal(normalized[0].isPlayMoney, true);
  assert.equal(normalized[0].bettorCount, 38);
  assert.equal(normalized[0].manaLiquidity, 1250);
});

test("isTrustedPlatformUrl strictly validates https allowlist across platforms", () => {
  assert.equal(isTrustedPlatformUrl("https://polymarket.com/event/fed-jan", "polymarket"), true);
  assert.equal(isTrustedPlatformUrl("https://www.kalshi.com/markets/kxfeddecision", "kalshi"), true);
  assert.equal(isTrustedPlatformUrl("https://manifold.markets/Jack1/btc-40k", "manifold"), true);
  assert.equal(isTrustedPlatformUrl("https://kalshi.com/markets/kxfed"), true);

  // Reject mismatched platform, http, spoofed domains, credentials
  assert.equal(isTrustedPlatformUrl("https://kalshi.com/markets/kxfed", "polymarket"), false);
  assert.equal(isTrustedPlatformUrl("http://polymarket.com/event/fed-jan"), false);
  assert.equal(isTrustedPlatformUrl("https://polymarket.com.attacker.io/event/x"), false);
  assert.equal(isTrustedPlatformUrl("https://user:pass@kalshi.com/markets/kxfed"), false);
  assert.equal(isTrustedPlatformUrl("not-a-url"), false);
});

test("Cross-platform matching enforces strict same-option polarity, threshold, and date alignment", () => {
  const futureClose = new Date(Date.now() + 40 * 86_400_000).toISOString();

  // Direct unit checks on computeCrossPlatformMatchScore polarity invariants
  // 1) Fed Hike 25bps vs 25 bps increase -> MATCH
  assert.ok(
    computeCrossPlatformMatchScore(
      {
        title: "Fed Decision in January?",
        option: "25 bps increase",
        isBinary: false,
        endDate: futureClose,
      },
      {
        title: "Fed decision in Jan 2027?",
        option: "Hike 25bps",
        isBinary: false,
        endDate: futureClose,
      }
    ) >= 0.45
  );

  // 2) CRITICAL: Fed Cut 25bps vs Maintains OR Hike 25bps -> MUST BE 0!
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "Fed Decision in January?", option: "25 bps decrease", isBinary: false },
      { title: "Fed decision in Jan 2027?", option: "Fed maintains rate", isBinary: false }
    ),
    0
  );
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "Fed Decision in January?", option: "25 bps decrease", isBinary: false },
      { title: "Fed decision in Jan 2027?", option: "Hike 25bps", isBinary: false }
    ),
    0
  );

  // 3) CRITICAL: Below $40,000 vs Above $40,000 OR Below $55,000 -> MUST BE 0!
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "How low will Bitcoin get in 2026?", option: "Below $40,000.00", isBinary: false },
      { title: "Will Bitcoin go above $40,000 in 2026?", option: "Yes", isBinary: true }
    ),
    0
  );
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "How low will Bitcoin get in 2026?", option: "Below $40,000.00", isBinary: false },
      { title: "Will Bitcoin fall below $55,000 in 2026?", option: "Yes", isBinary: true }
    ),
    0
  );

  // 3b) CRITICAL adversarial polarity regressions:
  //     - "No recession in 2027?" vs "Recession in 2027?" -> MUST BE 0!
  //     - "Will BTC < $40k in 2026?" vs "Will BTC > $40k in 2026?" -> MUST BE 0!
  //     - OpenAI IPO "<$1T" vs ">$1T" -> MUST BE 0!
  //     - Fed "No change" vs "Fed maintains rate" MUST STILL MATCH (>= 0.45)!
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "No recession in 2027?", option: "Yes", isBinary: true },
      { title: "Recession in 2027?", option: "Yes", isBinary: true }
    ),
    0
  );
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "Will BTC < $40k in 2026?", option: "Yes", isBinary: true },
      { title: "Will BTC > $40k in 2026?", option: "Yes", isBinary: true }
    ),
    0
  );
  assert.equal(
    computeCrossPlatformMatchScore(
      { title: "What will OpenAI's IPO valuation be?", option: "<$1T", isBinary: false },
      { title: "What will OpenAI's IPO valuation be?", option: ">$1T", isBinary: false }
    ),
    0
  );
  assert.ok(
    computeCrossPlatformMatchScore(
      { title: "Fed Decision in April?", option: "No change", isBinary: false },
      { title: "Fed decision in Apr 2027?", option: "Fed maintains rate", isBinary: false }
    ) >= 0.45
  );

  // 4) End-to-end matchCrossPlatformQuotes test:
  //    - Poly Fed (25 bps increase 76.5%) pairs with Kalshi Hike 25bps (78.5%), NOT Maintains (20.5%)
  //    - Poly Binary Recession ("No" 72% / "Yes" 28%) aligns to "Yes" against Kalshi Yes (27.5%) -> spread 0.5pt, NOT 44.5pt!
  //    - Kalshi BTC < $40,000 (54.0%) pairs with Manifold BTC < $40,000 (52.8%) -> spread 1.2pt, MANA volume24hr=null!
  const polyFed: NormalizedPlatformMarket = {
    slug: "fed-decision-in-january",
    primaryPlatform: "polymarket",
    marketId: "poly-fed-1",
    category: "macro",
    title: "Fed Decision in January?",
    leadOption: "25 bps increase",
    leadProb: 0.765,
    move24h: -0.01,
    volume24hr: 1_230_000,
    liquidity: 2_440_000,
    openInterest: null,
    endDate: futureClose,
    sourceUrl: "https://polymarket.com/event/fed-decision-in-january",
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
        marketId: "poly-fed-1",
        title: "Fed Decision in January?",
        option: "25 bps increase",
        probability: 0.765,
        move24h: -0.01,
        volume24hr: 1_230_000,
        liquidity: 2_440_000,
        openInterest: null,
        isPlayMoney: false,
        bettorCount: null,
        url: "https://polymarket.com/event/fed-decision-in-january",
      },
    ],
    crossPlatformSpreadPt: null,
  };

  const polyRecessionNoLeads = {
    slug: "us-recession-2027",
    primaryPlatform: "polymarket" as const,
    marketId: "poly-rec-27",
    category: "macro" as const,
    title: "US Recession in 2027?",
    leadOption: "No",
    leadProb: 0.72,
    move24h: 0.02,
    volume24hr: 420_000,
    liquidity: 850_000,
    openInterest: null,
    endDate: futureClose,
    sourceUrl: "https://polymarket.com/event/us-recession-2027",
    isPlayMoney: false,
    bettorCount: null,
    hasDossier: true,
    relevance: "direct" as const,
    assetScope: "both" as const,
    matchedAssets: ["SPX", "BTC"],
    quotes: [
      {
        platform: "polymarket" as const,
        platformLabel: "Polymarket",
        marketId: "poly-rec-27",
        title: "US Recession in 2027?",
        option: "No",
        probability: 0.72,
        move24h: 0.02,
        volume24hr: 420_000,
        liquidity: 850_000,
        openInterest: null,
        isPlayMoney: false,
        bettorCount: null,
        url: "https://polymarket.com/event/us-recession-2027",
      },
    ],
    crossPlatformSpreadPt: null,
    _isBinary: true,
    _outcomes: [
      { option: "No", probability: 0.72, change: 0.02 },
      { option: "Yes", probability: 0.28, change: -0.02 },
    ],
  };

  const kalshiContracts = normalizeKalshiEvents([
    {
      event_ticker: "KXFEDDECISION-27JAN",
      series_ticker: "KXFEDDECISION",
      title: "Fed decision in Jan 2027?",
      category: "Economics",
      markets: [
        {
          ticker: "KXFEDDECISION-27JAN-H0",
          yes_sub_title: "Fed maintains rate",
          status: "active",
          yes_bid_dollars: "0.2000",
          yes_ask_dollars: "0.2100",
          volume_fp: "3320000.00",
          volume_24h_fp: "156444.01",
          open_interest_fp: "602000.00",
          close_time: futureClose,
        },
        {
          ticker: "KXFEDDECISION-27JAN-H25",
          yes_sub_title: "Hike 25bps",
          status: "active",
          yes_bid_dollars: "0.7800",
          yes_ask_dollars: "0.7900",
          previous_price_dollars: "0.7800",
          volume_fp: "1400328.44",
          volume_24h_fp: "156954.88",
          open_interest_fp: "762073.74",
          close_time: futureClose,
        },
      ],
    },
    {
      event_ticker: "KXRECSSNBER-27",
      series_ticker: "KXRECSSNBER",
      title: "US Recession in 2027?",
      category: "Economics",
      markets: [
        {
          ticker: "KXRECSSNBER-27",
          yes_sub_title: "Yes",
          status: "active",
          yes_bid_dollars: "0.2700",
          yes_ask_dollars: "0.2800",
          volume_fp: "1330000.00",
          volume_24h_fp: "12000.00",
          open_interest_fp: "450000.00",
          close_time: futureClose,
        },
      ],
    },
    {
      event_ticker: "KXBTCMINY-27JAN01",
      series_ticker: "KXBTCMINY",
      title: "How low will Bitcoin get in 2026?",
      category: "Crypto",
      markets: [
        {
          ticker: "KXBTCMINY-27JAN01-40000.00",
          yes_sub_title: "Below $40,000.00",
          status: "active",
          yes_bid_dollars: "0.5300",
          yes_ask_dollars: "0.5500",
          previous_price_dollars: "0.4000",
          volume_fp: "3203295.26",
          volume_24h_fp: "56439.21",
          open_interest_fp: "578529.69",
          close_time: futureClose,
        },
        {
          ticker: "KXBTCMINY-27JAN01-30000.00",
          yes_sub_title: "Below $30,000.00",
          status: "active",
          yes_bid_dollars: "0.1800",
          yes_ask_dollars: "0.2000",
          volume_fp: "950000.00",
          volume_24h_fp: "12000.00",
          open_interest_fp: "210000.00",
          close_time: futureClose,
        },
      ],
    },
  ]);

  const manifoldMarkets = normalizeManifoldMarkets([
    {
      id: "mf-btc-40k",
      question: "Will bitcoin's price go below $40,000 at any point during 2026?",
      url: "https://manifold.markets/ZlatkoJovicic/will-bitcoins-price-go-below-40000",
      outcomeType: "BINARY",
      probability: 0.528,
      isResolved: false,
      closeTime: Date.parse(futureClose),
      uniqueBettorCount: 103,
      totalLiquidity: 2500,
      volume24Hours: 800,
    },
  ]);

  const res = matchCrossPlatformQuotes({
    polymarket: [polyFed, polyRecessionNoLeads],
    kalshi: kalshiContracts,
    manifold: manifoldMarkets,
  });

  // Fed matched with Hike 25bps (0.785), spread = |78.5 - 76.5| = 2.0pt
  const fedOut = res.polymarket.find((m) => m.slug === "fed-decision-in-january");
  assert.ok(fedOut);
  assert.equal(fedOut.quotes.length, 2);
  assert.equal(fedOut.quotes[1].platform, "kalshi");
  assert.equal(fedOut.quotes[1].marketId, "KXFEDDECISION-27JAN-H25");
  assert.equal(fedOut.crossPlatformSpreadPt, 2.0);

  // Recession binary No-leader aligned to Yes (0.28 vs 0.275) -> spread = 0.5pt (NOT 44.5pt!)
  const recOut = res.polymarket.find((m) => m.slug === "us-recession-2027");
  assert.ok(recOut);
  assert.equal(recOut.quotes.length, 2);
  assert.equal(recOut.leadOption, "Yes");
  assert.equal(recOut.leadProb, 0.28);
  assert.equal(recOut.quotes[0].option, "Yes");
  assert.equal(recOut.quotes[0].probability, 0.28);
  assert.equal(recOut.crossPlatformSpreadPt, 0.5);

  // Kalshi standalone BTC < $40,000 matched with Manifold (0.54 vs 0.528 -> 1.2pt)
  // AND KXBTCMINY-27JAN01-30000.00 is collapsed (only 1 card for KXBTCMINY-27JAN01).
  assert.equal(res.kalshiStandalone.length, 1);
  const btcOut = res.kalshiStandalone[0];
  assert.equal(btcOut.marketId, "KXBTCMINY-27JAN01-40000.00");
  assert.equal(btcOut.quotes.length, 2);
  assert.equal(btcOut.quotes[1].platform, "manifold");
  assert.equal(btcOut.quotes[1].isPlayMoney, true);
  assert.equal(btcOut.quotes[1].volume24hr, null);
  assert.equal(btcOut.quotes[1].liquidity, null);
  assert.equal(btcOut.quotes[1].bettorCount, 103);
  assert.equal(btcOut.crossPlatformSpreadPt, 1.2);
  assert.equal(res.manifoldStandalone.length, 0);
});
