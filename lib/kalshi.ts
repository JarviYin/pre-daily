import type { CrossVenuePair, KalshiBenchmark, Outcome } from "./types";
import { curate } from "./curation";

// ─────────────────────────────────────────────────────────────
// Kalshi Public REST API v2 — Regulated Cross-Venue Benchmark
//
// Why this exists: In 2026, Polymarket (global on-chain liquidity) and Kalshi
// (US CFTC-regulated USD exchange) form the twin pillars of event pricing.
// Comparing the same world question across both venues exposes whether global
// crypto flow and US regulated institutional/retail flow agree (high-conviction
// consensus) or diverge (participant-mix spread).
//
// Honesty & safety rules:
//  • Uses ONLY Kalshi's unauthenticated public market endpoints (zero keys).
//  • Strictly best-effort with an 8s timeout — an outage degrades to [] and
//    NEVER blocks publishing.
//  • Matching is conservative & deterministic: requires shared domain anchor
//    entities + compatible year/month qualifiers + high token similarity +
//    polarity consistency (never pairs "cut" with "hike" or "not").
// ─────────────────────────────────────────────────────────────

const KALSHI_HOSTS = [
  "https://external-api.kalshi.com/trade-api/v2",
  "https://api.elections.kalshi.com/trade-api/v2",
] as const;

const FETCH_TIMEOUT_MS = 8_000;
const MIN_KALSHI_VOLUME = 1_000; // ignore empty/stub contracts

export type RawKalshiMarket = {
  ticker?: string;
  event_ticker?: string;
  title?: string;
  subtitle?: string;
  yes_sub_title?: string;
  status?: string;
  yes_bid?: number;
  yes_ask?: number;
  last_price?: number;
  yes_bid_dollars?: string | number;
  yes_ask_dollars?: string | number;
  last_price_dollars?: string | number;
  volume?: number | string;
  volume_24h?: number | string;
  open_interest?: number | string;
};

export type RawKalshiEvent = {
  event_ticker?: string;
  series_ticker?: string;
  title?: string;
  sub_title?: string;
  category?: string;
  mutually_exclusive?: boolean;
  markets?: RawKalshiMarket[];
};

export type NormalizedKalshiContract = {
  eventTicker: string;
  marketTicker: string;
  eventTitle: string;
  optionLabel: string;
  fullText: string;
  probability: number; // 0..1
  volume: number;
  url: string;
};

export type PolyComparableMarket = {
  slug: string;
  title: string;
  outcomes: Outcome[];
};

const STOPWORDS = new Set([
  "will", "the", "be", "in", "on", "at", "by", "to", "of", "for", "a", "an",
  "or", "and", "is", "are", "was", "were", "before", "after", "during", "from",
  "this", "next", "any", "who", "what", "which", "when", "where", "how", "many",
  "much", "more", "than", "least", "most", "end", "year", "month", "day",
  "united", "states", "us", "u", "s", "have", "has", "had", "does", "do", "did",
]);

// High-signal domain entities: a valid cross-venue match MUST share at least
// one specific anchor token so generic words ("rate", "market", "win") never
// cause false-positive pairings.
const ANCHOR_TOKENS = new Set([
  "fed", "fomc", "powell", "cpi", "inflation", "gdp", "recession", "unemployment",
  "payroll", "payrolls", "tariff", "tariffs", "boj", "ecb",
  "bitcoin", "btc", "ethereum", "eth", "solana", "sol", "etf", "tether",
  "trump", "vance", "newsom", "senate", "house", "congress", "shutdown", "supreme",
  "ukraine", "russia", "zelensky", "putin", "israel", "gaza", "iran", "taiwan",
  "china", "ceasefire", "nato", "venezuela", "hormuz", "opec",
  "openai", "gpt", "chatgpt", "anthropic", "claude", "gemini", "google",
  "deepseek", "xai", "grok", "agi", "spacex", "tesla", "nvidia", "apple", "ipo",
]);

const MONTHS: Record<string, string> = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
};

const NEGATION_TOKENS = new Set(["not", "no", "never", "without", "fail", "fails"]);

function toNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim().length > 0) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Extract implied probability (0..1) from a Kalshi market payload.
 * Supports both legacy integer cents (0..100) and fixed-point dollar fields (0..1).
 */
export function extractKalshiProbability(m: RawKalshiMarket): number | null {
  const bidD = toNum(m.yes_bid_dollars);
  const askD = toNum(m.yes_ask_dollars);
  const lastD = toNum(m.last_price_dollars);
  if (bidD != null && askD != null && bidD >= 0 && askD <= 1 && askD >= bidD && askD > 0) {
    if (askD - bidD <= 0.25) return Number(((bidD + askD) / 2).toFixed(4));
    if (lastD != null && lastD > 0 && lastD < 1) return Number(lastD.toFixed(4));
  }
  if (lastD != null && lastD > 0 && lastD < 1) return Number(lastD.toFixed(4));

  const bidC = toNum(m.yes_bid);
  const askC = toNum(m.yes_ask);
  const lastC = toNum(m.last_price);
  if (bidC != null && askC != null && bidC >= 0 && askC <= 100 && askC >= bidC && askC > 0) {
    if (askC - bidC <= 25) return Number(((bidC + askC) / 200).toFixed(4));
    if (lastC != null && lastC > 0 && lastC < 100) return Number((lastC / 100).toFixed(4));
  }
  if (lastC != null && lastC > 0 && lastC < 100) return Number((lastC / 100).toFixed(4));
  return null;
}

/** Normalize raw Kalshi events into comparable world-event contracts. */
export function normalizeKalshiEvents(events: RawKalshiEvent[]): NormalizedKalshiContract[] {
  const out: NormalizedKalshiContract[] = [];
  for (const ev of events) {
    const evTicker = (ev.event_ticker ?? "").trim();
    const evTitle = (ev.title ?? "").trim();
    if (!evTicker || !evTitle) continue;

    // Apply the exact same anti-churn curation as Polymarket (drop sports/ladders).
    const tags = [ev.category ?? "", ev.series_ticker ?? ""].filter(Boolean);
    if (!curate(tags, evTitle).keep) continue;

    const markets = ev.markets ?? [];
    for (const m of markets) {
      if (m.status && m.status !== "open" && m.status !== "active") continue;
      const ticker = (m.ticker ?? "").trim();
      if (!ticker) continue;
      const prob = extractKalshiProbability(m);
      if (prob == null || prob <= 0.005 || prob >= 0.995) continue;

      const vol = toNum(m.volume) ?? toNum(m.open_interest) ?? 0;
      if (vol < MIN_KALSHI_VOLUME) continue;

      const optionLabel = (
        m.yes_sub_title ||
        m.subtitle ||
        (markets.length === 1 ? "Yes" : m.title) ||
        "Yes"
      ).trim();

      const seriesSlug = (ev.series_ticker || evTicker).toLowerCase();
      out.push({
        eventTicker: evTicker,
        marketTicker: ticker,
        eventTitle: evTitle,
        optionLabel,
        fullText: `${evTitle} ${ev.sub_title ?? ""} ${optionLabel}`.trim(),
        probability: prob,
        volume: vol,
        url: `https://kalshi.com/markets/${encodeURIComponent(seriesSlug)}`,
      });
    }
  }
  return out;
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function extractYears(tokens: string[]): Set<string> {
  return new Set(tokens.filter((t) => /^202[5-9]$|^203\d$/.test(t)));
}

function extractMonths(tokens: string[]): Set<string> {
  const s = new Set<string>();
  for (const t of tokens) {
    if (MONTHS[t]) s.add(MONTHS[t]);
  }
  return s;
}

function hasNegation(tokens: string[]): boolean {
  return tokens.some((t) => NEGATION_TOKENS.has(t));
}

function contentTokens(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (const t of tokens) {
    if (STOPWORDS.has(t) || MONTHS[t] || /^20\d\d$/.test(t)) continue;
    out.add(t);
  }
  return out;
}

function setsDisjointWhenBothNonEmpty(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  for (const x of a) {
    if (b.has(x)) return false;
  }
  return true;
}

/**
 * Compute similarity score in [0, 1] between a Polymarket outcome question and
 * a Kalshi contract, or 0 if structural constraints (polarity, date horizon,
 * anchor entity, multi-outcome option name) fail.
 */
function matchScore(
  polyTitle: string,
  polyOption: string,
  isBinaryPoly: boolean,
  kalshi: NormalizedKalshiContract
): number {
  const pRaw = tokenize(`${polyTitle} ${isBinaryPoly ? "" : polyOption}`);
  const kRaw = tokenize(kalshi.fullText);

  // Never pair negated and affirmative framings.
  if (hasNegation(pRaw) !== hasNegation(kRaw)) return 0;

  // Date-horizon safety: if both specify years or months, they must overlap.
  const pYears = extractYears(pRaw);
  const kYears = extractYears(kRaw);
  if (setsDisjointWhenBothNonEmpty(pYears, kYears)) return 0;

  const pMonths = extractMonths(pRaw);
  const kMonths = extractMonths(kRaw);
  if (setsDisjointWhenBothNonEmpty(pMonths, kMonths)) return 0;
  // If one specifies a concrete month (e.g. "December FOMC") and the other omits
  // months entirely ("in 2026"), reject — different horizons have different odds.
  if ((pMonths.size > 0) !== (kMonths.size > 0)) return 0;

  // Multi-outcome safety: the leading option's own non-stopword tokens must
  // appear in Kalshi's option/full text (e.g. candidate name or "25 bps").
  if (!isBinaryPoly) {
    const optTokens = tokenize(polyOption).filter((t) => !STOPWORDS.has(t));
    if (optTokens.length === 0) return 0;
    const kSet = new Set(kRaw);
    const optHits = optTokens.filter((t) => kSet.has(t)).length;
    if (optHits < Math.ceil(optTokens.length * 0.6)) return 0;
  }

  const pContent = contentTokens(pRaw);
  const kContent = contentTokens(kRaw);
  if (pContent.size < 2 || kContent.size < 2) return 0;

  let shared = 0;
  let sharedAnchors = 0;
  for (const t of pContent) {
    if (kContent.has(t)) {
      shared++;
      if (ANCHOR_TOKENS.has(t)) sharedAnchors++;
    }
  }
  if (sharedAnchors === 0 || shared < 3) return 0;

  const union = pContent.size + kContent.size - shared;
  const jaccard = union > 0 ? shared / union : 0;
  const minOverlap = shared / Math.min(pContent.size, kContent.size);
  return 0.55 * minOverlap + 0.45 * jaccard;
}

const MIN_MATCH_SCORE = 0.52;

/**
 * Deterministically match Polymarket markets to Kalshi contracts.
 * Returns a map `polySlug -> KalshiBenchmark` and a deduplicated `CrossVenuePair[]` list.
 */
export function matchKalshiBenchmarks(
  polyMarkets: PolyComparableMarket[],
  kalshiContracts: NormalizedKalshiContract[]
): {
  bySlug: Map<string, KalshiBenchmark>;
  pairs: CrossVenuePair[];
} {
  const bySlug = new Map<string, KalshiBenchmark>();
  const pairs: CrossVenuePair[] = [];
  if (polyMarkets.length === 0 || kalshiContracts.length === 0) {
    return { bySlug, pairs };
  }

  const usedKalshi = new Set<string>();

  for (const pm of polyMarkets) {
    const lead = pm.outcomes[0];
    if (!lead) continue;
    const optLower = lead.option.toLowerCase();
    const isBinary =
      pm.outcomes.length <= 2 && (optLower === "yes" || optLower === "no");
    // Compare probabilities on the SAME side: if "No" leads on Polymarket,
    // use Yes's probability (1 - No) when matching Kalshi's Yes contract, OR
    // display the leader cleanly when "Yes" leads. For clarity & zero confusion,
    // compare against the "Yes" outcome on binary markets, and the leading
    // candidate on multi-outcome partitions.
    const targetOutcome = isBinary
      ? pm.outcomes.find((o) => o.option.toLowerCase() === "yes") ?? lead
      : lead;

    let best: { contract: NormalizedKalshiContract; score: number } | null = null;
    for (const kc of kalshiContracts) {
      if (usedKalshi.has(kc.marketTicker)) continue;
      const s = matchScore(pm.title, targetOutcome.option, isBinary, kc);
      if (s >= MIN_MATCH_SCORE && (!best || s > best.score)) {
        best = { contract: kc, score: s };
      }
    }

    if (!best) continue;
    usedKalshi.add(best.contract.marketTicker);

    const spreadPt = Number(((targetOutcome.probability - best.contract.probability) * 100).toFixed(1));
    const bench: KalshiBenchmark = {
      eventTicker: best.contract.eventTicker,
      marketTicker: best.contract.marketTicker,
      title: best.contract.eventTitle,
      optionLabel: best.contract.optionLabel,
      probability: Number(best.contract.probability.toFixed(4)),
      spreadPt,
      url: best.contract.url,
    };
    bySlug.set(pm.slug, bench);
    pairs.push({
      polySlug: pm.slug,
      polyTitle: pm.title,
      polyOption: targetOutcome.option,
      polyProb: targetOutcome.probability,
      kalshiTicker: best.contract.marketTicker,
      kalshiTitle: best.contract.eventTitle,
      kalshiProb: best.contract.probability,
      kalshiUrl: best.contract.url,
      spreadPt,
    });
  }

  // Sort cross-venue pairs by absolute venue divergence descending (most informative first).
  pairs.sort((a, b) => Math.abs(b.spreadPt) - Math.abs(a.spreadPt));
  return { bySlug, pairs };
}

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; pre-daily/3.0; +https://www.pre-daily.com)",
      },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Kalshi HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch open world-event contracts from Kalshi's public unauthenticated API.
 * Strictly best-effort: tries primary then secondary host, returns [] on failure.
 */
export async function getKalshiOpenContracts(limit = 120): Promise<NormalizedKalshiContract[]> {
  let lastErr: unknown;
  for (const host of KALSHI_HOSTS) {
    try {
      const url = `${host}/events?status=open&with_nested_markets=true&limit=${limit}`;
      const data = (await fetchJsonWithTimeout(url)) as { events?: RawKalshiEvent[] };
      if (Array.isArray(data?.events)) {
        const contracts = normalizeKalshiEvents(data.events);
        console.log(`[kalshi] fetched ${data.events.length} events → ${contracts.length} clean contracts`);
        return contracts;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  console.warn("[kalshi] public feed unavailable (continuing without cross-venue data):", lastErr);
  return [];
}
