import { getIssue, getLatestIssue } from "@/lib/db/queries";
import type { DailyIssue } from "@/lib/types";
import { focusPreviewIssue } from "./preview";

/** Local QA is opt-in and cannot be enabled in a production build. */
export async function readFocusIssue(date?: string): Promise<{
  issue: DailyIssue | null;
  preview: boolean;
}> {
  const preview = process.env.NODE_ENV !== "production" &&
    process.env.PREDAILY_LOCAL_PREVIEW === "1";
  if (preview) {
    return { issue: !date || date === focusPreviewIssue.date ? focusPreviewIssue : null, preview };
  }
  return { issue: date ? await getIssue(date) : await getLatestIssue(), preview };
}
