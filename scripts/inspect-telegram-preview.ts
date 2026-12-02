/** Read-only target inspection. Never prints tokens or message content. */
import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const target = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !target) {
    console.log(JSON.stringify({ configured: false }));
    return;
  }
  async function read(method: string, body: Record<string, unknown> = {}) {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10_000), redirect: "error",
    });
    const data = await response.json() as { ok?: boolean; result?: Record<string, unknown> };
    if (!response.ok || !data.ok || !data.result) throw new Error("Telegram target inspection failed");
    return data.result;
  }
  const bot = await read("getMe");
  const chat = await read("getChat", { chat_id: target });
  console.log(JSON.stringify({ configured: true, botUsername: bot.username, target: { id: chat.id, type: chat.type, title: chat.title, username: chat.username }, typesafeKeyConfigured: Boolean(process.env.TYPESAFE_API_KEY) }, null, 2));
}
main().catch(() => { console.error("Could not verify Telegram target; no message was sent."); process.exitCode = 1; });
