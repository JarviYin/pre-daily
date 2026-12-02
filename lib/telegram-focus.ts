import { CATEGORY_META } from "./categories";
import { formatMove, formatPct } from "./format";
import type { Category, DailyIssue, DailyMarket } from "./types";

/** A reviewable payload for a focused Telegram broadcast. This module never sends it. */
export type TelegramFocusMode = "jev" | "category" | "editorial";

export type TelegramInlineKeyboard = {
  inline_keyboard: Array<Array<{ text: string; url: string }>>;
};

export type TelegramFocusItem = {
  marketId: string;
};

export type TelegramFocusPushInput = {
  issue: DailyIssue;
  /** IDs selected upstream (for example, a validated Jev response). */
  items?: readonly TelegramFocusItem[];
  mode: TelegramFocusMode;
  /** Public site origin only. Invalid or local URLs are deliberately omitted. */
  siteUrl: string;
  /** A preview is never accompanied by clickable controls. */
  preview: boolean;
};

export type TelegramFocusPush = {
  text: string;
  itemMarketIds: string[];
  mode: TelegramFocusMode;
  preview: boolean;
  inlineKeyboard?: TelegramInlineKeyboard;
  droppedCount: number;
};

const TELEGRAM_TEXT_LIMIT = 4096;
const MAX_SOURCE_URL_LENGTH = 1024;
const MAX_ITEMS = 3;

const CATEGORY_TAGS: Record<Category, string> = {
  macro: "#宏观",
  crypto: "#加密",
  sports: "#体育",
  geopolitics: "#地缘政治",
  politics: "#政治",
  ai: "#AI",
  tech: "#科技",
  other: "#其他",
};

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  // Keep newlines useful to Telegram, while preventing control characters from
  // turning model-provided text into deceptive formatting.
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

/** Clips by code point, so a Telegram message never ends on half a surrogate. */
function clipText(value: unknown, maxCodePoints: number): string {
  const points = Array.from(cleanText(value));
  return points.length > maxCodePoints ? `${points.slice(0, Math.max(0, maxCodePoints - 1)).join("")}…` : points.join("");
}

function isTrustedPolymarketEventUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MAX_SOURCE_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "polymarket.com" &&
      /^\/event\/[^/]+/.test(url.pathname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function publicEditionUrl(siteUrl: string, date: string): string | null {
  try {
    const origin = new URL(siteUrl);
    const hostname = origin.hostname.toLowerCase();
    const private172 = /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);
    if (
      origin.protocol !== "https:" ||
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      /^127\./.test(hostname) ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      private172 ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      origin.username ||
      origin.password
    ) {
      return null;
    }
    return new URL(`/daily/${encodeURIComponent(date)}`, origin).toString();
  } catch {
    return null;
  }
}

function snapshotTime(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "刊发快照时间未提供";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(timestamp))
    .replaceAll("/", "-");
}

function selectionNote(mode: TelegramFocusMode): string {
  switch (mode) {
    case "jev":
      return "本期由 Jev 对已刊市场做相关性筛选；概率、解读与来源仍来自原刊快照。";
    case "category":
      return "Jev 流程待接通，当前按公开栏目筛选；概率、解读与来源仍来自原刊快照。";
    default:
      return "本期为编辑精选；概率、解读与来源仍来自原刊快照。";
  }
}

function leadingLine(market: DailyMarket): string {
  const leading = market.outcomes[0];
  if (!leading) return "领先选项：原刊未提供";
  // `leadingChange` belongs to the leading option. Do not substitute move24h:
  // it may belong to a different, non-leading outcome.
  const change = market.leadingChange == null ? "变化数据未提供" : formatMove(market.leadingChange).text;
  return `领先选项：${clipText(leading.option, 72)} ${formatPct(leading.probability)}｜24h ${change}`;
}

function marketBlock(market: DailyMarket, index: number): string {
  const tag = CATEGORY_TAGS[market.category] ?? "#其他";
  const category = CATEGORY_META[market.category]?.label ?? "其他";
  const analysis = market.analysis;
  const lines = [
    `${index + 1}. ${tag} ${clipText(market.title, 120) || "未命名市场"}`,
    `${category}｜${leadingLine(market)}`,
    analysis?.insight ? `原刊解读：${clipText(analysis.insight, 300)}` : "原刊解读：本刊未提供",
  ];
  if (analysis?.risk) lines.push(`风险提示：${clipText(analysis.risk, 150)}`);
  if (isTrustedPolymarketEventUrl(market.sourceUrl)) lines.push(`来源：${market.sourceUrl}`);
  return lines.join("\n");
}

function selectedMarkets(issue: DailyIssue, requested: readonly TelegramFocusItem[] | undefined): DailyMarket[] {
  const byId = new Map<string, DailyMarket>();
  for (const market of issue.markets) {
    const id = cleanText(market.marketId);
    if (id && !byId.has(id)) byId.set(id, market);
  }

  // An explicit [] means that upstream found no match. Only an omitted `items`
  // asks for the editorial default selection.
  const ids = requested === undefined
    ? issue.markets.map((market) => cleanText(market.marketId))
    : requested.map((item) => cleanText(item?.marketId)).filter(Boolean);
  const seen = new Set<string>();
  const result: DailyMarket[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const market = byId.get(id);
    if (!market) continue;
    result.push(market);
    if (result.length === MAX_ITEMS) break;
  }
  return result;
}

/**
 * Formats a short public-channel selection from one already-published issue.
 * It intentionally has no fetch, storage, model or Telegram side effects.
 */
export function formatTelegramFocusPush(input: TelegramFocusPushInput): TelegramFocusPush {
  const editionUrl = publicEditionUrl(input.siteUrl, input.issue.date);
  const header = input.preview ? "📊 预测市场早报 · 推送样稿" : "📊 预测市场早报 · 精选";
  const intro = input.preview
    ? `历史样刊 ${input.issue.date} · 非今日资讯。最多三条精选，无需选择兴趣标签；标签仅用于扫读。用于新版推送体验，非正式日更。`
    : "以下为公开频道内容，不要求读者设置或选择兴趣标签；数据为刊发快照，非实时行情。";
  const selected = selectedMarkets(input.issue, input.items);
  const blocks: string[] = [header, `${input.issue.date}｜刊发快照：${snapshotTime(input.issue.generatedAt)}`, intro, selectionNote(input.mode)];
  const included: DailyMarket[] = [];

  for (const market of selected) {
    const block = marketBlock(market, included.length);
    // Never cut a URL or a unicode code point to meet Telegram's limit. A full
    // item is preferable to a malformed fourth item.
    const candidate = [...blocks, block, "完整早报：" + (editionUrl ?? "链接暂不可用"), "以上为公开数据的信息解读，不构成投资建议"].join("\n\n");
    if (candidate.length > TELEGRAM_TEXT_LIMIT) break;
    blocks.push(block);
    included.push(market);
  }

  if (!included.length) {
    blocks.push("本期没有满足展示条件的市场条目；请阅读完整早报核对原刊。");
  }
  blocks.push(`完整早报：${editionUrl ?? "链接暂不可用"}`);
  blocks.push("以上为公开数据的信息解读，不构成投资建议");

  // Header/footer are bounded. This final guard is defensive for a malformed
  // issue date/site URL; it removes whole optional blocks rather than slicing.
  while (blocks.join("\n\n").length > TELEGRAM_TEXT_LIMIT && included.length) {
    included.pop();
    blocks.splice(4 + included.length, 1);
  }
  const text = blocks.join("\n\n");
  const inlineKeyboard = !input.preview && editionUrl
    ? { inline_keyboard: [[{ text: "阅读完整早报 →", url: editionUrl }]] }
    : undefined;

  return {
    text,
    itemMarketIds: included.map((market) => market.marketId),
    mode: input.mode,
    preview: input.preview,
    inlineKeyboard,
    droppedCount: Math.max(0, selected.length - included.length),
  };
}
