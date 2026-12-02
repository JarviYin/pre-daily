import { desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "./index";
import { dailyIssues, issueItems } from "./schema";
import {
  aggregateMarketDossier,
  aggregateMarketHistories,
  aggregateTrackedMarkets,
  type RawHistoryItemRow,
} from "../market-history";
import { isIsolatedLocalPreview, PREVIEW_ISSUES } from "../preview-fixtures";
import type {
  MarketDossier,
  MarketHistoryPoint,
  NewsBriefing,
  TrackedMarketSummary,
} from "../types";

function previewItemRows(): {
  rows: RawHistoryItemRow[];
  newsLookup: Map<string, string>;
} {
  const rows: RawHistoryItemRow[] = [];
  const newsLookup = new Map<string, string>();
  for (const iss of PREVIEW_ISSUES) {
    if (iss.news?.items) {
      for (const it of iss.news.items) {
        newsLookup.set(`${iss.date}:${it.slug}`, it.title);
        newsLookup.set(it.slug, it.title);
      }
    }
    for (const m of iss.markets) {
      rows.push({
        issueDate: iss.date,
        rank: m.rank,
        marketId: m.marketId,
        slug: m.slug,
        sourceUrl: m.sourceUrl,
        title: m.title,
        category: m.category,
        volume: m.volume,
        volume24hr: m.volume24hr,
        liquidity: m.liquidity,
        endDate: m.endDate,
        leadingChange: m.leadingChange,
        move24h: m.move24h,
        surge: m.surge,
        role: m.role,
        badges: m.badges,
        outcomes: m.outcomes,
        analysis: m.analysis,
      });
    }
  }
  return { rows, newsLookup };
}

async function fetchNewsTitleLookup(): Promise<Map<string, string>> {
  const db = getDb();
  const rows = await db
    .select({ date: dailyIssues.date, news: dailyIssues.news })
    .from(dailyIssues)
    .where(isNotNull(dailyIssues.news))
    .orderBy(desc(dailyIssues.date));
  const map = new Map<string, string>();
  // Iterate oldest → newest so `map.get(slug)` holds the latest news headline.
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const nw = r.news as NewsBriefing | null;
    if (!nw?.items) continue;
    for (const it of nw.items) {
      if (it.slug && it.title) {
        map.set(`${r.date}:${it.slug}`, it.title);
        map.set(it.slug, it.title);
      }
    }
  }
  return map;
}

/**
 * Batch-fetch multi-day probability history for a set of market slugs.
 * Used to render inline sparklines + "追踪 N 期" badges on edition & topic pages
 * in a single round-trip.
 */
export async function getMarketHistoriesBySlugs(
  slugs: string[]
): Promise<Map<string, MarketHistoryPoint[]>> {
  const unique = [...new Set(slugs.filter(Boolean))];
  if (unique.length === 0) return new Map();

  if (isIsolatedLocalPreview()) {
    const { rows } = previewItemRows();
    return aggregateMarketHistories(rows.filter((r) => unique.includes(r.slug)));
  }

  const db = getDb();
  const rows = await db
    .select({
      slug: issueItems.slug,
      issueDate: issueItems.issueDate,
      outcomes: issueItems.outcomes,
      move24h: issueItems.move24h,
      leadingChange: issueItems.leadingChange,
      volume24hr: issueItems.volume24hr,
      liquidity: issueItems.liquidity,
    })
    .from(issueItems)
    .where(inArray(issueItems.slug, unique));

  return aggregateMarketHistories(rows);
}

/**
 * Fetch the complete longitudinal dossier for one market (`/market/[slug]`).
 */
export async function getMarketDossier(slug: string): Promise<MarketDossier | null> {
  if (!slug) return null;

  if (isIsolatedLocalPreview()) {
    const { rows, newsLookup } = previewItemRows();
    return aggregateMarketDossier(slug, rows, newsLookup);
  }

  const db = getDb();
  const [rows, newsLookup] = await Promise.all([
    db
      .select({
        issueDate: issueItems.issueDate,
        rank: issueItems.rank,
        marketId: issueItems.marketId,
        slug: issueItems.slug,
        sourceUrl: issueItems.sourceUrl,
        title: issueItems.title,
        category: issueItems.category,
        volume: issueItems.volume,
        volume24hr: issueItems.volume24hr,
        liquidity: issueItems.liquidity,
        endDate: issueItems.endDate,
        leadingChange: issueItems.leadingChange,
        move24h: issueItems.move24h,
        surge: issueItems.surge,
        role: issueItems.role,
        badges: issueItems.badges,
        outcomes: issueItems.outcomes,
        analysis: issueItems.analysis,
      })
      .from(issueItems)
      .where(eq(issueItems.slug, slug)),
    fetchNewsTitleLookup().catch(() => new Map<string, string>()),
  ]);

  return aggregateMarketDossier(slug, rows, newsLookup);
}

/**
 * List all tracked markets across published editions (`/markets` directory & sitemap).
 */
export async function listTrackedMarkets(limit = 300): Promise<TrackedMarketSummary[]> {
  if (isIsolatedLocalPreview()) {
    const { rows, newsLookup } = previewItemRows();
    return aggregateTrackedMarkets(rows, newsLookup).slice(0, limit);
  }

  const db = getDb();
  const [rows, newsLookup] = await Promise.all([
    db
      .select({
        issueDate: issueItems.issueDate,
        rank: issueItems.rank,
        marketId: issueItems.marketId,
        slug: issueItems.slug,
        sourceUrl: issueItems.sourceUrl,
        title: issueItems.title,
        category: issueItems.category,
        volume: issueItems.volume,
        volume24hr: issueItems.volume24hr,
        liquidity: issueItems.liquidity,
        endDate: issueItems.endDate,
        leadingChange: issueItems.leadingChange,
        move24h: issueItems.move24h,
        surge: issueItems.surge,
        role: issueItems.role,
        badges: issueItems.badges,
        outcomes: issueItems.outcomes,
        analysis: issueItems.analysis,
      })
      .from(issueItems)
      .orderBy(desc(issueItems.issueDate)),
    fetchNewsTitleLookup().catch(() => new Map<string, string>()),
  ]);

  return aggregateTrackedMarkets(rows, newsLookup).slice(0, limit);
}

/** Lightweight list of distinct market slugs + lastSeen date for sitemap generation. */
export async function listTrackedMarketSlugsForSitemap(): Promise<
  { slug: string; lastSeen: string }[]
> {
  if (isIsolatedLocalPreview()) {
    return listTrackedMarkets(200).then((ms) =>
      ms.map((m) => ({ slug: m.slug, lastSeen: m.latestDate }))
    );
  }
  const db = getDb();
  const rows = await db
    .select({ slug: issueItems.slug, issueDate: issueItems.issueDate })
    .from(issueItems)
    .orderBy(desc(issueItems.issueDate));

  const seen = new Map<string, string>();
  for (const r of rows) {
    if (!r.slug) continue;
    const prev = seen.get(r.slug);
    if (!prev || r.issueDate > prev) seen.set(r.slug, r.issueDate);
  }
  return [...seen.entries()].map(([slug, lastSeen]) => ({ slug, lastSeen }));
}
