import { z } from "zod";

export const FOCUS_TOPIC_IDS = [
  "macro",
  "crypto",
  "ai",
  "geopolitics",
  "politics",
  "tech",
] as const;

export type FocusTopicId = (typeof FOCUS_TOPIC_IDS)[number];

export const focusRequestSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
    topics: z.array(z.enum(FOCUS_TOPIC_IDS)).min(1).max(3),
  })
  .strict()
  .superRefine(({ date, topics }, context) => {
    const parsed = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      context.addIssue({ code: "custom", message: "date must be a real calendar date", path: ["date"] });
    }
    if (new Set(topics).size !== topics.length) {
      context.addIssue({ code: "custom", message: "topics must be unique", path: ["topics"] });
    }
  });

export type FocusRequest = z.infer<typeof focusRequestSchema>;

export const focusReasonSchema = z.enum([
  "not_configured",
  "unavailable",
  "rate_limited",
  "preview",
]);
export type FocusReason = z.infer<typeof focusReasonSchema>;

export const focusItemSchema = z
  .object({
    marketId: z.string().min(1),
    matchedTopics: z.array(z.enum(FOCUS_TOPIC_IDS)).min(1).max(3),
  })
  .strict();

/**
 * Structural validation for the client. The page additionally verifies that
 * `date`/`generatedAt` belong to its loaded issue and that every market id is
 * one of that issue's already-rendered markets.
 */
export const focusResponseSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    generatedAt: z.string().datetime({ offset: true }),
    mode: z.enum(["jev", "category"]),
    reason: focusReasonSchema.optional(),
    items: z.array(focusItemSchema).max(3),
    candidateCount: z.number().int().nonnegative(),
  })
  .strict();

export type FocusItem = z.infer<typeof focusItemSchema>;
export type FocusResponse = z.infer<typeof focusResponseSchema>;
