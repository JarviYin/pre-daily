/** Prepare a reviewable channel sample. No model, database or Telegram calls. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { selectByCategory } from "../lib/focus/select";
import { formatTelegramFocusPush } from "../lib/telegram-focus";
import type { DailyIssue } from "../lib/types";

async function main() {
  const directory = new URL("../qa/focus/", import.meta.url);
  const issue = JSON.parse(await readFile(new URL("push-source.json", directory), "utf8")) as DailyIssue;
  // A shared channel has one editorial scope; readers do not set tags per post.
  const selection = selectByCategory(issue, ["macro", "ai"]);
  const payload = formatTelegramFocusPush({
    issue,
    items: selection.items,
    mode: "category",
    siteUrl: "https://www.pre-daily.com",
    preview: true,
  });
  if (!payload.itemMarketIds.length || payload.droppedCount || payload.text.length > 4096) {
    throw new Error("Preview cannot be published without a complete reviewed selection");
  }
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("telegram-preview.json", directory), JSON.stringify(payload, null, 2));
  await writeFile(new URL("telegram-preview.txt", directory), payload.text);
  console.log(JSON.stringify({ date: issue.date, mode: payload.mode, itemMarketIds: payload.itemMarketIds, length: payload.text.length, prepared: true, sent: false }));
}

main().catch(() => { console.error("Preview preparation failed; nothing was sent."); process.exitCode = 1; });
