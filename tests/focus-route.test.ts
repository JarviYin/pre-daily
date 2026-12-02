import assert from "node:assert/strict";
import test, { after } from "node:test";
import { POST } from "@/app/api/focus/route";
import { focusPreviewIssue } from "@/lib/focus/preview";

const previousEnvironment = {
  nodeEnv: process.env.NODE_ENV,
  preview: process.env.PREDAILY_LOCAL_PREVIEW,
  enabled: process.env.JEV_ENABLED,
  apiKey: process.env.TYPESAFE_API_KEY,
};
const originalFetch = globalThis.fetch;
let fetchCalls = 0;

Object.defineProperty(process.env, "NODE_ENV", { configurable: true, enumerable: true, value: "test", writable: true });
process.env.PREDAILY_LOCAL_PREVIEW = "1";
process.env.JEV_ENABLED = "1";
process.env.TYPESAFE_API_KEY = "test-only-key";
globalThis.fetch = (async () => {
  fetchCalls += 1;
  throw new Error("preview route must not call Jev");
}) as typeof fetch;

after(() => {
  globalThis.fetch = originalFetch;
  if (previousEnvironment.nodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
  else Object.defineProperty(process.env, "NODE_ENV", { configurable: true, enumerable: true, value: previousEnvironment.nodeEnv, writable: true });
  if (previousEnvironment.preview === undefined) delete process.env.PREDAILY_LOCAL_PREVIEW;
  else process.env.PREDAILY_LOCAL_PREVIEW = previousEnvironment.preview;
  if (previousEnvironment.enabled === undefined) delete process.env.JEV_ENABLED;
  else process.env.JEV_ENABLED = previousEnvironment.enabled;
  if (previousEnvironment.apiKey === undefined) delete process.env.TYPESAFE_API_KEY;
  else process.env.TYPESAFE_API_KEY = previousEnvironment.apiKey;
});

function post(body: unknown, extraHeaders: HeadersInit = {}): Promise<Response> {
  return POST(new Request("https://focus.test/api/focus", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "focus.test",
      origin: "https://focus.test",
      "x-forwarded-for": `test-${Math.random()}`,
      ...extraHeaders,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

test("focus route rejects untrusted or oversized input before reading a preview issue", async () => {
  const date = focusPreviewIssue.date;
  const badOrigin = await post({ date, topics: ["macro"] }, { origin: "https://attacker.test" });
  assert.equal(badOrigin.status, 403);

  const oversized = await post("x".repeat(4_097));
  assert.equal(oversized.status, 400);

  const badCalendar = await post({ date: "2026-02-30", topics: ["macro"] });
  assert.equal(badCalendar.status, 400);

  const injectedCandidates = await post({ date, topics: ["macro"], candidates: ["not-authoritative"] });
  assert.equal(injectedCandidates.status, 400);
  assert.equal(fetchCalls, 0);
});

test("focus route returns 404 only when the requested preview edition is absent", async () => {
  const response = await post({ date: "2026-11-02", topics: ["macro"] });
  assert.equal(response.status, 404);
  assert.equal(fetchCalls, 0);
});

test("preview is always category mode despite Jev opt-in and never leaks a cached Jev result", async () => {
  const response = await post({ date: focusPreviewIssue.date, topics: ["macro"] });
  assert.equal(response.status, 200);
  const result = await response.json() as { mode: string; reason?: string; date: string; generatedAt: string; candidateCount: number };
  assert.deepEqual(
    { mode: result.mode, reason: result.reason, date: result.date, generatedAt: result.generatedAt, candidateCount: result.candidateCount },
    { mode: "category", reason: "preview", date: focusPreviewIssue.date, generatedAt: focusPreviewIssue.generatedAt, candidateCount: 2 },
  );
  assert.equal(fetchCalls, 0);
});

test("cache key follows generatedAt, category, and analysis changes in the authoritative issue", async () => {
  const first = focusPreviewIssue.markets[0];
  const originalGeneratedAt = focusPreviewIssue.generatedAt;
  const originalCategory = first.category;
  const originalAnalysis = first.analysis;
  try {
    const baseline = await post({ date: focusPreviewIssue.date, topics: ["macro"] });
    assert.equal((await baseline.json() as { candidateCount: number }).candidateCount, 2);

    focusPreviewIssue.generatedAt = "2026-11-03T00:01:00.000Z";
    const regenerated = await post({ date: focusPreviewIssue.date, topics: ["macro"] });
    assert.equal((await regenerated.json() as { generatedAt: string }).generatedAt, focusPreviewIssue.generatedAt);

    focusPreviewIssue.generatedAt = originalGeneratedAt;
    first.category = "politics";
    const recategorized = await post({ date: focusPreviewIssue.date, topics: ["macro"] });
    assert.equal((await recategorized.json() as { candidateCount: number }).candidateCount, 1);

    first.category = originalCategory;
    first.analysis = null;
    const analysisChanged = await post({ date: focusPreviewIssue.date, topics: ["macro"] });
    assert.equal((await analysisChanged.json() as { candidateCount: number }).candidateCount, 1);
    assert.equal(fetchCalls, 0);
  } finally {
    focusPreviewIssue.generatedAt = originalGeneratedAt;
    first.category = originalCategory;
    first.analysis = originalAnalysis;
  }
});
