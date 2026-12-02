/** One authorized live contract check, using fictional public-style samples. */
import { config } from "dotenv";
import { mkdir, open, writeFile } from "node:fs/promises";
import { selectWithJev } from "../lib/focus/jev";
import { focusPreviewIssue } from "../lib/focus/preview";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  if (!process.env.TYPESAFE_API_KEY) {
    console.log("TypeSafe key is not configured. No network request was made.");
    process.exitCode = 2;
    return;
  }
  process.env.JEV_ENABLED = "1";
  const receiptPath = new URL("../qa/focus/live-jev-attempt.json", import.meta.url);
  await mkdir(new URL("../qa/focus/", import.meta.url), { recursive: true });
  // Exclusive creation enforces the user's single-attempt authorization.
  const lock = await open(receiptPath, "wx");
  const receipt: Record<string, unknown> = {
    startedAt: new Date().toISOString(),
    modelRequested: "jev-1.14.0",
    sample: "3 fictional markets, 1 topic; no DB access",
    authorization: "One request, USD 0.01 maximum; no retry",
    calls: 0,
  };
  await lock.writeFile(JSON.stringify(receipt, null, 2));
  await lock.close();
  const sample = {
    ...focusPreviewIssue,
    markets: focusPreviewIssue.markets.filter((market) => ["preview-1", "preview-5", "preview-7"].includes(market.marketId)),
  };
  try {
    const result = await selectWithJev(sample, ["macro"], async (url, init) => {
      if (url !== "https://api.typesafe.ai/v1/systemone" || receipt.calls !== 0) throw new Error("Request outside authorized scope");
      const bytes = Buffer.byteLength(String(init?.body), "utf8");
      if (bytes > 8192) throw new Error("Sample exceeds the authorized request budget");
      receipt.requestBytes = bytes;
      receipt.calls = 1;
      const response = await fetch(url, { ...init, redirect: "error" });
      receipt.httpStatus = response.status;
      return {
        ok: response.ok,
        async json() {
          const payload: unknown = await response.json();
          if (payload && typeof payload === "object") {
            const body = payload as Record<string, unknown>;
            if (typeof body.model === "string" && /^jev-[\d.]+$/.test(body.model)) receipt.modelReturned = body.model;
            if (body.answers && typeof body.answers === "object") {
              const answers = body.answers as Record<string, unknown>;
              // Retain only fixed question IDs and numeric scores for offline review.
              receipt.scores = Object.fromEntries(["m0_macro", "m1_macro", "m2_macro"].flatMap((key) => {
                const answer = answers[key];
                if (!answer || typeof answer !== "object") return [];
                const value = (answer as Record<string, unknown>).noul;
                return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? [[key, value]] : [];
              }));
            }
            if (body.usage && typeof body.usage === "object") {
              const usage = body.usage as Record<string, unknown>;
              receipt.usage = Object.fromEntries(Object.entries(usage).filter(([key, value]) => /token/.test(key) && typeof value === "number" && Number.isFinite(value)));
            }
          }
          return payload;
        },
      };
    });
    receipt.selection = result;
    receipt.contractPassed = result.available && receipt.modelReturned === "jev-1.14.0";
    receipt.sampleExpectationPassed = result.available && result.selection.candidateCount === 3 &&
      result.selection.items.length === 1 && result.selection.items[0].marketId === "preview-1";
    const usage = receipt.usage as Record<string, unknown> | undefined;
    if (typeof usage?.input_tokens === "number" && usage.input_tokens >= 0) {
      receipt.estimatedCostUsd = usage.input_tokens * 0.042 / 1_000_000;
      receipt.costBasis = "Official input-token price; output free; not invoice reconciliation";
    }
    receipt.passed = receipt.contractPassed && receipt.sampleExpectationPassed;
    if (!receipt.passed) process.exitCode = 1;
  } catch {
    receipt.passed = false;
    receipt.error = "Live check could not complete; no retry was attempted.";
    process.exitCode = 1;
  } finally {
    receipt.finishedAt = new Date().toISOString();
    await writeFile(receiptPath, JSON.stringify(receipt, null, 2));
    // Only a sanitized receipt is printed, never headers or provider errors.
    console.log(JSON.stringify(receipt, null, 2));
  }
}

main().catch(() => {
  console.log("Live check not started. A previous attempt may already exist; no retry is authorized.");
  process.exitCode = 1;
});
