import { readFocusIssue } from "@/lib/focus/source";
import { selectWithJev } from "@/lib/focus/jev";
import { selectByCategory } from "@/lib/focus/select";
import { focusRequestSchema, type FocusRequest, type FocusResponse } from "@/lib/focus/types";
import type { DailyIssue } from "@/lib/types";

const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 100;
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const MAX_RATE_LIMIT_ENTRIES = 500;
const MAX_REQUEST_BYTES = 4_096;

const responseCache = new Map<string, { expiresAt: number; response: FocusResponse }>();
const inFlight = new Map<string, Promise<FocusResponse>>();
const rateLimits = new Map<string, { startedAt: number; count: number }>();

function json(body: FocusResponse | { error: string }, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "private, max-age=60" } });
}

async function readJsonBody(request: Request): Promise<unknown | null> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0]?.trim();
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Local process guard only: serverless instances do not share this budget. */
function isRateLimited(request: Request, now = Date.now()): boolean {
  const key = clientKey(request);
  const prior = rateLimits.get(key);
  if (!prior || now - prior.startedAt >= RATE_WINDOW_MS) {
    if (rateLimits.size >= MAX_RATE_LIMIT_ENTRIES) rateLimits.delete(rateLimits.keys().next().value!);
    rateLimits.set(key, { startedAt: now, count: 1 });
    return false;
  }
  prior.count += 1;
  return prior.count > MAX_REQUESTS_PER_WINDOW;
}

function stableHash(input: string): string {
  let hash = 2_166_136_261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36);
}

function editionFingerprint(issue: DailyIssue): string {
  return stableHash(issue.markets.map((market) => [
    market.marketId,
    market.slug,
    market.rank,
    market.endDate ?? "",
    market.title,
    market.category,
    market.analysis?.insight ?? "",
    market.analysis?.signal ?? "",
    market.analysis?.trade ?? "",
    market.analysis?.risk ?? "",
  ].join("\u001f")).join("\u001e"));
}

function cacheKey(request: FocusRequest, issue: DailyIssue): string {
  return `${issue.date}:${issue.generatedAt}:${editionFingerprint(issue)}:${[...request.topics].sort().join(",")}`;
}

function readCached(key: string, now = Date.now()): FocusResponse | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    responseCache.delete(key);
    return null;
  }
  return entry.response;
}

function cache(key: string, response: FocusResponse): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) responseCache.delete(responseCache.keys().next().value!);
  responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, response });
}

async function buildResponse(request: FocusRequest, issue: DailyIssue, preview: boolean): Promise<FocusResponse> {
  if (preview) {
    const selection = selectByCategory(issue, request.topics);
    return { date: issue.date, generatedAt: issue.generatedAt, mode: "category", reason: "preview", ...selection };
  }

  const jev = await selectWithJev(issue, request.topics);
  if (jev.available) {
    return { date: issue.date, generatedAt: issue.generatedAt, mode: "jev", ...jev.selection };
  }

  const selection = selectByCategory(issue, request.topics);
  return { date: issue.date, generatedAt: issue.generatedAt, mode: "category", reason: jev.reason, ...selection };
}

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: "same-origin request required" }, 403);

  const body = await readJsonBody(request);
  if (body === null) return json({ error: "invalid JSON or oversized request" }, 400);
  const parsed = focusRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "invalid request" }, 400);

  let issue: DailyIssue | null;
  let preview: boolean;
  try {
    ({ issue, preview } = await readFocusIssue(parsed.data.date));
  } catch {
    return json({ error: "issue temporarily unavailable" }, 503);
  }
  if (!issue) return json({ error: "issue not found" }, 404);

  const key = cacheKey(parsed.data, issue);
  const cached = readCached(key);
  if (cached) return json(cached);
  const pending = inFlight.get(key);
  if (pending) return json(await pending);
  if (isRateLimited(request)) {
    // This only protects this running process; it is not a global budget.
    const selection = selectByCategory(issue, parsed.data.topics);
    return json({
      date: issue.date,
      generatedAt: issue.generatedAt,
      mode: "category",
      reason: "rate_limited",
      ...selection,
    });
  }

  const work = buildResponse(parsed.data, issue, preview);
  inFlight.set(key, work.then((response) => {
    cache(key, response);
    return response;
  }));
  try {
    const response = await inFlight.get(key)!;
    return json(response);
  } finally {
    inFlight.delete(key);
  }
}

