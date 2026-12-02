import assert from "node:assert/strict";
import test from "node:test";
import type { DailyIssue, DailyMarket } from "@/lib/types";
import { selectWithJev } from "@/lib/focus/jev";
import { prioritizeTopicCoverage, selectByCategory } from "@/lib/focus/select";
import { focusRequestSchema } from "@/lib/focus/types";

function market(overrides: Partial<DailyMarket> = {}): DailyMarket {
  return {
    rank: 1,
    marketId: "m1",
    slug: "m1",
    sourceUrl: "https://polymarket.com/event/m1",
    title: "Published market",
    category: "macro",
    volume: 1,
    volume24hr: 1,
    volume1wk: 1,
    liquidity: 1,
    endDate: null,
    leadingChange: null,
    move24h: null,
    headlineOption: null,
    surge: 1,
    isNew: false,
    role: "heat",
    heatScore: 1,
    badges: [],
    outcomes: [],
    analysis: { insight: "Published analysis", signal: "signal", risk: "risk" },
    ...overrides,
  };
}

function issue(markets: DailyMarket[]): DailyIssue {
  return {
    date: "2020-01-01",
    generatedAt: "2020-01-01T12:00:00.000Z",
    summary: "summary",
    briefing: null,
    macro: null,
    narrative: null,
    recap: null,
    news: null,
    modelId: "test",
    summaryModelId: "test",
    costUsd: 0,
    markets,
  };
}

function withJevEnabled(run: () => Promise<void>): Promise<void> {
  const enabled = process.env.JEV_ENABLED;
  const key = process.env.TYPESAFE_API_KEY;
  process.env.JEV_ENABLED = "1";
  process.env.TYPESAFE_API_KEY = "test-key";
  return run().finally(() => {
    if (enabled === undefined) delete process.env.JEV_ENABLED;
    else process.env.JEV_ENABLED = enabled;
    if (key === undefined) delete process.env.TYPESAFE_API_KEY;
    else process.env.TYPESAFE_API_KEY = key;
  });
}

test("category selection keeps edition rank, removes duplicates, and evaluates historical expiry at generatedAt", () => {
  const selection = selectByCategory(issue([
    market({ rank: 3, marketId: "later", slug: "later" }),
    market({ rank: 1, marketId: "old-but-published", slug: "old", endDate: "2020-01-02T00:00:00.000Z" }),
    market({ rank: 2, marketId: "duplicate-slug", slug: "old" }),
    market({ rank: 4, marketId: "expired-before-edition", slug: "expired", endDate: "2019-12-31T00:00:00.000Z" }),
    market({ rank: 5, marketId: "no-analysis", slug: "none", analysis: null }),
  ]), ["macro"]);
  assert.deepEqual(selection, {
    candidateCount: 2,
    items: [
      { marketId: "old-but-published", matchedTopics: ["macro"] },
      { marketId: "later", matchedTopics: ["macro"] },
    ],
  });
});

test("category selection does not fill unrelated topics", () => {
  const selection = selectByCategory(issue([market({ category: "macro" })]), ["politics"]);
  assert.deepEqual(selection, { candidateCount: 0, items: [] });
});

test("selection covers each selected topic with a match before filling by rank", () => {
  const selection = selectByCategory(issue([
    market({ rank: 1, marketId: "macro-1", slug: "macro-1", category: "macro" }),
    market({ rank: 2, marketId: "macro-2", slug: "macro-2", category: "macro" }),
    market({ rank: 3, marketId: "ai-1", slug: "ai-1", category: "ai" }),
  ]), ["macro", "ai"]);
  assert.deepEqual(selection.items.map((item) => item.marketId), ["macro-1", "ai-1", "macro-2"]);
});

test("coverage treats a multi-topic market as covering all of its matching topics", () => {
  const ranked = [
    { id: "macro-ai", matchedTopics: ["macro", "ai"] as const },
    { id: "macro-2", matchedTopics: ["macro"] as const },
    { id: "politics", matchedTopics: ["politics"] as const },
  ];
  assert.deepEqual(
    prioritizeTopicCoverage(ranked, ["macro", "ai", "politics"]).map((item) => item.id),
    ["macro-ai", "politics", "macro-2"],
  );
});

test("Jev remains disabled without explicit opt-in and never calls fetch", async () => {
  const enabled = process.env.JEV_ENABLED;
  const key = process.env.TYPESAFE_API_KEY;
  delete process.env.JEV_ENABLED;
  delete process.env.TYPESAFE_API_KEY;
  let calls = 0;
  const result = await selectWithJev(issue([market()]), ["macro"], async () => {
    calls += 1;
    throw new Error("must not be called");
  });
  assert.deepEqual(result, { available: false, reason: "not_configured" });
  assert.equal(calls, 0);
  if (enabled === undefined) delete process.env.JEV_ENABLED;
  else process.env.JEV_ENABLED = enabled;
  if (key === undefined) delete process.env.TYPESAFE_API_KEY;
  else process.env.TYPESAFE_API_KEY = key;
});

test("Jev validates all answers and sorts by relevance then edition rank", async () => {
  await withJevEnabled(async () => {
    const result = await selectWithJev(issue([
      market({ rank: 2, marketId: "macro", category: "macro" }),
      market({ rank: 1, marketId: "ai", slug: "ai", category: "ai" }),
      market({ rank: 3, marketId: "crypto", slug: "crypto", category: "crypto" }),
    ]), ["macro", "ai"], async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        model: string;
        state: Array<{ candidateId: string }>;
        questions: Record<string, { instructions: string }>;
      };
      assert.equal(body.model, "jev-1.14.0");
      assert.equal(body.state.length, 3);
      assert.deepEqual(body.state.map((candidate) => candidate.candidateId), ["m0", "m1", "m2"]);
      assert.equal(Object.keys(body.questions).length, 6);
      assert.match(body.questions.m0_macro.instructions, /ONLY candidateId m0/);
      assert.match(body.questions.m1_ai.instructions, /ONLY candidateId m1/);
      return { ok: true, json: async () => ({ answers: {
        m0_macro: { type: "noul", noul: 0.2 }, m0_ai: { type: "noul", noul: 0.8 },
        m1_macro: { type: "noul", noul: 0.8 }, m1_ai: { type: "noul", noul: 0.1 },
        m2_macro: { type: "noul", noul: 0.6 }, m2_ai: { type: "noul", noul: 0.2 },
      } }) };
    });
    assert.deepEqual(result, {
      available: true,
      selection: {
        candidateCount: 3,
        items: [
          { marketId: "macro", matchedTopics: ["macro"] },
          { marketId: "ai", matchedTopics: ["ai"] },
        ],
      },
    });
  });
});

test("Jev treats missing, NaN-like, injected invalid answers, and transport errors as unavailable", async () => {
  await withJevEnabled(async () => {
    const invalidResponses = [
      { answers: {} },
      { answers: { m0_macro: { type: "noul", noul: "NaN" } } },
      { answers: { m0_macro: { type: "injected", noul: 0.99 } } },
      { answers: { m0_macro: { type: "noul", noul: 0.9 }, attacker_key: { type: "noul", noul: 1 } } },
    ];
    for (const payload of invalidResponses) {
      const result = await selectWithJev(issue([market()]), ["macro"], async () => ({ ok: true, json: async () => payload }));
      assert.deepEqual(result, { available: false, reason: "unavailable" });
    }
    const failed = await selectWithJev(issue([market()]), ["macro"], async () => { throw new Error("timeout"); });
    assert.deepEqual(failed, { available: false, reason: "unavailable" });
    const aborted = await selectWithJev(
      issue([market()]),
      ["macro"],
      async (_url, init) => {
        assert.equal(init?.signal?.aborted, true);
        throw new DOMException("aborted", "AbortError");
      },
      AbortSignal.abort(),
    );
    assert.deepEqual(aborted, { available: false, reason: "unavailable" });
  });
});

test("Jev bounds candidate and state size before fetch", async () => {
  await withJevEnabled(async () => {
    let calls = 0;
    const neverFetch = async () => {
      calls += 1;
      throw new Error("must not fetch");
    };
    const manyMarkets = Array.from({ length: 41 }, (_, index) => market({ marketId: `m${index}`, slug: `m${index}`, rank: index }));
    assert.deepEqual(await selectWithJev(issue(manyMarkets), ["macro"], neverFetch), { available: false, reason: "unavailable" });
    assert.deepEqual(
      await selectWithJev(issue([market({ analysis: { insight: "x".repeat(32_001), signal: "signal", risk: "risk" } })]), ["macro"], neverFetch),
      { available: false, reason: "unavailable" },
    );
    assert.equal(calls, 0);
  });
});

test("invalid requests are rejected before any model selection can be attempted", () => {
  assert.equal(focusRequestSchema.safeParse({ date: "2020-02-30", topics: ["macro"] }).success, false);
  assert.equal(focusRequestSchema.safeParse({ date: "2020-01-01", topics: ["macro", "macro"] }).success, false);
  assert.equal(focusRequestSchema.safeParse({ date: "2020-01-01", topics: ["macro"], candidates: ["injected"] }).success, false);
  assert.equal(focusRequestSchema.safeParse({ date: "2020-01-01", topics: ["not-a-topic"] }).success, false);
});
