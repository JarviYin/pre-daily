/**
 * Prepares a Jev-selected historical channel sample. Importing this module has
 * no side effects; only `--run` loads a key or opens the model network request.
 */
import { createHash } from "node:crypto";
import { mkdir, open, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { selectWithJev } from "../lib/focus/jev";
import { formatTelegramFocusPush, type TelegramFocusPush } from "../lib/telegram-focus";
import type { DailyIssue } from "../lib/types";

const ISSUE_DATE = "2026-08-23";
const MODEL = "jev-1.14.0";
const MAX_CANDIDATES = 10;
const MAX_REQUEST_BYTES = 32_000;
const INPUT_USD_PER_MILLION = 0.042;
const sourcePath = new URL("../qa/focus/push-source.json", import.meta.url);
const receiptPath = new URL("../qa/focus/channel-jev-attempt.json", import.meta.url);
const outputPath = new URL("../qa/focus/telegram-jev-preview.json", import.meta.url);
const textPath = new URL("../qa/focus/telegram-jev-preview.txt", import.meta.url);

type FetchResponse = { ok: boolean; status: number; json(): Promise<unknown> };
export type FetchLike = (url: string, init?: RequestInit) => Promise<FetchResponse>;
type ScoreMap = Record<string, number>;

export type JevChannelResult = {
  payload: TelegramFocusPush;
  httpStatus: number;
  modelReturned: string;
  usage: Record<string, number>;
  scores: ScoreMap;
  requestBytes: number;
  estimatedCostUsd: number | null;
};

function fail(message: string): never { throw new Error(message); }

function expectedScoreKeys(): string[] {
  return Array.from({ length: MAX_CANDIDATES }, (_, index) => [
    `m${index}_macro`, `m${index}_ai`,
  ]).flat();
}

function isPublicPolymarketEvent(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "polymarket.com" &&
      /^\/event\/[^/]+/.test(url.pathname) && !url.username && !url.password;
  } catch { return false; }
}

export function validateHistoricalIssue(value: unknown): DailyIssue {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Historical issue is invalid.");
  const issue = value as DailyIssue;
  if (issue.date !== ISSUE_DATE || !Array.isArray(issue.markets) || issue.markets.length > MAX_CANDIDATES) {
    fail("Historical issue is outside the approved sample.");
  }
  if (issue.markets.length !== MAX_CANDIDATES || issue.markets.some((market) => !isPublicPolymarketEvent(market.sourceUrl))) {
    fail("Historical issue does not have the approved public source set.");
  }
  return issue;
}

function numericUsage(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries: Array<[string, number]> = [];
  for (const [key, number] of Object.entries(value as Record<string, unknown>)) {
    if (/token/i.test(key) && typeof number === "number" && Number.isFinite(number) && number >= 0) entries.push([key, number]);
  }
  return Object.fromEntries(entries);
}

function readScores(value: unknown): ScoreMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const answers = (value as { answers?: unknown }).answers;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return {};
  return Object.fromEntries(expectedScoreKeys().flatMap((key) => {
    const answer = (answers as Record<string, unknown>)[key];
    const noul = answer && typeof answer === "object" && !Array.isArray(answer)
      ? (answer as { noul?: unknown }).noul : undefined;
    return typeof noul === "number" && Number.isFinite(noul) && noul >= 0 && noul <= 1 ? [[key, noul]] : [];
  }));
}

function payloadHash(payload: TelegramFocusPush): string {
  return createHash("sha256")
    .update(JSON.stringify({ text: payload.text, inlineKeyboard: payload.inlineKeyboard, mode: payload.mode, preview: payload.preview }))
    .digest("hex");
}

/** CLI orchestration with mockable transport; never writes environment files. */
export async function prepareJevTelegramPreview(input: {
  issue: DailyIssue;
  apiKey: string;
  fetchImpl: FetchLike;
  onMetadata?: (metadata: Record<string, unknown>) => void;
}): Promise<JevChannelResult> {
  const issue = validateHistoricalIssue(input.issue);
  if (!input.apiKey.trim()) fail("TypeSafe key is not configured.");
  const priorEnabled = process.env.JEV_ENABLED;
  const priorKey = process.env.TYPESAFE_API_KEY;
  process.env.JEV_ENABLED = "1";
  process.env.TYPESAFE_API_KEY = input.apiKey;
  let httpStatus = 0;
  let modelReturned = "";
  let usage: Record<string, number> = {};
  let scores: ScoreMap = {};
  let requestBytes = 0;
  let calls = 0;
  const reportMetadata = () => input.onMetadata?.({ calls, httpStatus, modelReturned, usage, scores, requestBytes });
  try {
    const result = await selectWithJev(issue, ["macro", "ai"], async (url, init) => {
      if (url !== "https://api.typesafe.ai/v1/systemone" || calls !== 0) fail("Request target is outside approved scope.");
      requestBytes = Buffer.byteLength(String(init?.body), "utf8");
      if (requestBytes > MAX_REQUEST_BYTES) fail("Request exceeds the approved size.");
      calls += 1;
      reportMetadata();
      const response = await input.fetchImpl(url, { ...init, redirect: "error" });
      httpStatus = response.status;
      reportMetadata();
      return {
        ok: response.ok,
        async json() {
          const body = await response.json();
          if (body && typeof body === "object" && !Array.isArray(body)) {
            const record = body as Record<string, unknown>;
            modelReturned = typeof record.model === "string" && /^jev-[\d.]+$/.test(record.model) ? record.model : "unrecognized";
            usage = numericUsage(record.usage);
            scores = readScores(body);
            reportMetadata();
          }
          return body;
        },
      };
    });
    if (!result.available || modelReturned !== MODEL || Object.keys(scores).length !== expectedScoreKeys().length) {
      fail("Jev response did not meet the approved contract.");
    }
    const payload = formatTelegramFocusPush({
      issue,
      items: result.selection.items,
      mode: "jev",
      siteUrl: "https://www.pre-daily.com",
      preview: true,
    });
    const inputTokens = usage.input_tokens;
    return {
      payload,
      httpStatus,
      modelReturned,
      usage,
      scores,
      requestBytes,
      estimatedCostUsd: typeof inputTokens === "number" ? inputTokens * INPUT_USD_PER_MILLION / 1_000_000 : null,
    };
  } finally {
    if (priorEnabled === undefined) delete process.env.JEV_ENABLED; else process.env.JEV_ENABLED = priorEnabled;
    if (priorKey === undefined) delete process.env.TYPESAFE_API_KEY; else process.env.TYPESAFE_API_KEY = priorKey;
  }
}

async function loadIssue(): Promise<DailyIssue> {
  const raw = await readFile(sourcePath, "utf8");
  return validateHistoricalIssue(JSON.parse(raw));
}

async function createReceipt() {
  await mkdir(new URL("../qa/focus/", import.meta.url), { recursive: true });
  const handle = await open(receiptPath, "wx");
  const receipt: Record<string, unknown> = { startedAt: new Date().toISOString(), status: "started", modelRequested: MODEL, issueDate: ISSUE_DATE };
  await handle.writeFile(JSON.stringify(receipt, null, 2));
  await handle.close();
  return receipt;
}

async function saveReceipt(receipt: Record<string, unknown>) {
  receipt.finishedAt = new Date().toISOString();
  await writeFile(receiptPath, JSON.stringify(receipt, null, 2));
}

async function main() {
  const run = process.argv.length === 3 && process.argv[2] === "--run";
  if (!run && process.argv.length > 2) fail("Use no arguments for dry run or --run for one authorized request.");
  const issue = await loadIssue();
  if (!run) {
    console.log(JSON.stringify({ dryRun: true, issueDate: issue.date, candidateCount: issue.markets.length, modelRequestMade: false }));
    return;
  }
  config({ path: [".env.local", ".env"], quiet: true });
  const apiKey = process.env.TYPESAFE_API_KEY;
  if (!apiKey) fail("TypeSafe key is not configured; no request was made.");
  const receipt = await createReceipt();
  try {
    const result = await prepareJevTelegramPreview({
      issue,
      apiKey,
      onMetadata: (metadata) => { Object.assign(receipt, metadata); },
      fetchImpl: async (url, init) => {
        const response = await fetch(url, init);
        return { ok: response.ok, status: response.status, json: () => response.json() };
      },
    });
    if (result.estimatedCostUsd !== null && result.estimatedCostUsd > 0.01) fail("Model usage exceeded the approved cost cap.");
    await writeFile(outputPath, JSON.stringify(result.payload, null, 2));
    await writeFile(textPath, result.payload.text);
    receipt.status = "verified";
    receipt.passed = true;
    receipt.httpStatus = result.httpStatus;
    receipt.modelReturned = result.modelReturned;
    receipt.usage = result.usage;
    receipt.estimatedCostUsd = result.estimatedCostUsd;
    receipt.scores = result.scores;
    receipt.requestBytes = result.requestBytes;
    receipt.payloadHash = payloadHash(result.payload);
    receipt.itemMarketIds = result.payload.itemMarketIds;
  } catch {
    receipt.status = "failed";
    receipt.passed = false;
    receipt.error = "Jev channel preview could not be verified; no retry was sent.";
  }
  await saveReceipt(receipt);
  console.log(JSON.stringify({ status: receipt.status, passed: receipt.passed, issueDate: ISSUE_DATE }));
  if (!receipt.passed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(() => { console.error("Jev channel preview did not run; no retry was sent."); process.exitCode = 1; });
}
