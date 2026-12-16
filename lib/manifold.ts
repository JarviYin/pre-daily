import { classifyFinanceRelevance, curate, type FinanceRelevanceResult } from "./curation";

// ─────────────────────────────────────────────────────────────
// Manifold Markets Public REST API v0 — Zero-Auth Play-Money Cross-Check
//
// Honesty & safety rules:
//  • Zero-auth public endpoint, 6s timeout, strictly best-effort (never throws).
//  • Manifold runs on play-money MANA — every market is explicitly marked
//    `isPlayMoney: true` and MANA volume/liquidity is NEVER labelled as USD.
//  • Strict quality gates: active BINARY markets only, uniqueBettorCount >= 25,
//    totalLiquidity >= 500 MANA, non-settled probability (1%..99%), curated &
//    finance/crypto relevance verified, real https://manifold.markets/... URL.
// ─────────────────────────────────────────────────────────────

const MANIFOLD_SEARCH_URL = "https://api.manifold.markets/v0/search-markets";
const FETCH_TIMEOUT_MS = 6_000;

export const MIN_MANIFOLD_BETTORS = 25;
export const MIN_MANIFOLD_LIQUIDITY = 500;

export const MANIFOLD_SEARCH_TERMS = [
  "bitcoin",
  "fed",
  "recession",
  "s&p 500",
  "nvidia",
  "tariff",
] as const;

export type RawManifoldMarket = {
  id?: string;
  question?: string;
  slug?: string;
  creatorUsername?: string;
  url?: string;
  outcomeType?: string;
  probability?: number;
  isResolved?: boolean;
  closeTime?: number;
  uniqueBettorCount?: number;
  totalLiquidity?: number;
  volume24Hours?: number;
  volume?: number;
};

export type NormalizedManifoldMarket = {
  id: string;
  slug: string;
  title: string;
  probability: number; // 0..1 (Yes probability)
  bettorCount: number;
  manaLiquidity: number; // play-money MANA (NOT USD)
  manaVolume24h: number; // play-money MANA (NOT USD)
  endDate: string | null;
  url: string; // verified https://manifold.markets/...
  isPlayMoney: true;
  relevance: FinanceRelevanceResult;
};

function isValidManifoldUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return host === "manifold.markets" || host === "www.manifold.markets";
  } catch {
    return false;
  }
}

function resolveManifoldUrl(m: RawManifoldMarket): string | null {
  if (typeof m.url === "string" && isValidManifoldUrl(m.url)) {
    return m.url;
  }
  if (
    typeof m.creatorUsername === "string" &&
    m.creatorUsername.trim() &&
    typeof m.slug === "string" &&
    m.slug.trim()
  ) {
    const built = `https://manifold.markets/${encodeURIComponent(m.creatorUsername.trim())}/${encodeURIComponent(m.slug.trim())}`;
    if (isValidManifoldUrl(built)) return built;
  }
  return null;
}

/**
 * Filter and normalize raw Manifold search results through strict quality,
 * anti-churn, and US-equities/crypto relevance gates.
 */
export function normalizeManifoldMarkets(
  rawMarkets: RawManifoldMarket[],
  now = Date.now()
): NormalizedManifoldMarket[] {
  const out: NormalizedManifoldMarket[] = [];
  const seen = new Set<string>();

  for (const m of rawMarkets) {
    const id = (m.id ?? "").trim();
    const title = (m.question ?? "").trim();
    if (!id || !title || seen.has(id)) continue;

    if (m.outcomeType !== "BINARY") continue;
    if (m.isResolved === true) continue;

    if (typeof m.closeTime === "number" && Number.isFinite(m.closeTime) && m.closeTime <= now) {
      continue;
    }

    const prob = m.probability;
    if (typeof prob !== "number" || !Number.isFinite(prob) || prob <= 0.01 || prob >= 0.99) {
      continue;
    }

    const bettorCount = typeof m.uniqueBettorCount === "number" ? m.uniqueBettorCount : 0;
    const manaLiquidity = typeof m.totalLiquidity === "number" ? m.totalLiquidity : 0;
    if (bettorCount < MIN_MANIFOLD_BETTORS || manaLiquidity < MIN_MANIFOLD_LIQUIDITY) {
      continue;
    }

    const url = resolveManifoldUrl(m);
    if (!url) continue;

    if (!curate([], title).keep) continue;
    const relevance = classifyFinanceRelevance({ title });
    if (!relevance) continue;

    seen.add(id);
    const endDate =
      typeof m.closeTime === "number" && Number.isFinite(m.closeTime)
        ? new Date(m.closeTime).toISOString()
        : null;

    out.push({
      id,
      slug: (m.slug ?? id).trim(),
      title,
      probability: Number(prob.toFixed(4)),
      bettorCount,
      manaLiquidity,
      manaVolume24h:
        typeof m.volume24Hours === "number" && Number.isFinite(m.volume24Hours)
          ? m.volume24Hours
          : 0,
      endDate,
      url,
      isPlayMoney: true,
      relevance,
    });
  }

  return out.sort(
    (a, b) =>
      b.manaVolume24h - a.manaVolume24h ||
      b.bettorCount - a.bettorCount ||
      b.manaLiquidity - a.manaLiquidity
  );
}

async function searchManifoldTerm(term: string, limit: number): Promise<RawManifoldMarket[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url =
      `${MANIFOLD_SEARCH_URL}?term=${encodeURIComponent(term)}` +
      `&sort=24-hour-vol&filter=open&contractType=BINARY&limit=${limit}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; pre-daily/3.0; +https://www.pre-daily.com)",
      },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Manifold HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? (data as RawManifoldMarket[]) : [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch qualified active finance/crypto/equities markets from Manifold.
 * Strictly best-effort: 6s timeout per term, returns [] on failure.
 */
export async function fetchManifoldFinanceMarkets(
  terms: readonly string[] = MANIFOLD_SEARCH_TERMS,
  limitPerTerm = 20
): Promise<NormalizedManifoldMarket[]> {
  const settled = await Promise.allSettled(
    terms.map((term) => searchManifoldTerm(term, limitPerTerm))
  );

  const raw: RawManifoldMarket[] = [];
  let succeeded = 0;
  for (const r of settled) {
    if (r.status === "fulfilled") {
      succeeded++;
      raw.push(...r.value);
    }
  }

  if (succeeded === 0) {
    console.warn("[manifold] public search unavailable (continuing without Manifold)");
    return [];
  }

  const normalized = normalizeManifoldMarkets(raw);
  console.log(
    `[manifold] terms (${succeeded}/${terms.length} ok): ${raw.length} raw → ${normalized.length} qualified finance/crypto markets`
  );
  return normalized;
}
