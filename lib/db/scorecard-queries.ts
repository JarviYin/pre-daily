import { desc, eq } from "drizzle-orm";
import { getDb } from "./index";
import { dailyIssues, issueItems } from "./schema";
import { computeScorecardSummary, type ScorecardHeroMeta } from "../scorecard";
import { isIsolatedLocalPreview, PREVIEW_ISSUES } from "../preview-fixtures";
import type { ScorecardSummary } from "../types";

/**
 * Load the public Editorial Recap & Calibration Scorecard (`/scorecard`),
 * pairing every published edition's thesis with its next-day recap verdict.
 */
export async function getScorecardSummary(): Promise<ScorecardSummary> {
  if (isIsolatedLocalPreview()) {
    const heroByDate = new Map<string, ScorecardHeroMeta>();
    for (const iss of PREVIEW_ISSUES) {
      const hero = iss.markets.find((m) => m.role === "hero") ?? iss.markets[0];
      if (hero) {
        heroByDate.set(iss.date, {
          title: hero.analysis?.zhTitle || hero.title,
          slug: hero.slug,
          category: hero.category,
        });
      }
    }
    return computeScorecardSummary(PREVIEW_ISSUES, heroByDate);
  }

  const db = getDb();
  const [issues, heroRows] = await Promise.all([
    db
      .select({
        date: dailyIssues.date,
        summary: dailyIssues.summary,
        narrative: dailyIssues.narrative,
        recap: dailyIssues.recap,
      })
      .from(dailyIssues)
      .orderBy(desc(dailyIssues.date)),
    db
      .select({
        issueDate: issueItems.issueDate,
        title: issueItems.title,
        slug: issueItems.slug,
        category: issueItems.category,
        analysis: issueItems.analysis,
      })
      .from(issueItems)
      .where(eq(issueItems.role, "hero")),
  ]);

  const heroByDate = new Map<string, ScorecardHeroMeta>();
  for (const h of heroRows) {
    if (!heroByDate.has(h.issueDate)) {
      heroByDate.set(h.issueDate, {
        title: h.analysis?.zhTitle?.trim() || h.title,
        slug: h.slug,
        category: h.category,
      });
    }
  }

  return computeScorecardSummary(issues, heroByDate);
}
