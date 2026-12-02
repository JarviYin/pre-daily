/**
 * Sends one pre-reviewed Telegram focus sample only when explicitly requested.
 * Dry-run is local-only; it never loads credentials or opens a network request.
 */
import { createHash } from "node:crypto";
import { mkdir, open, readFile, writeFile } from "node:fs/promises";
import { config } from "dotenv";

const categoryPaths = {
  payload: new URL("../qa/focus/telegram-preview.json", import.meta.url),
  receipt: new URL("../qa/focus/telegram-preview-attempt.json", import.meta.url),
};
const jevPaths = {
  payload: new URL("../qa/focus/telegram-jev-preview.json", import.meta.url),
  modelReceipt: new URL("../qa/focus/channel-jev-attempt.json", import.meta.url),
  receipt: new URL("../qa/focus/telegram-jev-preview-attempt.json", import.meta.url),
};
const expectedBotUsername = "predailybot";
const expectedChannelUsername = "predaily";

type InlineKeyboard = { inline_keyboard: Array<Array<{ text: string; url: string }>> };
type PayloadMode = "category" | "jev";
type Payload = { text: string; inlineKeyboard?: InlineKeyboard; mode: PayloadMode; preview: true };
type DeliveryPlan = { kind: PayloadMode; send: boolean; paths: typeof categoryPaths | typeof jevPaths };
type TelegramChat = { id?: string | number; type?: unknown; username?: unknown };
type TelegramUser = { username?: unknown };
type TelegramMessage = { message_id?: unknown; text?: unknown; chat?: TelegramChat };
type TelegramReply = { ok?: unknown; result?: TelegramMessage };

function fail(message: string): never {
  throw new Error(message);
}

function validateKeyboard(value: unknown): InlineKeyboard | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Payload keyboard is invalid.");
  const rows = (value as { inline_keyboard?: unknown }).inline_keyboard;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 8) fail("Payload keyboard is invalid.");
  for (const row of rows) {
    if (!Array.isArray(row) || row.length === 0 || row.length > 8) fail("Payload keyboard is invalid.");
    for (const button of row) {
      if (!button || typeof button !== "object") fail("Payload keyboard is invalid.");
      const { text, url } = button as { text?: unknown; url?: unknown };
      if (typeof text !== "string" || !text.trim() || text.length > 64 || typeof url !== "string") fail("Payload keyboard is invalid.");
      let parsed: URL;
      try { parsed = new URL(url); } catch { fail("Payload keyboard is invalid."); }
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) fail("Payload keyboard is invalid.");
    }
  }
  return value as InlineKeyboard;
}

async function loadPayload(plan: DeliveryPlan): Promise<Payload> {
  let raw: string;
  try { raw = await readFile(plan.paths.payload, "utf8"); } catch { fail("Reviewed preview payload is missing."); }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { fail("Reviewed preview payload is invalid."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail("Reviewed preview payload is invalid.");
  const { text, inlineKeyboard, mode, preview } = parsed as { text?: unknown; inlineKeyboard?: unknown; mode?: unknown; preview?: unknown };
  if (typeof text !== "string" || !text.trim() || text.length > 4096) fail("Reviewed preview text is invalid.");
  if (mode !== plan.kind || preview !== true || !text.includes("历史样刊")) {
    fail("Reviewed payload does not represent the requested preview.");
  }
  if (plan.kind === "category" && !text.includes("Jev 流程待接通")) fail("Reviewed payload does not represent the approved category preview.");
  if (plan.kind === "jev" && !text.includes("由 Jev 对已刊市场做相关性筛选")) fail("Reviewed payload does not represent a verified Jev preview.");
  return { text, inlineKeyboard: validateKeyboard(inlineKeyboard), mode: plan.kind, preview: true };
}

function payloadHash(payload: Payload): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

async function telegram(token: string, method: string, body: Record<string, unknown>): Promise<TelegramReply> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  });
  let data: TelegramReply;
  try { data = await response.json() as TelegramReply; } catch { fail("Telegram did not return a usable response."); }
  if (!response.ok || data.ok !== true) fail("Telegram request was not accepted.");
  return data;
}

function requireChat(value: TelegramChat | undefined, expectedId?: string): { id: string; username: string } {
  if (!value || value.type !== "channel" || value.username !== expectedChannelUsername || (typeof value.id !== "string" && typeof value.id !== "number")) {
    fail("Telegram target verification failed.");
  }
  const id = String(value.id);
  if (expectedId && id !== expectedId) fail("Telegram response did not match the verified target.");
  return { id, username: value.username };
}

async function verifyJevPreparation(payloadHashValue: string) {
  let raw: string;
  try { raw = await readFile(jevPaths.modelReceipt, "utf8"); } catch { fail("Verified Jev preparation receipt is missing."); }
  let receipt: unknown;
  try { receipt = JSON.parse(raw); } catch { fail("Verified Jev preparation receipt is invalid."); }
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) fail("Verified Jev preparation receipt is invalid.");
  const typed = receipt as { passed?: unknown; modelReturned?: unknown; payloadHash?: unknown };
  if (typed.passed !== true || typed.modelReturned !== "jev-1.14.0" || typed.payloadHash !== payloadHashValue) {
    fail("Jev preparation receipt does not match this payload.");
  }
}

async function createReceipt(hash: string, receiptPath: URL) {
  await mkdir(new URL("../qa/focus/", import.meta.url), { recursive: true });
  const handle = await open(receiptPath, "wx");
  const receipt: Record<string, unknown> = {
    startedAt: new Date().toISOString(),
    payloadHash: hash,
    status: "started",
  };
  await handle.writeFile(JSON.stringify(receipt, null, 2));
  await handle.close();
  return receipt;
}

async function saveReceipt(receipt: Record<string, unknown>, receiptPath: URL) {
  receipt.finishedAt = new Date().toISOString();
  await writeFile(receiptPath, JSON.stringify(receipt, null, 2));
}

async function main() {
  const argument = process.argv[2];
  if (process.argv.length > 3 || ![undefined, "--send", "--dry-run-jev", "--send-jev"].includes(argument)) {
    fail("Use no arguments, --send, --dry-run-jev, or --send-jev.");
  }
  const plan: DeliveryPlan = argument === "--dry-run-jev" || argument === "--send-jev"
    ? { kind: "jev", send: argument === "--send-jev", paths: jevPaths }
    : { kind: "category", send: argument === "--send", paths: categoryPaths };
  const payload = await loadPayload(plan);
  const hash = payloadHash(payload);
  if (plan.kind === "jev") await verifyJevPreparation(hash);
  if (!plan.send) {
    console.log(JSON.stringify({ dryRun: true, mode: plan.kind, payloadHash: hash, textLength: payload.text.length, hasInlineKeyboard: Boolean(payload.inlineKeyboard) }));
    return;
  }

  config({ path: [".env.local", ".env"], quiet: true });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const target = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !target) fail("Telegram delivery is not configured.");

  const bot = await telegram(token, "getMe", {});
  if ((bot.result as TelegramUser | undefined)?.username !== expectedBotUsername) fail("Telegram bot verification failed.");
  const inspected = await telegram(token, "getChat", { chat_id: target });
  const expectedChat = requireChat(inspected.result?.chat ?? inspected.result as TelegramChat);

  let receipt: Record<string, unknown>;
  try { receipt = await createReceipt(hash, plan.paths.receipt); } catch { fail("A delivery attempt already exists; no retry was sent."); }
  try {
    const body: Record<string, unknown> = {
      chat_id: target,
      text: payload.text,
      disable_notification: true,
      link_preview_options: { is_disabled: true },
    };
    if (payload.inlineKeyboard) body.reply_markup = payload.inlineKeyboard;
    const delivered = await telegram(token, "sendMessage", body);
    const message = delivered.result;
    const chat = requireChat(message?.chat, expectedChat.id);
    const messageId = typeof message?.message_id === "number" && Number.isInteger(message.message_id) ? message.message_id : null;
    const textMatches = message?.text === payload.text;
    if (!messageId || !textMatches || chat.username !== expectedChannelUsername) fail("Telegram response could not be verified.");
    receipt.status = "verified";
    receipt.messageId = messageId;
    receipt.publicPostUrl = `https://t.me/${expectedChannelUsername}/${messageId}`;
    receipt.matched = true;
  } catch {
    receipt.status = "uncertain";
    receipt.matched = false;
    await saveReceipt(receipt, plan.paths.receipt);
    fail("Telegram delivery could not be verified; no retry was sent.");
  }
  await saveReceipt(receipt, plan.paths.receipt);
  console.log(JSON.stringify({ status: receipt.status, publicPostUrl: receipt.publicPostUrl, matched: receipt.matched }));
}

main().catch(() => {
  // Network exceptions can contain request URLs, including the bot token.
  console.error("Telegram preview could not complete. No retry was sent; inspect the local receipt before continuing.");
  process.exitCode = 1;
});
