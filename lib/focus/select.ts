import type { DailyIssue, DailyMarket } from "@/lib/types";
import { getFocusTopic } from "./catalog";
import type { FocusItem, FocusTopicId } from "./types";

export type FocusSelection = {
  items: FocusItem[];
  candidateCount: number;
};

/**
 * The first three cards should honour the reader's breadth of interest before
 * filling remaining slots by ranking. A market matching several topics can
 * satisfy all of them without duplication.
 */
export function prioritizeTopicCoverage<T extends { matchedTopics: readonly FocusTopicId[] }>(
  ranked: readonly T[],
  topics: readonly FocusTopicId[],
): T[] {
  const selected: T[] = [];
  const selectedSet = new Set<T>();
  const coveredTopics = new Set<FocusTopicId>();
  for (const topic of [...new Set(topics)]) {
    if (coveredTopics.has(topic)) continue;
    const match = ranked.find((candidate) => !selectedSet.has(candidate) && candidate.matchedTopics.includes(topic));
    if (match) {
      selected.push(match);
      selectedSet.add(match);
      for (const matchedTopic of match.matchedTopics) coveredTopics.add(matchedTopic);
    }
    if (selected.length === 3) return selected;
  }
  for (const candidate of ranked) {
    if (!selectedSet.has(candidate)) selected.push(candidate);
    if (selected.length === 3) break;
  }
  return selected;
}

function isPublishedAtEdition(market: DailyMarket, issue: DailyIssue, now?: Date): boolean {
  if (!market.endDate) return true;
  const deadline = Date.parse(market.endDate);
  if (!Number.isFinite(deadline)) return true;
  // Historical editions must be evaluated at their publication time, never at
  // the reader's current time. `now` is only a deterministic fallback for
  // malformed legacy generatedAt values.
  const generatedAt = Date.parse(issue.generatedAt);
  const reference = Number.isFinite(generatedAt) ? generatedAt : now?.getTime();
  return reference === undefined || deadline >= reference;
}

export function eligibleFocusMarkets(issue: DailyIssue, now?: Date): DailyMarket[] {
  const seenMarketIds = new Set<string>();
  const seenSlugs = new Set<string>();
  return issue.markets
    .map((market, index) => ({ market, index }))
    .sort((left, right) => left.market.rank - right.market.rank || left.index - right.index)
    .flatMap(({ market }) => {
      if (!market.analysis || !isPublishedAtEdition(market, issue, now)) return [];
      if (seenMarketIds.has(market.marketId) || seenSlugs.has(market.slug)) return [];
      seenMarketIds.add(market.marketId);
      seenSlugs.add(market.slug);
      return [market];
    });
}

export function selectByCategory(issue: DailyIssue, topics: readonly FocusTopicId[], now?: Date): FocusSelection {
  const uniqueTopics = [...new Set(topics)];
  const candidates = eligibleFocusMarkets(issue, now).flatMap((market) => {
    const matchedTopics = uniqueTopics.filter((topic) => getFocusTopic(topic).categories.includes(market.category));
    return matchedTopics.length ? [{ market, matchedTopics }] : [];
  });

  return {
    candidateCount: candidates.length,
    items: prioritizeTopicCoverage(candidates, uniqueTopics).map(({ market, matchedTopics }) => ({ marketId: market.marketId, matchedTopics })),
  };
}
