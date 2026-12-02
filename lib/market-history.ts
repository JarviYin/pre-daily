import type {
  Badge,
  Category,
  EditionRole,
  MarketAnalysis,
  MarketAppearance,
  MarketDossier,
  MarketHistoryPoint,
  Outcome,
  TrackedMarketSummary,
} from "./types";
import { mapMarketToTopic, seedFor } from "./seo-topics";

// ─────────────────────────────────────────────────────────────
// Pure longitudinal market aggregators over `issue_items` rows.
// Kept DB-free so every calculation is 100% deterministic & unit-testable.
// ─────────────────────────────────────────────────────────────

export type RawHistoryItemRow = {
  issueDate: string;
  rank: number;
  marketId: string;
  slug: string;
  sourceUrl: string;
  title: string;
  category: Category;
  volume: number;
  volume24hr: number;
  liquidity: number;
  endDate: string | null;
  leadingChange: number | null;
  move24h: number | null;
  surge: number;
  role: EditionRole;
  badges: Badge[] | null;
  outcomes: Outcome[];
  analysis: MarketAnalysis | null;
};

/**
 * Group multi-day history points by `slug` (sorted oldest → newest per slug).
 * Powers inline sparklines on `HeroMover`, `MarketCard`, `NewsView`, and `/topic/[slug]`.
 */
export function aggregateMarketHistories(
  rows: Pick<
    RawHistoryItemRow,
    "slug" | "issueDate" | "outcomes" | "move24h" | "leadingChange" | "volume24hr" | "liquidity"
  >[]
): Map<string, MarketHistoryPoint[]> {
  const bySlug = new Map<string, Map<string, MarketHistoryPoint>>();

  for (const r of rows) {
    const lead = r.outcomes?.[0];
    if (!r.slug || !lead || !Number.isFinite(lead.probability)) continue;
    let byDate = bySlug.get(r.slug);
    if (!byDate) {
      byDate = new Map();
      bySlug.set(r.slug, byDate);
    }
    byDate.set(r.issueDate, {
      date: r.issueDate,
      leadOption: lead.option,
      leadProb: lead.probability,
      move24h: r.move24h ?? r.leadingChange,
      volume24hr: r.volume24hr,
      liquidity: r.liquidity,
    });
  }

  const out = new Map<string, MarketHistoryPoint[]>();
  for (const [slug, dateMap] of bySlug.entries()) {
    const sorted = [...dateMap.values()].sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : 0
    );
    out.set(slug, sorted);
  }
  return out;
}

/**
 * Assemble a complete longitudinal `MarketDossier` for `/market/[slug]` from all
 * `issue_items` rows matching `slug`. Returns null when no valid rows exist.
 */
export function aggregateMarketDossier(
  slug: string,
  rows: RawHistoryItemRow[],
  newsTitleLookup?: ReadonlyMap<string, string> // key: `${date}:${slug}` or `${slug}`
): MarketDossier | null {
  const matching = rows.filter((r) => r.slug === slug && r.outcomes?.length > 0);
  if (matching.length === 0) return null;

  // Deduplicate by issueDate (keep lowest rank if duplicate), sort oldest → newest.
  const byDate = new Map<string, RawHistoryItemRow>();
  for (const r of matching) {
    const cur = byDate.get(r.issueDate);
    if (!cur || r.rank < cur.rank) byDate.set(r.issueDate, r);
  }
  const ordered = [...byDate.values()].sort((a, b) =>
    a.issueDate < b.issueDate ? -1 : a.issueDate > b.issueDate ? 1 : 0
  );

  let minProb = Infinity;
  let maxProb = -Infinity;

  const appearances: MarketAppearance[] = ordered.map((r) => {
    const lead = r.outcomes[0];
    const p = lead?.probability ?? 0;
    if (p < minProb) minProb = p;
    if (p > maxProb) maxProb = p;
    const zh =
      r.analysis?.zhTitle?.trim() ||
      newsTitleLookup?.get(`${r.issueDate}:${r.slug}`) ||
      newsTitleLookup?.get(r.slug);

    return {
      issueDate: r.issueDate,
      rank: r.rank,
      role: r.role,
      leadOption: lead?.option ?? "—",
      leadProb: p,
      move24h: r.move24h,
      leadingChange: r.leadingChange,
      volume: r.volume,
      volume24hr: r.volume24hr,
      liquidity: r.liquidity,
      surge: r.surge,
      badges: r.badges ?? [],
      outcomes: r.outcomes,
      analysis: r.analysis ?? null,
      ...(zh ? { zhTitle: zh } : {}),
    };
  });

  const first = appearances[0];
  const latestRow = ordered[ordered.length - 1];
  const latestApp = appearances[appearances.length - 1];

  // Net change is meaningful when the leading option stayed the same, or we look
  // up the latest leading option inside the earliest appearance's outcomes.
  let netChange = 0;
  if (appearances.length >= 2) {
    const earliestSameOpt = ordered[0].outcomes.find(
      (o) => o.option === latestApp.leadOption
    );
    if (earliestSameOpt) {
      netChange = latestApp.leadProb - earliestSameOpt.probability;
    } else if (first.leadOption === latestApp.leadOption) {
      netChange = latestApp.leadProb - first.leadProb;
    }
  }

  // Latest available zhTitle across appearances (newest first).
  let bestZhTitle: string | undefined;
  for (let i = appearances.length - 1; i >= 0; i--) {
    if (appearances[i].zhTitle) {
      bestZhTitle = appearances[i].zhTitle;
      break;
    }
  }

  const topicSlug = mapMarketToTopic(latestRow.title, latestRow.category);
  const topicSeed = topicSlug ? seedFor(topicSlug) : undefined;

  return {
    slug,
    marketId: latestRow.marketId,
    title: latestRow.title,
    ...(bestZhTitle ? { zhTitle: bestZhTitle } : {}),
    category: latestRow.category,
    sourceUrl: latestRow.sourceUrl,
    endDate: latestRow.endDate,
    topicSlug,
    topicTitle: topicSeed?.zhTitle ?? null,
    firstSeen: first.issueDate,
    lastSeen: latestApp.issueDate,
    appearances,
    minProb: Number.isFinite(minProb) ? minProb : 0,
    maxProb: Number.isFinite(maxProb) ? maxProb : 0,
    netChange,
  };
}

/**
 * Aggregate all tracked markets across editions into a searchable directory
 * (`TrackedMarketSummary[]`), sorted by `latestDate` desc then `|move24h|` desc.
 */
export function aggregateTrackedMarkets(
  rows: RawHistoryItemRow[],
  newsTitleLookup?: ReadonlyMap<string, string>
): TrackedMarketSummary[] {
  const grouped = new Map<string, RawHistoryItemRow[]>();
  for (const r of rows) {
    if (!r.slug || !r.outcomes?.length) continue;
    let arr = grouped.get(r.slug);
    if (!arr) {
      arr = [];
      grouped.set(r.slug, arr);
    }
    arr.push(r);
  }

  const summaries: TrackedMarketSummary[] = [];
  for (const [slug, slugRows] of grouped.entries()) {
    const byDate = new Map<string, RawHistoryItemRow>();
    for (const r of slugRows) {
      const cur = byDate.get(r.issueDate);
      if (!cur || r.rank < cur.rank) byDate.set(r.issueDate, r);
    }
    const ordered = [...byDate.values()].sort((a, b) =>
      a.issueDate < b.issueDate ? -1 : a.issueDate > b.issueDate ? 1 : 0
    );
    const first = ordered[0];
    const latest = ordered[ordered.length - 1];
    const lead = latest.outcomes[0];
    if (!lead) continue;

    let minProb = Infinity;
    let maxProb = -Infinity;
    let zhTitle: string | undefined;
    const history: { date: string; prob: number }[] = [];

    for (const r of ordered) {
      const p = r.outcomes[0]?.probability ?? 0;
      if (p < minProb) minProb = p;
      if (p > maxProb) maxProb = p;
      history.push({ date: r.issueDate, prob: p });
      const candZh =
        r.analysis?.zhTitle?.trim() ||
        newsTitleLookup?.get(`${r.issueDate}:${r.slug}`) ||
        newsTitleLookup?.get(r.slug);
      if (candZh) zhTitle = candZh;
    }

    summaries.push({
      slug,
      title: latest.title,
      ...(zhTitle ? { zhTitle } : {}),
      category: latest.category,
      sourceUrl: latest.sourceUrl,
      endDate: latest.endDate,
      latestDate: latest.issueDate,
      firstSeen: first.issueDate,
      appearances: ordered.length,
      leadOption: lead.option,
      leadProb: lead.probability,
      move24h: latest.move24h ?? latest.leadingChange,
      volume: latest.volume,
      volume24hr: latest.volume24hr,
      liquidity: latest.liquidity,
      rangePt: Number(((maxProb - minProb) * 100).toFixed(1)),
      insight: latest.analysis?.insight ?? null,
      kalshiRef: latest.analysis?.kalshiRef ?? null,
      history,
    });
  }

  summaries.sort((a, b) => {
    if (a.latestDate !== b.latestDate) return a.latestDate < b.latestDate ? 1 : -1;
    return Math.abs(b.move24h ?? 0) - Math.abs(a.move24h ?? 0);
  });

  return summaries;
}
