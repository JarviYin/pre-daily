import { z } from "zod";
import type { NewsAssetScope, NewsRelevance } from "./types";

export const MIN_ITEMS = 1;
export const MAX_ITEMS = 5;
const MAX_AFFECTED_ASSETS = 4;

export type RawNewsItemV2 = {
  slug: string;
  title: string;
  story: string;
  significance: string;
  confidence: string;
  relevance?: NewsRelevance;
  assetScope?: NewsAssetScope;
  affectedAssets?: string[];
  transmission?: string;
  tradingTakeaway?: string;
};

export type ParsedNewsBriefingV2 = {
  marketDeskLead?: string;
  items: RawNewsItemV2[];
};

function sanitizeControlChars(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeAffectedAssets(raw: string[] | undefined): string[] | undefined {
  if (!raw) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const cleaned = sanitizeControlChars(entry)
      .replace(/^[$#]+/, "")
      .trim()
      .toUpperCase();
    if (!cleaned || cleaned.length > 24 || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= MAX_AFFECTED_ASSETS) break;
  }
  return out.length > 0 ? out : undefined;
}

function normalizeOptionalLead(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = sanitizeControlChars(raw);
  if (cleaned.length < 5 || cleaned.length > 240) return undefined;
  return cleaned;
}

const NewsItemV2Schema = z
  .object({
    slug: z.string().trim().min(1),
    title: z.string().trim().min(5).max(80),
    story: z.string().trim().min(10).max(600),
    significance: z.string().trim().min(10).max(400),
    confidence: z.string().trim().min(3).max(120),
    relevance: z.enum(["direct", "indirect"]).optional(),
    assetScope: z.enum(["us_equities", "crypto", "both"]).optional(),
    affectedAssets: z.array(z.string()).optional(),
    transmission: z.string().trim().max(200).optional(),
    tradingTakeaway: z.string().trim().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.relevance === "indirect") {
      const tx = data.transmission ? sanitizeControlChars(data.transmission) : "";
      if (tx.length < 8 || tx.length > 200) {
        ctx.addIssue({
          code: "custom",
          path: ["transmission"],
          message: "indirect news item requires transmission between 8 and 200 chars",
        });
      }
    }
  })
  .transform((data): RawNewsItemV2 => {
    const out: RawNewsItemV2 = {
      slug: data.slug,
      title: data.title,
      story: data.story,
      significance: data.significance,
      confidence: data.confidence,
    };
    if (data.relevance !== undefined) out.relevance = data.relevance;
    if (data.assetScope !== undefined) out.assetScope = data.assetScope;
    const assets = normalizeAffectedAssets(data.affectedAssets);
    if (assets !== undefined) out.affectedAssets = assets;
    if (data.transmission !== undefined) {
      const tx = sanitizeControlChars(data.transmission);
      if (tx.length > 0) out.transmission = tx;
    }
    if (data.tradingTakeaway !== undefined) {
      const takeaway = sanitizeControlChars(data.tradingTakeaway);
      if (takeaway.length >= 5) out.tradingTakeaway = takeaway;
    }
    return out;
  });

// Gemini's OpenAI-compatible json_object mode maps to application/json and may
// emit a top-level JSON array directly instead of `{ "items": [...] }`.
const NewsEnvelopeSchema = z.union([
  z
    .object({
      marketDeskLead: z.unknown().optional(),
      items: z.array(z.unknown()).min(1),
    })
    .transform((v) => ({
      marketDeskLead: normalizeOptionalLead(v.marketDeskLead),
      candidates: v.items,
    })),
  z.array(z.unknown()).min(1).transform((candidates) => ({
    marketDeskLead: undefined,
    candidates,
  })),
]);

export function stripJsonFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/**
 * Parse and validate a v2 news briefing payload (top-level object or bare array).
 * Enforces Zero-Fabrication slug allowlist, indirect transmission requirement,
 * deduplication, MIN_ITEMS = 1, and hard cap MAX_ITEMS = 5.
 */
export function parseNewsBriefingV2(
  raw: string,
  validSlugs: ReadonlySet<string>
): ParsedNewsBriefingV2 {
  const { marketDeskLead, candidates } = NewsEnvelopeSchema.parse(
    JSON.parse(stripJsonFence(raw))
  );
  const items: RawNewsItemV2[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const result = NewsItemV2Schema.safeParse(candidate);
    if (!result.success) continue;
    const item = result.data;
    if (!validSlugs.has(item.slug) || seen.has(item.slug)) continue;
    seen.add(item.slug);
    items.push(item);
  }
  const capped = items.slice(0, MAX_ITEMS);
  if (capped.length < MIN_ITEMS) {
    throw new Error(
      `news briefing: only ${capped.length}/${candidates.length} valid distinct items link to real markets (min ${MIN_ITEMS})`
    );
  }
  return marketDeskLead !== undefined
    ? { marketDeskLead, items: capped }
    : { items: capped };
}

/**
 * Backwards-compatible wrapper returning the ranked, validated, deduped items
 * (hard-capped to <= 5, requiring >= 1 valid item linked to real markets).
 */
export function parseNewsItems(
  raw: string,
  validSlugs: ReadonlySet<string>
): RawNewsItemV2[] {
  return parseNewsBriefingV2(raw, validSlugs).items;
}
