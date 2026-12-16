import { deriveCategory } from "./categories";
import { classifyFinanceRelevance } from "./curation";
import { fetchPolymarketFinanceEvents, type RawCuratedMarket } from "./gamma";
import {
  ANCHOR_TOKENS,
  getKalshiOpenContracts,
  type NormalizedKalshiContract,
} from "./kalshi";
import { fetchManifoldFinanceMarkets, type NormalizedManifoldMarket } from "./manifold";
import type { Category, DailyIssue, DailyMarket, Outcome } from "./types";

// ─────────────────────────────────────────────────────────────
// Multi-Platform Prediction Market Pool (Polymarket + Kalshi + Manifold)
//
// Builds a live, deduplicated, US-equities & crypto focused candidate pool for
// the news desk, attaching conservative polarity-aligned cross-platform quotes
// and deterministic spread calculations.
//
// Zero-fabrication guarantees:
//  • Every quote carries real verified platform prices & allowlisted https:// URLs.
//  • Play-money Manifold (MANA) is always marked `isPlayMoney: true` and its
//    MANA volume/liquidity is NEVER placed in USD fields (`volume24hr: null`).
//  • `crossPlatformSpreadPt` is ONLY computed when matched quotes price the
//    EXACT SAME aligned outcome polarity, horizon, and numeric threshold.
// ─────────────────────────────────────────────────────────────

// Locked shared contract (mirrored verbatim in lib/types.ts by news-eng).
export type PredictionPlatform = "polymarket" | "kalshi" | "manifold";
export type NewsRelevance = "direct" | "indirect";
export type NewsAssetScope = "us_equities" | "crypto" | "both";

export interface PlatformQuote {
  platform: PredictionPlatform;
  platformLabel: string; // "Polymarket" | "Kalshi" | "Manifold (MANA)"
  marketId: string;
  title: string;
  option: string;
  probability: number; // 0..1
  move24h?: number | null; // -1..1
  volume24hr?: number | null; // USD for real-money; null if unavailable (NEVER fake 0 or label MANA as USD)
  liquidity?: number | null; // USD liquidity (Polymarket); null on Kalshi/Manifold
  openInterest?: number | null; // USD open interest (Kalshi); null otherwise
  isPlayMoney?: boolean; // true for Manifold (MANA)
  bettorCount?: number | null; // Manifold uniqueBettorCount
  url: string; // verified https:// canonical clickable URL
}

export interface NormalizedPlatformMarket {
  slug: string;
  primaryPlatform: PredictionPlatform;
  marketId: string;
  category: Category;
  title: string;
  leadOption: string;
  leadProb: number; // 0..1
  move24h: number | null; // -1..1
  volume24hr: number | null; // USD for real-money; null for Manifold/unavailable
  liquidity: number | null; // USD liquidity (Polymarket); null otherwise
  openInterest: number | null; // USD open interest (Kalshi); null otherwise
  endDate: string | null;
  sourceUrl: string;
  isPlayMoney: boolean;
  bettorCount: number | null;
  hasDossier: boolean; // true iff slug exists in today's issueMarkets
  relevance: NewsRelevance;
  assetScope: NewsAssetScope;
  matchedAssets: string[];
  quotes: PlatformQuote[];
  crossPlatformSpreadPt: number | null;
}

const TRUSTED_HOSTS: Record<PredictionPlatform, readonly string[]> = {
  polymarket: ["polymarket.com", "www.polymarket.com"],
  kalshi: ["kalshi.com", "www.kalshi.com"],
  manifold: ["manifold.markets", "www.manifold.markets"],
};

/**
 * Strict URL allowlist guard for canonical platform market links.
 * Accepts https:// URLs on polymarket.com, kalshi.com, or manifold.markets only.
 */
export function isTrustedPlatformUrl(url: string, platform?: PredictionPlatform): boolean {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (platform) {
      return TRUSTED_HOSTS[platform].includes(host);
    }
    return (Object.values(TRUSTED_HOSTS) as readonly (readonly string[])[]).some((hosts) =>
      hosts.includes(host)
    );
  } catch {
    return false;
  }
}

// ── Cross-platform conservative matching helpers ─────────────────────────

const STOPWORDS = new Set([
  "will", "the", "be", "in", "on", "at", "by", "to", "of", "for", "a", "an",
  "or", "and", "is", "are", "was", "were", "before", "after", "during", "from",
  "this", "next", "any", "who", "what", "which", "when", "where", "how", "many",
  "much", "more", "than", "least", "most", "end", "year", "month", "day",
  "united", "states", "us", "u", "s", "have", "has", "had", "does", "do", "did",
  "price", "get", "go", "point", "rate", "rates", "yes", "no", "starts",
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

const NEGATION_TOKENS = new Set(["not", "never", "without", "fail", "fails"]);

const ABOVE_TOKENS = new Set(["above", "over", "exceed", "exceeds", "high", "higher", "surpass"]);
const BELOW_TOKENS = new Set(["below", "under", "low", "lower", "drop", "drops", "fall", "falls", "dip", "dips"]);

const MAX_END_DATE_GAP_DAYS = 200;
const MIN_CROSS_MATCH_SCORE = 0.45;
const MAX_POOL_SIZE = 24;

function canonicalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/['’]/g, "")
    .replace(/\bs\s*&\s*p\s*500\b|\bs&p\b/g, " sp500 ")
    .replace(/\b(?:btc)\b/g, " bitcoin ")
    .replace(/\b(?:eth)\b/g, " ethereum ")
    .replace(/\b(?:sol)\b/g, " solana ")
    // Strip day-of-month numbers right next to month names so "December 31" / "Jan 1"
    // don't masquerade as numeric price thresholds.
    .replace(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\b/g,
      "$1"
    )
    // Normalize currency/index shorthand: $40,000.00 -> 40000, $40k -> 40000, 6850.00 -> 6850
    .replace(/\$?\b(\d{1,3}(?:,\d{3})+)(?:\.0+)?\b/g, (_, num: string) => num.replace(/,/g, ""))
    .replace(/\$?\b(\d+(?:\.\d+)?)k\b/g, (_, num: string) => String(Math.round(parseFloat(num) * 1000)))
    .replace(/\b(\d+)\.0+\b/g, "$1")
    // Normalize bps phrasing: ">25bps" / "50+ bps" -> "gt25 bps", "25bps" -> "25 bps"
    .replace(/(?:>\s*25|50\s*\+)\s*bps/g, " gt25 bps ")
    .replace(/\b(\d+)\s*bps\b/g, " $1 bps ")
    // Normalize Fed rate actions BEFORE negation check so "No change" is "hold", not negated.
    .replace(/\b(?:no change|fed maintains rate|maintains rate|maintains|unchanged|pause)\b/g, " hold ")
    .replace(/\b(?:increase|increases|raise|raises|hike|hikes)\b/g, " hike ")
    .replace(/\b(?:decrease|decreases|lower|lowers|cut|cuts)\b/g, " cut ")
    .replace(/\bat or above\b|\bor higher\b|\bat least\b/g, " above ")
    .replace(/\bat or below\b|\bor lower\b|\bat most\b/g, " below ");
}

function tokenizeCanonical(s: string): string[] {
  return canonicalizeForMatch(s)
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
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

function extractQuarters(tokens: string[]): Set<string> {
  return new Set(tokens.filter((t) => /^q[1-4]$/.test(t)));
}

function extractThresholds(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (const t of tokens) {
    if (/^202[5-9]$|^203\d$/.test(t)) continue; // year, not threshold
    if (t === "gt25") {
      out.add("gt25");
      continue;
    }
    if (/^\d+(?:\.\d+)?$/.test(t)) {
      const n = parseFloat(t);
      if (Number.isFinite(n)) out.add(String(n));
    }
  }
  return out;
}

function hasNegation(tokens: string[]): boolean {
  return tokens.some((t) => NEGATION_TOKENS.has(t));
}

function extractRateAction(tokens: string[]): "hike" | "cut" | "hold" | null {
  const set = new Set(tokens);
  const h = set.has("hike");
  const c = set.has("cut");
  const hold = set.has("hold");
  if (Number(h) + Number(c) + Number(hold) !== 1) return null;
  if (h) return "hike";
  if (c) return "cut";
  return "hold";
}

function extractDirection(tokens: string[]): "above" | "below" | null {
  const set = new Set(tokens);
  let hasAbove = false;
  let hasBelow = false;
  for (const t of set) {
    if (ABOVE_TOKENS.has(t)) hasAbove = true;
    if (BELOW_TOKENS.has(t)) hasBelow = true;
  }
  if (hasAbove && hasBelow) return null;
  if (hasAbove) return "above";
  if (hasBelow) return "below";
  return null;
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

function endDatesIncompatible(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return false;
  return Math.abs(ta - tb) > MAX_END_DATE_GAP_DAYS * 86_400_000;
}

export interface ComparableCandidate {
  title: string;
  option: string;
  isBinary: boolean;
  endDate?: string | null;
}

/**
 * Conservative, polarity-strict cross-platform match score in [0, 1].
 * Returns 0 if ANY safety invariant fails:
 *  - Negation polarity mismatch
 *  - Rate action polarity mismatch ("hike" vs "cut" vs "hold")
 *  - Directional threshold mismatch ("above" vs "below")
 *  - Numeric threshold mismatch ($40,000 vs $55,000, 25 bps vs >25 bps)
 *  - Date horizon mismatch (year / month / quarter / endDate gap)
 *  - Missing shared domain anchor entity
 *  - Multi-outcome option token mismatch
 */
export function computeCrossPlatformMatchScore(
  a: ComparableCandidate,
  b: ComparableCandidate
): number {
  if (endDatesIncompatible(a.endDate, b.endDate)) return 0;

  const aText = a.isBinary ? a.title : `${a.title} ${a.option}`;
  const bText = b.isBinary ? b.title : `${b.title} ${b.option}`;
  const aRaw = tokenizeCanonical(aText);
  const bRaw = tokenizeCanonical(bText);

  // 1) Negation polarity
  if (hasNegation(aRaw) !== hasNegation(bRaw)) return 0;

  // 2) Rate action polarity (Fed/central banks: NEVER pair hike vs cut vs hold)
  const aRate = extractRateAction(aRaw);
  const bRate = extractRateAction(bRaw);
  if ((aRate || bRate) && aRate !== bRate) return 0;

  // 3) Directional threshold polarity (NEVER pair "above $X" with "below $X")
  const aDir = extractDirection(aRaw);
  const bDir = extractDirection(bRaw);
  if (aDir && bDir && aDir !== bDir) return 0;

  // 4) Numeric threshold alignment (e.g. $40,000 vs $55,000, 25 bps vs >25 bps)
  const aNums = extractThresholds(aRaw);
  const bNums = extractThresholds(bRaw);
  if (setsDisjointWhenBothNonEmpty(aNums, bNums)) return 0;
  // If one side specifies a price/level threshold and the other does not at all, reject.
  if ((aNums.size > 0) !== (bNums.size > 0)) return 0;

  // 5) Date horizon safety: years, months, quarters
  const aYears = extractYears(aRaw);
  const bYears = extractYears(bRaw);
  if (setsDisjointWhenBothNonEmpty(aYears, bYears)) return 0;

  const aMonths = extractMonths(aRaw);
  const bMonths = extractMonths(bRaw);
  if (setsDisjointWhenBothNonEmpty(aMonths, bMonths)) return 0;
  if ((aMonths.size > 0) !== (bMonths.size > 0)) return 0;

  const aQuarters = extractQuarters(aRaw);
  const bQuarters = extractQuarters(bRaw);
  if (setsDisjointWhenBothNonEmpty(aQuarters, bQuarters)) return 0;
  if ((aQuarters.size > 0) !== (bQuarters.size > 0)) return 0;

  // 6) Multi-outcome option token check (ensure same candidate/bucket)
  if (!a.isBinary) {
    const optTokens = tokenizeCanonical(a.option).filter((t) => !STOPWORDS.has(t));
    if (optTokens.length === 0) return 0;
    const bSet = new Set(bRaw);
    const hits = optTokens.filter((t) => bSet.has(t)).length;
    if (hits < Math.ceil(optTokens.length * 0.6)) return 0;
  }
  if (!b.isBinary) {
    const optTokens = tokenizeCanonical(b.option).filter((t) => !STOPWORDS.has(t));
    if (optTokens.length === 0) return 0;
    const aSet = new Set(aRaw);
    const hits = optTokens.filter((t) => aSet.has(t)).length;
    if (hits < Math.ceil(optTokens.length * 0.6)) return 0;
  }

  // 7) Content token overlap + required shared anchor entity
  const aContent = contentTokens(aRaw);
  const bContent = contentTokens(bRaw);
  if (aContent.size === 0 || bContent.size === 0) return 0;

  let shared = 0;
  let sharedAnchors = 0;
  for (const t of aContent) {
    if (bContent.has(t)) {
      shared++;
      if (ANCHOR_TOKENS.has(t)) sharedAnchors++;
    }
  }

  // Ultra-terse single-anchor macro questions (e.g. "US Recession in 2027?" vs
  // "Recession in 2027?") have 1 content token ("recession") plus an explicit
  // shared year — allow exact match ONLY when both specify an overlapping year.
  if (aContent.size === 1 && bContent.size === 1) {
    if (sharedAnchors === 1 && aYears.size > 0 && bYears.size > 0) {
      return 0.9;
    }
    return 0;
  }

  if (aContent.size < 2 || bContent.size < 2) return 0;

  // Require at least 1 anchor token + either >= 3 shared content tokens, or
  // >= 2 shared tokens when one side is terse (2 tokens).
  const minShared = Math.min(aContent.size, bContent.size) <= 2 ? 2 : 3;
  if (sharedAnchors === 0 || shared < minShared) return 0;

  const union = aContent.size + bContent.size - shared;
  const jaccard = union > 0 ? shared / union : 0;
  const minOverlap = shared / Math.min(aContent.size, bContent.size);
  return 0.55 * minOverlap + 0.45 * jaccard;
}

/** Compute deterministic spread in percentage points across aligned quotes. */
export function computeCrossPlatformSpreadPt(quotes: PlatformQuote[]): number | null {
  if (quotes.length < 2) return null;
  const probs = quotes
    .map((q) => q.probability)
    .filter((p) => typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1);
  if (probs.length < 2) return null;
  const spread = (Math.max(...probs) - Math.min(...probs)) * 100;
  return Number(spread.toFixed(1));
}

// ── Converters from platform-native payloads to NormalizedPlatformMarket ──

function slugifyId(prefix: string, raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${prefix}-${clean || "market"}`;
}

function isBinaryOutcomes(outcomes: Outcome[]): boolean {
  if (outcomes.length === 0 || outcomes.length > 2) return false;
  return outcomes.every((o) => {
    const l = o.option.toLowerCase();
    return l === "yes" || l === "no";
  });
}

function toKalshiQuote(k: NormalizedKalshiContract): PlatformQuote {
  return {
    platform: "kalshi",
    platformLabel: "Kalshi",
    marketId: k.marketTicker,
    title: k.eventTitle,
    option: k.optionLabel,
    probability: Number(k.probability.toFixed(4)),
    move24h: k.move24h ?? null,
    volume24hr: k.volume24h != null && k.volume24h > 0 ? k.volume24h : null,
    liquidity: null,
    openInterest: k.openInterest != null && k.openInterest > 0 ? k.openInterest : null,
    isPlayMoney: false,
    bettorCount: null,
    url: k.url,
  };
}

function toManifoldQuote(m: NormalizedManifoldMarket): PlatformQuote {
  return {
    platform: "manifold",
    platformLabel: "Manifold (MANA)",
    marketId: m.id,
    title: m.title,
    option: "Yes",
    probability: Number(m.probability.toFixed(4)),
    move24h: null,
    volume24hr: null, // NEVER label MANA as USD
    liquidity: null, // NEVER label MANA as USD
    openInterest: null,
    isPlayMoney: true,
    bettorCount: m.bettorCount,
    url: m.url,
  };
}

function polymarketToNormalized(
  m: Pick<
    DailyMarket,
    | "slug"
    | "marketId"
    | "category"
    | "title"
    | "sourceUrl"
    | "endDate"
    | "move24h"
    | "leadingChange"
    | "volume24hr"
    | "liquidity"
    | "outcomes"
  > & { tags?: string[] },
  hasDossier: boolean
): (NormalizedPlatformMarket & { _outcomes: Outcome[]; _isBinary: boolean }) | null {
  if (!isTrustedPlatformUrl(m.sourceUrl, "polymarket")) return null;
  const rel = classifyFinanceRelevance({
    title: m.title,
    tags: m.tags,
    category: m.category,
  });
  if (!rel) return null;

  const lead = m.outcomes[0];
  if (!lead) return null;
  const isBinary = isBinaryOutcomes(m.outcomes);
  // CRITICAL: Always bind `move24h` to the displayed `lead` outcome (never copy
  // a different `headlineOption`'s move onto `lead`, which could yield impossible
  // deltas like "OpenAI 72.5% (-82.4pt)").
  const rawMove = lead.change ?? m.leadingChange ?? (isBinary ? m.move24h : null);
  const move =
    rawMove != null &&
    Number.isFinite(rawMove) &&
    lead.probability - rawMove >= -0.05 &&
    lead.probability - rawMove <= 1.05 &&
    Math.abs(rawMove) >= 0.005
      ? Number(rawMove.toFixed(4))
      : null;
  const vol24 = m.volume24hr > 0 ? m.volume24hr : null;
  const liq = m.liquidity > 0 ? m.liquidity : null;

  const primaryQuote: PlatformQuote = {
    platform: "polymarket",
    platformLabel: "Polymarket",
    marketId: m.marketId,
    title: m.title,
    option: lead.option,
    probability: Number(lead.probability.toFixed(4)),
    move24h: move,
    volume24hr: vol24,
    liquidity: liq,
    openInterest: null,
    isPlayMoney: false,
    bettorCount: null,
    url: m.sourceUrl,
  };

  return {
    slug: m.slug,
    primaryPlatform: "polymarket",
    marketId: m.marketId,
    category: m.category,
    title: m.title,
    leadOption: lead.option,
    leadProb: Number(lead.probability.toFixed(4)),
    move24h: move,
    volume24hr: vol24,
    liquidity: liq,
    openInterest: null,
    endDate: m.endDate,
    sourceUrl: m.sourceUrl,
    isPlayMoney: false,
    bettorCount: null,
    hasDossier,
    relevance: rel.relevance,
    assetScope: rel.assetScope,
    matchedAssets: rel.matchedAssets,
    quotes: [primaryQuote],
    crossPlatformSpreadPt: null,
    _outcomes: m.outcomes,
    _isBinary: isBinary,
  };
}

function kalshiContractToNormalized(
  k: NormalizedKalshiContract
): (NormalizedPlatformMarket & { _seriesKey?: string }) | null {
  if (!isTrustedPlatformUrl(k.url, "kalshi")) return null;
  const tags = [k.category ?? "", k.seriesTicker ?? ""].filter(Boolean);
  const rel = classifyFinanceRelevance({ title: `${k.eventTitle} ${k.optionLabel}`, tags });
  if (!rel) return null;

  const quote = toKalshiQuote(k);
  const category = deriveCategory(tags, k.eventTitle);
  return {
    slug: slugifyId("kalshi", k.marketTicker),
    primaryPlatform: "kalshi",
    marketId: k.marketTicker,
    category,
    title: k.eventTitle,
    leadOption: k.optionLabel,
    leadProb: Number(k.probability.toFixed(4)),
    move24h: k.move24h ?? null,
    volume24hr: quote.volume24hr ?? null,
    liquidity: null,
    openInterest: quote.openInterest ?? null,
    endDate: k.endDate ?? null,
    sourceUrl: k.url,
    isPlayMoney: false,
    bettorCount: null,
    hasDossier: false,
    relevance: rel.relevance,
    assetScope: rel.assetScope,
    matchedAssets: rel.matchedAssets,
    quotes: [quote],
    crossPlatformSpreadPt: null,
    _seriesKey: (k.seriesTicker || k.eventTicker.split("-")[0] || "").toUpperCase(),
  };
}

function manifoldToNormalized(m: NormalizedManifoldMarket): NormalizedPlatformMarket | null {
  if (!isTrustedPlatformUrl(m.url, "manifold")) return null;
  const quote = toManifoldQuote(m);
  return {
    slug: slugifyId("manifold", m.id),
    primaryPlatform: "manifold",
    marketId: m.id,
    category: deriveCategory([], m.title),
    title: m.title,
    leadOption: "Yes",
    leadProb: Number(m.probability.toFixed(4)),
    move24h: null,
    volume24hr: null,
    liquidity: null,
    openInterest: null,
    endDate: m.endDate,
    sourceUrl: m.url,
    isPlayMoney: true,
    bettorCount: m.bettorCount,
    hasDossier: false,
    relevance: m.relevance.relevance,
    assetScope: m.relevance.assetScope,
    matchedAssets: m.relevance.matchedAssets,
    quotes: [quote],
    crossPlatformSpreadPt: null,
  };
}

function isBinaryKalshiOption(optionLabel: string): boolean {
  const l = optionLabel.trim().toLowerCase();
  return l === "yes" || l === "no" || l === "starts" || l === "occurs";
}

function pickBestKalshiContractPerEvent(
  contracts: NormalizedKalshiContract[]
): NormalizedKalshiContract[] {
  const byEvent = new Map<string, NormalizedKalshiContract[]>();
  for (const c of contracts) {
    const list = byEvent.get(c.eventTicker) ?? [];
    list.push(c);
    byEvent.set(c.eventTicker, list);
  }

  const bestList: NormalizedKalshiContract[] = [];
  for (const group of byEvent.values()) {
    // Prefer informative, non-extreme contracts (5%..95%) with highest 24h volume / total volume.
    const informative = group.filter((c) => c.probability >= 0.05 && c.probability <= 0.95);
    const pool = informative.length > 0 ? informative : group;
    pool.sort((a, b) => {
      const aV24 = a.volume24h ?? 0;
      const bV24 = b.volume24h ?? 0;
      if (bV24 !== aV24) return bV24 - aV24;
      if (b.volume !== a.volume) return b.volume - a.volume;
      return (b.openInterest ?? 0) - (a.openInterest ?? 0);
    });
    if (pool[0]) bestList.push(pool[0]);
  }
  return bestList;
}

export interface CrossPlatformMatchInput {
  polymarket: (NormalizedPlatformMarket & { _outcomes?: Outcome[]; _isBinary?: boolean })[];
  kalshi: NormalizedKalshiContract[];
  manifold: NormalizedManifoldMarket[];
}

/**
 * Match aligned quotes across Polymarket ↔ Kalshi ↔ Manifold.
 * Enforces strict same-option polarity before attaching a quote or computing
 * `crossPlatformSpreadPt`.
 */
export function matchCrossPlatformQuotes(input: CrossPlatformMatchInput): {
  polymarket: NormalizedPlatformMarket[];
  kalshiStandalone: NormalizedPlatformMarket[];
  manifoldStandalone: NormalizedPlatformMarket[];
} {
  const usedKalshiTickers = new Set<string>();
  const usedKalshiEvents = new Set<string>();
  const usedManifoldIds = new Set<string>();

  const polyOut: NormalizedPlatformMarket[] = [];

  for (const pm of input.polymarket) {
    const isBinary =
      pm._isBinary ??
      (pm.leadOption.toLowerCase() === "yes" || pm.leadOption.toLowerCase() === "no");

    // For binary markets where "No" leads, we MUST compare Polymarket's "Yes" outcome
    // against Kalshi/Manifold's "Yes" contract so quotes never subtract opposite polarities.
    let targetOption = pm.leadOption;
    let targetProb = pm.leadProb;
    let targetMove = pm.move24h;
    if (isBinary && pm.leadOption.toLowerCase() === "no") {
      const yesOutcome = pm._outcomes?.find((o) => o.option.toLowerCase() === "yes");
      if (yesOutcome) {
        targetOption = yesOutcome.option;
        targetProb = Number(yesOutcome.probability.toFixed(4));
        targetMove = yesOutcome.change ?? (pm.move24h != null ? -pm.move24h : null);
      } else {
        targetOption = "Yes";
        targetProb = Number((1 - pm.leadProb).toFixed(4));
        targetMove = pm.move24h != null ? -pm.move24h : null;
      }
    }

    const polyComp: ComparableCandidate = {
      title: pm.title,
      option: targetOption,
      isBinary,
      endDate: pm.endDate,
    };

    // 1) Best Kalshi match for this Polymarket item
    let bestKalshi: { contract: NormalizedKalshiContract; score: number } | null = null;
    for (const kc of input.kalshi) {
      if (usedKalshiTickers.has(kc.marketTicker)) continue;
      if (!isTrustedPlatformUrl(kc.url, "kalshi")) continue;
      const s = computeCrossPlatformMatchScore(polyComp, {
        title: kc.eventTitle,
        option: kc.optionLabel,
        isBinary: isBinaryKalshiOption(kc.optionLabel),
        endDate: kc.endDate,
      });
      if (s >= MIN_CROSS_MATCH_SCORE && (!bestKalshi || s > bestKalshi.score)) {
        bestKalshi = { contract: kc, score: s };
      }
    }

    // 2) Best Manifold match for this Polymarket item
    let bestManifold: { market: NormalizedManifoldMarket; score: number } | null = null;
    for (const mm of input.manifold) {
      if (usedManifoldIds.has(mm.id)) continue;
      if (!isTrustedPlatformUrl(mm.url, "manifold")) continue;
      const s = computeCrossPlatformMatchScore(polyComp, {
        title: mm.title,
        option: "Yes",
        isBinary: true,
        endDate: mm.endDate,
      });
      if (s >= MIN_CROSS_MATCH_SCORE && (!bestManifold || s > bestManifold.score)) {
        bestManifold = { market: mm, score: s };
      }
    }

    const matchedAny = bestKalshi !== null || bestManifold !== null;
    const baseQuote: PlatformQuote = matchedAny
      ? {
          ...pm.quotes[0],
          option: targetOption,
          probability: targetProb,
          move24h: targetMove,
        }
      : pm.quotes[0];

    const quotes: PlatformQuote[] = [baseQuote];
    if (bestKalshi) {
      usedKalshiTickers.add(bestKalshi.contract.marketTicker);
      usedKalshiEvents.add(bestKalshi.contract.eventTicker);
      quotes.push(toKalshiQuote(bestKalshi.contract));
    }
    if (bestManifold) {
      usedManifoldIds.add(bestManifold.market.id);
      quotes.push(toManifoldQuote(bestManifold.market));
    }

    polyOut.push({
      slug: pm.slug,
      primaryPlatform: pm.primaryPlatform,
      marketId: pm.marketId,
      category: pm.category,
      title: pm.title,
      leadOption: matchedAny ? targetOption : pm.leadOption,
      leadProb: matchedAny ? targetProb : pm.leadProb,
      move24h: matchedAny ? targetMove : pm.move24h,
      volume24hr: pm.volume24hr,
      liquidity: pm.liquidity,
      openInterest: pm.openInterest,
      endDate: pm.endDate,
      sourceUrl: pm.sourceUrl,
      isPlayMoney: false,
      bettorCount: null,
      hasDossier: pm.hasDossier,
      relevance: pm.relevance,
      assetScope: pm.assetScope,
      matchedAssets: pm.matchedAssets,
      quotes,
      crossPlatformSpreadPt: computeCrossPlatformSpreadPt(quotes),
    });
  }

  // 3) Standalone Kalshi ↔ Manifold cross-matching (e.g., BTC < $40k in 2026, Recession in 2027)
  const kalshiStandalone: NormalizedPlatformMarket[] = [];
  const unmatchedKalshi = input.kalshi.filter((kc) => !usedKalshiEvents.has(kc.eventTicker));

  // First pass: promote any Kalshi contract that has a direct Manifold match
  for (const kc of unmatchedKalshi) {
    if (usedKalshiEvents.has(kc.eventTicker)) continue;
    const base = kalshiContractToNormalized(kc);
    if (!base) continue;

    const kComp: ComparableCandidate = {
      title: kc.eventTitle,
      option: kc.optionLabel,
      isBinary: isBinaryKalshiOption(kc.optionLabel),
      endDate: kc.endDate,
    };

    let bestManifold: { market: NormalizedManifoldMarket; score: number } | null = null;
    for (const mm of input.manifold) {
      if (usedManifoldIds.has(mm.id)) continue;
      if (!isTrustedPlatformUrl(mm.url, "manifold")) continue;
      const s = computeCrossPlatformMatchScore(kComp, {
        title: mm.title,
        option: "Yes",
        isBinary: true,
        endDate: mm.endDate,
      });
      if (s >= MIN_CROSS_MATCH_SCORE && (!bestManifold || s > bestManifold.score)) {
        bestManifold = { market: mm, score: s };
      }
    }

    if (bestManifold) {
      usedKalshiEvents.add(kc.eventTicker);
      usedKalshiTickers.add(kc.marketTicker);
      usedManifoldIds.add(bestManifold.market.id);
      const quotes = [...base.quotes, toManifoldQuote(bestManifold.market)];
      kalshiStandalone.push({
        ...base,
        quotes,
        crossPlatformSpreadPt: computeCrossPlatformSpreadPt(quotes),
      });
    }
  }

  // Second pass: collapse remaining unmatched Kalshi events to 1 best representative contract each
  const remainingKalshi = pickBestKalshiContractPerEvent(
    input.kalshi.filter((kc) => !usedKalshiEvents.has(kc.eventTicker))
  );
  for (const kc of remainingKalshi) {
    const norm = kalshiContractToNormalized(kc);
    if (norm) kalshiStandalone.push(norm);
  }

  // 4) Remaining unmatched Manifold markets
  const manifoldStandalone: NormalizedPlatformMarket[] = [];
  for (const mm of input.manifold) {
    if (usedManifoldIds.has(mm.id)) continue;
    const norm = manifoldToNormalized(mm);
    if (norm) manifoldStandalone.push(norm);
  }

  return {
    polymarket: polyOut,
    kalshiStandalone,
    manifoldStandalone,
  };
}

// ── Ranking & Diversification ────────────────────────────────────────────

function topicDedupeKey(title: string): string {
  return canonicalizeForMatch(title)
    .replace(/[^a-z0-9 ]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => !STOPWORDS.has(t))
    .map((t) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t))
    .slice(0, 6)
    .join(" ");
}

function candidateScore(m: NormalizedPlatformMarket): number {
  let score = 0;
  // Multi-platform confirmation is the highest editorial signal.
  if (m.quotes.length >= 3) score += 4.0;
  else if (m.quotes.length === 2) score += 2.6;

  // Real-money venues lead play-money standalone markets.
  if (!m.isPlayMoney) score += 1.5;

  // Direct US equities / crypto pricing beats indirect transmission.
  if (m.relevance === "direct") score += 1.1;
  else score += 0.4;

  // Main edition dossier linkage tie-breaker.
  if (m.hasDossier) score += 0.5;

  // Economic depth (log-scaled USD volume24hr / liquidity / openInterest, or bettor count).
  const usdDepth = Math.max(m.volume24hr ?? 0, m.openInterest ?? 0, (m.liquidity ?? 0) * 0.5);
  if (usdDepth > 0) {
    score += Math.min(Math.log10(usdDepth + 1) / 7, 1) * 1.8;
  } else if (m.bettorCount != null && m.bettorCount > 0) {
    score += Math.min(Math.log10(m.bettorCount + 1) / 3, 1) * 0.8;
  }

  // 24h move magnitude — weighted by depth credibility so a $300 thin book swing
  // does not outrank a $50K-$1M active benchmark.
  if (m.move24h != null) {
    const depthTrust = usdDepth >= 25_000 ? 1.0 : usdDepth >= 5_000 ? 0.6 : 0.25;
    score += Math.min(Math.abs(m.move24h) / 0.15, 1) * 1.8 * depthTrust;
  }

  // Cross-platform divergence bonus when meaningful (>= 3pt).
  if (m.crossPlatformSpreadPt != null && m.crossPlatformSpreadPt >= 3) {
    score += Math.min(m.crossPlatformSpreadPt / 15, 1) * 0.8;
  }

  // Penalize ultra-distant horizons (> 3 years away, e.g. 2033) for daily trading news.
  if (m.endDate) {
    const daysOut = (Date.parse(m.endDate) - Date.now()) / 86_400_000;
    if (Number.isFinite(daysOut) && daysOut > 365 * 3) score -= 2.0;
  }

  // Non-extreme probabilities carry higher news value than 98%/2% tails.
  if (m.leadProb >= 0.08 && m.leadProb <= 0.92) score += 0.5;

  return score;
}

function kalshiSeriesKey(m: NormalizedPlatformMarket): string | null {
  if (m.primaryPlatform !== "kalshi") return null;
  const fromMeta = (m as NormalizedPlatformMarket & { _seriesKey?: string })._seriesKey;
  if (fromMeta) return fromMeta;
  const prefix = m.marketId.split("-")[0]?.toUpperCase();
  return prefix || null;
}

function stripInternalFields(m: NormalizedPlatformMarket): NormalizedPlatformMarket {
  const { _seriesKey: _ignored, ...clean } = m as NormalizedPlatformMarket & {
    _seriesKey?: string;
  };
  void _ignored;
  return clean;
}

function selectDiversifiedPool(
  polymarket: NormalizedPlatformMarket[],
  kalshiStandalone: NormalizedPlatformMarket[],
  manifoldStandalone: NormalizedPlatformMarket[],
  maxTotal = MAX_POOL_SIZE
): NormalizedPlatformMarket[] {
  const rank = (arr: NormalizedPlatformMarket[]) =>
    [...arr].sort((a, b) => candidateScore(b) - candidateScore(a));

  const rankedPoly = rank(polymarket);
  const rankedKalshi = rank(kalshiStandalone);
  const rankedManifold = rank(manifoldStandalone);

  const chosen: NormalizedPlatformMarket[] = [];
  const usedSlugs = new Set<string>();
  const usedTopics = new Set<string>();
  const kalshiSeriesCounts = new Map<string, number>();

  const tryTake = (m: NormalizedPlatformMarket, maxPerKalshiSeries = 1): boolean => {
    if (chosen.length >= maxTotal) return false;
    if (usedSlugs.has(m.slug)) return false;
    const tk = topicDedupeKey(m.title);
    if (tk && usedTopics.has(tk)) return false;
    const sk = kalshiSeriesKey(m);
    if (sk && (kalshiSeriesCounts.get(sk) ?? 0) >= maxPerKalshiSeries) return false;
    usedSlugs.add(m.slug);
    if (tk) usedTopics.add(tk);
    if (sk) kalshiSeriesCounts.set(sk, (kalshiSeriesCounts.get(sk) ?? 0) + 1);
    chosen.push(stripInternalFields(m));
    return true;
  };

  // 1) Always surface multi-platform matched stories first (across any primary platform).
  const multiMatched = rank(
    [...rankedPoly, ...rankedKalshi].filter((m) => m.quotes.length >= 2)
  );
  for (const m of multiMatched) {
    tryTake(m, 2);
  }

  // 2) Guarantee platform diversity slots so the news desk sees strong standalone
  //    Kalshi (CFTC USD, max 1 per series) and qualified Manifold (US equities/sentiment)
  //    items alongside Polymarket leaders.
  let polyTaken = chosen.filter((m) => m.primaryPlatform === "polymarket").length;
  for (const m of rankedPoly) {
    if (polyTaken >= 12) break;
    if (tryTake(m)) polyTaken++;
  }

  let kalshiTaken = chosen.filter((m) => m.primaryPlatform === "kalshi").length;
  for (const m of rankedKalshi) {
    if (kalshiTaken >= 8) break;
    if (tryTake(m, 1)) kalshiTaken++;
  }

  let manifoldTaken = chosen.filter((m) => m.primaryPlatform === "manifold").length;
  for (const m of rankedManifold) {
    if (manifoldTaken >= 4) break;
    if (tryTake(m)) manifoldTaken++;
  }

  // 3) Fill any remaining slots up to maxTotal by global score (still capping Kalshi series at 2).
  const remainder = rank([...rankedPoly, ...rankedKalshi, ...rankedManifold]);
  for (const m of remainder) {
    if (chosen.length >= maxTotal) break;
    tryTake(m, 2);
  }

  return chosen.sort((a, b) => candidateScore(b) - candidateScore(a));
}

/**
 * Pull live US-equities & crypto candidates from Polymarket, Kalshi, and Manifold
 * in parallel (strictly best-effort: never throws if a secondary platform fails).
 */
export async function fetchMultiPlatformFinancePool(
  issueMarkets: DailyIssue["markets"]
): Promise<{
  candidates: NormalizedPlatformMarket[];
  activePlatforms: PredictionPlatform[];
}> {
  const [polySuppRes, kalshiRes, manifoldRes] = await Promise.allSettled([
    fetchPolymarketFinanceEvents(),
    getKalshiOpenContracts(),
    fetchManifoldFinanceMarkets(),
  ]);

  const polySupplemental: RawCuratedMarket[] =
    polySuppRes.status === "fulfilled" ? polySuppRes.value : [];
  if (polySuppRes.status === "rejected") {
    console.warn("[platforms] polymarket supplemental fetch failed:", polySuppRes.reason);
  }

  const kalshiContracts: NormalizedKalshiContract[] =
    kalshiRes.status === "fulfilled" ? kalshiRes.value : [];
  if (kalshiRes.status === "rejected") {
    console.warn("[platforms] kalshi fetch failed:", kalshiRes.reason);
  }

  const manifoldMarkets: NormalizedManifoldMarket[] =
    manifoldRes.status === "fulfilled" ? manifoldRes.value : [];
  if (manifoldRes.status === "rejected") {
    console.warn("[platforms] manifold fetch failed:", manifoldRes.reason);
  }

  // Merge Polymarket issueMarkets (hasDossier: true) + supplemental finance/crypto/ai events.
  const polyBySlug = new Map<
    string,
    NormalizedPlatformMarket & { _outcomes: Outcome[]; _isBinary: boolean }
  >();
  for (const m of issueMarkets) {
    const norm = polymarketToNormalized(m, true);
    if (norm) polyBySlug.set(norm.slug, norm);
  }
  for (const m of polySupplemental) {
    if (polyBySlug.has(m.slug)) continue;
    const norm = polymarketToNormalized(m, false);
    if (norm) polyBySlug.set(norm.slug, norm);
  }

  const { polymarket, kalshiStandalone, manifoldStandalone } = matchCrossPlatformQuotes({
    polymarket: Array.from(polyBySlug.values()),
    kalshi: kalshiContracts,
    manifold: manifoldMarkets,
  });

  const candidates = selectDiversifiedPool(polymarket, kalshiStandalone, manifoldStandalone);

  // Active platforms = platforms represented in the returned pool (quotes or primary).
  const activeSet = new Set<PredictionPlatform>();
  for (const c of candidates) {
    activeSet.add(c.primaryPlatform);
    for (const q of c.quotes) activeSet.add(q.platform);
  }
  const activePlatforms: PredictionPlatform[] = (
    ["polymarket", "kalshi", "manifold"] as const
  ).filter((p) => activeSet.has(p));

  return { candidates, activePlatforms };
}
