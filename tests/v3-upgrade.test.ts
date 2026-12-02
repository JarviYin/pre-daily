import assert from "node:assert/strict";
import test from "node:test";
import {
  extractKalshiProbability,
  matchKalshiBenchmarks,
  normalizeKalshiEvents,
  type RawKalshiEvent,
} from "@/lib/kalshi";
import { extractMarketSpread } from "@/lib/gamma";
import { computeSparklineGeometry } from "@/lib/sparkline";
import {
  aggregateMarketDossier,
  aggregateMarketHistories,
  aggregateTrackedMarkets,
  type RawHistoryItemRow,
} from "@/lib/market-history";
import { computeScorecardSummary } from "@/lib/scorecard";
import {
  buildAudioSegments,
  buildCardShareText,
  buildEditionShareText,
  formatOutcomeLabel,
  resolveMarketZhTitle,
} from "@/lib/bilingual";
import { isIsolatedLocalPreview, PREVIEW_ISSUES } from "@/lib/preview-fixtures";

test("Kalshi probability extraction handles cents, dollars, and wide spreads safely", () => {
  assert.equal(
    extractKalshiProbability({ yes_bid: 60, yes_ask: 64, last_price: 62 }),
    0.62
  );
  assert.equal(
    extractKalshiProbability({
      yes_bid_dollars: "0.44",
      yes_ask_dollars: "0.48",
      last_price_dollars: "0.46",
    }),
    0.46
  );
  // Wide spread (>25c) falls back to last_price rather than an untrustworthy midpoint.
  assert.equal(
    extractKalshiProbability({ yes_bid: 10, yes_ask: 80, last_price: 52 }),
    0.52
  );
  assert.equal(extractKalshiProbability({ yes_bid: 0, yes_ask: 0 }), null);
});

test("Kalshi normalization filters sports churn and matches only aligned horizons & polarity", () => {
  const rawEvents: RawKalshiEvent[] = [
    {
      event_ticker: "KXFED-26DEC",
      series_ticker: "KXFED",
      title: "Will the Fed decrease interest rates by 25 bps in December 2026?",
      category: "Economics",
      markets: [
        {
          ticker: "KXFED-26DEC-C25",
          yes_sub_title: "25 bps decrease",
          status: "open",
          yes_bid: 61,
          yes_ask: 65,
          volume: 55_000,
        },
      ],
    },
    {
      event_ticker: "KXFED-27MAR",
      series_ticker: "KXFED",
      title: "Will the Fed decrease interest rates by 25 bps in March 2027?",
      category: "Economics",
      markets: [
        {
          ticker: "KXFED-27MAR-C25",
          yes_sub_title: "25 bps decrease",
          status: "open",
          yes_bid: 40,
          yes_ask: 44,
          volume: 25_000,
        },
      ],
    },
    {
      event_ticker: "KXNBA-GAME",
      series_ticker: "NBA",
      title: "NBA Finals Game 1 Winner",
      category: "Sports",
      markets: [
        {
          ticker: "KXNBA-1",
          status: "open",
          yes_bid: 50,
          yes_ask: 52,
          volume: 99_000,
        },
      ],
    },
  ];

  const contracts = normalizeKalshiEvents(rawEvents);
  // NBA sports event must be dropped by curate().
  assert.equal(contracts.length, 2);

  const { bySlug, pairs } = matchKalshiBenchmarks(
    [
      {
        slug: "fed-dec-2026",
        title: "Will the Fed decrease interest rates by 25 bps in December 2026?",
        outcomes: [
          { option: "25 bps decrease", probability: 0.67 },
          { option: "No change", probability: 0.33 },
        ],
      },
      // Negated question must NOT match affirmative Kalshi contract!
      {
        slug: "fed-not-cut-dec-2026",
        title: "Will the Fed NOT decrease interest rates in December 2026?",
        outcomes: [
          { option: "Yes", probability: 0.33 },
          { option: "No", probability: 0.67 },
        ],
      },
      // Different month (June 2026) must NOT match Dec 2026 or Mar 2027!
      {
        slug: "fed-jun-2026",
        title: "Will the Fed decrease interest rates by 25 bps in June 2026?",
        outcomes: [
          { option: "25 bps decrease", probability: 0.2 },
          { option: "No change", probability: 0.8 },
        ],
      },
    ],
    contracts
  );

  assert.equal(bySlug.size, 1);
  assert.equal(pairs.length, 1);
  const matched = bySlug.get("fed-dec-2026");
  assert.ok(matched);
  assert.equal(matched.marketTicker, "KXFED-26DEC-C25");
  assert.equal(matched.probability, 0.63);
  assert.equal(matched.spreadPt, 4.0);
});

test("Gamma spread extraction validates orderbook bounds", () => {
  assert.equal(extractMarketSpread({ spread: 0.012 }), 0.012);
  assert.equal(extractMarketSpread({ bestBid: "0.61", bestAsk: "0.63" }), 0.02);
  assert.equal(extractMarketSpread({ bestBid: 0.7, bestAsk: 0.6 }), null);
  assert.equal(extractMarketSpread({ spread: 0.85 }), null);
});

test("Sparkline geometry enforces minimum 10pt visual span and detects direction", () => {
  assert.equal(computeSparklineGeometry([{ date: "2026-11-01", prob: 0.5 }]), null);

  const up = computeSparklineGeometry(
    [
      { date: "2026-11-01", prob: 0.42 },
      { date: "2026-11-02", prob: 0.5 },
      { date: "2026-11-03", prob: 0.61 },
    ],
    100,
    30
  );
  assert.ok(up);
  assert.equal(up.dir, "up");
  assert.equal(up.points.length, 3);
  assert.ok(up.points[2].y < up.points[0].y);
  assert.match(up.linePath, /^M/);

  // Tiny 0.2pt wiggle stays "flat" and sits near vertical center instead of spanning 0..height.
  const flat = computeSparklineGeometry(
    [
      { date: "2026-11-01", prob: 0.500 },
      { date: "2026-11-02", prob: 0.502 },
    ],
    100,
    40,
    2,
    4
  );
  assert.ok(flat);
  assert.equal(flat.dir, "flat");
  assert.ok(Math.abs(flat.points[0].y - flat.points[1].y) < 3);
});

test("Longitudinal market history & dossier aggregators compute multi-day trajectories", () => {
  const sampleRows: RawHistoryItemRow[] = [
    {
      issueDate: "2026-11-03",
      rank: 1,
      marketId: "m1",
      slug: "openai-ipo",
      sourceUrl: "https://polymarket.com/event/openai-ipo",
      title: "Will OpenAI file for IPO in 2027?",
      category: "ai",
      volume: 5_000_000,
      volume24hr: 900_000,
      liquidity: 1_200_000,
      endDate: "2027-12-31",
      leadingChange: 0.08,
      move24h: 0.08,
      surge: 2.2,
      role: "hero",
      badges: ["异动", "放量"],
      outcomes: [
        { option: "Yes", probability: 0.58, change: 0.08 },
        { option: "No", probability: 0.42, change: -0.08 },
      ],
      analysis: {
        zhTitle: "OpenAI 是否会在 2027 年递交 IPO？",
        insight: "概率升至 58%",
        signal: "偏多 AI 一级估值",
        risk: "流动性较高",
      },
    },
    {
      issueDate: "2026-11-01",
      rank: 3,
      marketId: "m1",
      slug: "openai-ipo",
      sourceUrl: "https://polymarket.com/event/openai-ipo",
      title: "Will OpenAI file for IPO in 2027?",
      category: "ai",
      volume: 4_100_000,
      volume24hr: 400_000,
      liquidity: 1_000_000,
      endDate: "2027-12-31",
      leadingChange: 0.02,
      move24h: 0.02,
      surge: 1.1,
      role: "heat",
      badges: [],
      outcomes: [
        { option: "No", probability: 0.56 },
        { option: "Yes", probability: 0.44 },
      ],
      analysis: {
        insight: "否占 56%",
        signal: "观望",
        risk: "远期市场",
      },
    },
  ];

  const histMap = aggregateMarketHistories(sampleRows);
  const pts = histMap.get("openai-ipo");
  assert.ok(pts);
  assert.deepEqual(
    pts.map((p) => p.date),
    ["2026-11-01", "2026-11-03"]
  );

  const dossier = aggregateMarketDossier("openai-ipo", sampleRows);
  assert.ok(dossier);
  assert.equal(dossier.appearances.length, 2);
  assert.equal(dossier.firstSeen, "2026-11-01");
  assert.equal(dossier.lastSeen, "2026-11-03");
  assert.equal(dossier.zhTitle, "OpenAI 是否会在 2027 年递交 IPO？");
  // Even though "No" led on 11-01 (0.56) and "Yes" led on 11-03 (0.58), netChange
  // tracks "Yes" across both dates: 0.58 - 0.44 = +0.14!
  assert.ok(Math.abs(dossier.netChange - 0.14) < 1e-9);
  assert.equal(dossier.topicSlug, "tech-ipo");

  const directory = aggregateTrackedMarkets(sampleRows);
  assert.equal(directory.length, 1);
  assert.equal(directory[0].appearances, 2);
  assert.equal(directory[0].leadProb, 0.58);
});

test("Scorecard summary pairs each issue with its next-day recap and computes honest hitRate", () => {
  const scorecard = computeScorecardSummary([
    {
      date: "2026-11-01",
      summary: "Day 1 summary",
      narrative: { thesis: "Day 1 thesis", pillars: [], counterView: "", watch: "" },
      recap: null,
    },
    {
      date: "2026-11-02",
      summary: "Day 2 summary",
      narrative: { thesis: "Day 2 thesis", pillars: [], counterView: "", watch: "" },
      recap: { prevDate: "2026-11-01", verdict: "hit", summary: "Day 1 hit", detail: "+5pt" },
    },
    {
      date: "2026-11-03",
      summary: "Day 3 summary",
      narrative: null,
      recap: { prevDate: "2026-11-02", verdict: "pending", summary: "Day 2 pending", detail: "<1pt" },
    },
    {
      date: "2026-11-04",
      summary: "Day 4 summary",
      narrative: null,
      recap: { prevDate: "2026-11-03", verdict: "miss", summary: "Day 3 miss", detail: "-4pt" },
    },
  ]);

  assert.equal(scorecard.totalIssues, 4);
  assert.equal(scorecard.auditedIssues, 3);
  assert.equal(scorecard.hitCount, 1);
  assert.equal(scorecard.missCount, 1);
  assert.equal(scorecard.pendingCount, 1);
  assert.equal(scorecard.resolvedCount, 2);
  assert.equal(scorecard.hitRate, 0.5);
  // Newest first; latest day (11-04) has no next-day audit yet ⇒ "unreviewed"
  assert.equal(scorecard.entries[0].issueDate, "2026-11-04");
  assert.equal(scorecard.entries[0].verdict, "unreviewed");
  assert.equal(scorecard.entries[3].issueDate, "2026-11-01");
  assert.equal(scorecard.entries[3].verdict, "hit");
  assert.equal(scorecard.entries[3].auditDate, "2026-11-02");
});

test("Bilingual formatters, share builders, and audio segments never fabricate and stay faithful", () => {
  assert.equal(formatOutcomeLabel("Yes"), "是 (Yes)");
  assert.equal(formatOutcomeLabel("25 bps decrease"), "降息 25bp");
  assert.equal(formatOutcomeLabel("Google"), "Google");

  const sample = PREVIEW_ISSUES[2];
  assert.ok(sample);
  const share = buildEditionShareText(sample, "https://www.pre-daily.com");
  assert.match(share, /Prediction Daily/);
  assert.match(share, /https:\/\/www\.pre-daily\.com\/daily\/2026-11-03/);

  const cardShare = buildCardShareText(
    sample.markets[0],
    sample.date,
    "https://www.pre-daily.com",
    sample.markets[0].analysis?.zhTitle
  );
  assert.match(cardShare, /Kalshi/);
  assert.match(cardShare, /\/market\/fed-decision-in-december-preview/);

  const segments = buildAudioSegments(sample);
  assert.ok(segments.length >= 4);
  assert.ok(segments.every((s) => s.text.length > 10));

  assert.equal(
    resolveMarketZhTitle({
      slug: "x",
      title: "Same Title",
      analysis: { insight: "a", signal: "b", risk: "c" },
    }),
    null
  );
});

test("Preview fixture guard is strictly disabled in production or when DATABASE_URL exists", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevPreview = process.env.PREDAILY_LOCAL_PREVIEW;
  const prevDb = process.env.DATABASE_URL;
  try {
    Object.defineProperty(process.env, "NODE_ENV", {
      configurable: true,
      enumerable: true,
      value: "production",
      writable: true,
    });
    process.env.PREDAILY_LOCAL_PREVIEW = "1";
    delete process.env.DATABASE_URL;
    assert.equal(isIsolatedLocalPreview(), false);

    Object.defineProperty(process.env, "NODE_ENV", {
      configurable: true,
      enumerable: true,
      value: "development",
      writable: true,
    });
    process.env.DATABASE_URL = "postgres://real-db";
    assert.equal(isIsolatedLocalPreview(), false);

    delete process.env.DATABASE_URL;
    assert.equal(isIsolatedLocalPreview(), true);
  } finally {
    Object.defineProperty(process.env, "NODE_ENV", {
      configurable: true,
      enumerable: true,
      value: prevNodeEnv,
      writable: true,
    });
    if (prevPreview === undefined) delete process.env.PREDAILY_LOCAL_PREVIEW;
    else process.env.PREDAILY_LOCAL_PREVIEW = prevPreview;
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
  }
});
