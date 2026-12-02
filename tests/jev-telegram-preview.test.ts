import assert from "node:assert/strict";
import test from "node:test";

import { prepareJevTelegramPreview, validateHistoricalIssue } from "../scripts/prepare-jev-telegram-preview";
import { focusPreviewIssue } from "../lib/focus/preview";
import type { DailyIssue } from "../lib/types";

function historicalIssue(): DailyIssue {
  return {
    ...focusPreviewIssue,
    date: "2026-08-23",
    generatedAt: "2026-08-23T02:07:16.093Z",
    markets: focusPreviewIssue.markets.map((market, index) => ({
      ...market,
      rank: index + 1,
      sourceUrl: `https://polymarket.com/event/example-${index + 1}`,
    })).concat(focusPreviewIssue.markets.slice(0, 3).map((market, index) => ({
      ...market,
      marketId: `extra-${index + 1}`,
      slug: `extra-${index + 1}`,
      rank: index + 8,
      sourceUrl: `https://polymarket.com/event/extra-${index + 1}`,
    }))),
  };
}

function successfulBody() {
  return {
    model: "jev-1.14.0",
    usage: { input_tokens: 500 },
    answers: Object.fromEntries(Array.from({ length: 10 }, (_, index) => [
      [`m${index}_macro`, { type: "noul", noul: index === 0 ? 0.91 : 0.1 }],
      [`m${index}_ai`, { type: "noul", noul: index === 4 ? 0.92 : 0.1 }],
    ]).flat()),
  };
}

test("prepares an honest Jev-labelled historical preview using a mock response", async () => {
  let calls = 0;
  const result = await prepareJevTelegramPreview({
    issue: historicalIssue(), apiKey: "test-key",
    fetchImpl: async (url, init) => {
      calls += 1;
      assert.equal(url, "https://api.typesafe.ai/v1/systemone");
      const body = JSON.parse(String(init?.body)) as { model: string; state: unknown[]; questions: Record<string, unknown> };
      assert.equal(body.model, "jev-1.14.0");
      assert.equal(body.state.length, 10);
      assert.equal(Object.keys(body.questions).length, 20);
      return { ok: true, status: 200, json: async () => successfulBody() };
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.payload.mode, "jev");
  assert.equal(result.payload.preview, true);
  assert.deepEqual(result.payload.itemMarketIds, ["preview-1", "preview-5"]);
  assert.match(result.payload.text, /由 Jev 对已刊市场做相关性筛选/);
  assert.equal(result.estimatedCostUsd, 500 * 0.042 / 1_000_000);
});

test("invalid model or answers never produce a Jev-labelled preview", async () => {
  await assert.rejects(() => prepareJevTelegramPreview({
    issue: historicalIssue(), apiKey: "test-key",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ...successfulBody(), model: "jev-9.0.0" }) }),
  }));
  await assert.rejects(() => prepareJevTelegramPreview({
    issue: historicalIssue(), apiKey: "test-key",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ model: "jev-1.14.0", answers: {} }) }),
  }));
});

test("rejects a changed historical source set before a model request", () => {
  const issue = historicalIssue();
  issue.markets[0].sourceUrl = "https://example.test/event/not-allowed";
  assert.throws(() => validateHistoricalIssue(issue));
});

test("zero matches stay empty rather than filling the Jev preview with unrelated items", async () => {
  const body = successfulBody();
  for (const key of Object.keys(body.answers)) body.answers[key] = { type: "noul", noul: 0.1 };
  const result = await prepareJevTelegramPreview({
    issue: historicalIssue(), apiKey: "test-key",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => body }),
  });
  assert.deepEqual(result.payload.itemMarketIds, []);
  assert.match(result.payload.text, /没有满足展示条件的市场条目/);
});

test("transport failure is attempted once and cannot produce a Jev preview", async () => {
  let calls = 0;
  let attempted = 0;
  await assert.rejects(() => prepareJevTelegramPreview({
    issue: historicalIssue(), apiKey: "test-key",
    onMetadata: (metadata) => { attempted = Number(metadata.calls); },
    fetchImpl: async () => { calls += 1; throw new Error("Synthetic failure"); },
  }));
  assert.equal(calls, 1);
  assert.equal(attempted, 1);
});
