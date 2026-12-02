import type {
  Category,
  DailyNarrative,
  DailyRecap,
  ScorecardEntry,
  ScorecardSummary,
} from "./types";

// ─────────────────────────────────────────────────────────────
// Editorial Recap & Calibration Scorecard Logic
//
// Pairs each published edition D (its thesis/summary) with the subsequent
// edition's `recap` where `recap.prevDate === D`.
// Honesty discipline:
//  • `pending` means the covered market moved <1pt or rotated out of the next
//    day's top movers — never force a fake hit/miss.
//  • `hitRate` is computed strictly over resolved directional verdicts
//    (`hit + miss`), and returns `null` when `resolvedCount === 0`.
// ─────────────────────────────────────────────────────────────

export type ScorecardIssueRow = {
  date: string;
  summary: string;
  narrative: DailyNarrative | null;
  recap: DailyRecap | null;
};

export type ScorecardHeroMeta = {
  title: string;
  slug: string;
  category: Category;
};

export function computeScorecardSummary(
  issues: ScorecardIssueRow[],
  heroByDate?: ReadonlyMap<string, ScorecardHeroMeta>
): ScorecardSummary {
  if (issues.length === 0) {
    return {
      totalIssues: 0,
      auditedIssues: 0,
      hitCount: 0,
      missCount: 0,
      pendingCount: 0,
      resolvedCount: 0,
      hitRate: null,
      entries: [],
    };
  }

  // Map `prevDate` -> { auditDate, recap } from later editions.
  const auditByPrevDate = new Map<
    string,
    { auditDate: string; recap: DailyRecap }
  >();

  // Sort chronological first so if multiple editions ever referenced the same
  // prevDate, the earliest direct next-day audit wins deterministically.
  const asc = [...issues].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  );
  for (const iss of asc) {
    if (iss.recap?.prevDate && !auditByPrevDate.has(iss.recap.prevDate)) {
      auditByPrevDate.set(iss.recap.prevDate, {
        auditDate: iss.date,
        recap: iss.recap,
      });
    }
  }

  let hitCount = 0;
  let missCount = 0;
  let pendingCount = 0;

  const entries: ScorecardEntry[] = [...asc].reverse().map((iss) => {
    const audit = auditByPrevDate.get(iss.date);
    const verdict = audit ? audit.recap.verdict : "unreviewed";
    if (verdict === "hit") hitCount++;
    else if (verdict === "miss") missCount++;
    else if (verdict === "pending") pendingCount++;

    const hero = heroByDate?.get(iss.date);

    return {
      issueDate: iss.date,
      auditDate: audit?.auditDate ?? null,
      thesis: iss.narrative?.thesis?.trim() || iss.summary,
      summary: iss.summary,
      counterView: iss.narrative?.counterView?.trim() || null,
      watch: iss.narrative?.watch?.trim() || null,
      verdict,
      recapSummary: audit?.recap.summary ?? null,
      recapDetail: audit?.recap.detail ?? null,
      heroTitle: hero?.title ?? null,
      heroSlug: hero?.slug ?? null,
      heroCategory: hero?.category ?? null,
    };
  });

  const auditedIssues = hitCount + missCount + pendingCount;
  const resolvedCount = hitCount + missCount;
  const hitRate = resolvedCount > 0 ? hitCount / resolvedCount : null;

  return {
    totalIssues: issues.length,
    auditedIssues,
    hitCount,
    missCount,
    pendingCount,
    resolvedCount,
    hitRate,
    entries,
  };
}
