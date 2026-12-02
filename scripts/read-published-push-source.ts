/** Read only the already-published, public edition. No generation or DB write. */
import { config } from "dotenv";
import { mkdir, writeFile } from "node:fs/promises";
import { getLatestIssue } from "../lib/db/queries";
config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const issue = await getLatestIssue();
  if (!issue) throw new Error("No published edition available");
  const directory = new URL("../qa/focus/", import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("push-source.json", directory), JSON.stringify(issue, null, 2));
  console.log(JSON.stringify({ date: issue.date, generatedAt: issue.generatedAt, markets: issue.markets.length, newsItems: issue.news?.items.length ?? 0, path: "qa/focus/push-source.json", source: "published edition, read-only" }));
}
main().then(() => process.exit(0)).catch(() => { console.error("Published edition unavailable; nothing was generated, written to DB, or sent."); process.exit(1); });
