import type {
  DailyIssue,
  NewsBriefing,
  NewsItem,
  PlatformQuote,
  PredictionPlatform,
} from "./types";
import type { WcFixture } from "./wc-schedule";
import { formatCnDate, formatCnKickoff } from "./date";
import { formatPct, formatMove, formatVolume } from "./format";
import { teamZh } from "./wc-names";
import { catalystCalendar } from "./catalyst";
import { CATEGORY_META } from "./categories";

// One-way daily broadcast to a Telegram channel via the Bot API (no extra deps).
// Best-effort: never throws — a push failure must not fail the publish.
// Requires TELEGRAM_BOT_TOKEN (the bot must be an admin of the channel) and
// TELEGRAM_CHANNEL_ID (e.g. "@prediction_daily" or a numeric -100… id).

function topMovers(issue: DailyIssue, n = 3): string {
  // Prefer the headline 24h move (any outcome); fall back to the leading line.
  const moveOf = (m: DailyIssue["markets"][number]) => m.move24h ?? m.leadingChange;
  return issue.markets
    .filter((m) => {
      const mv = moveOf(m);
      return mv != null && Math.abs(mv) >= 0.01;
    })
    .sort((a, b) => Math.abs(moveOf(b)!) - Math.abs(moveOf(a)!))
    .slice(0, n)
    .map((m) => {
      const mv = moveOf(m)!;
      // When the move came from move24h, the figure belongs to the HEADLINE
      // outcome (often not the leader) — show that outcome, not outcomes[0].
      const opt = m.move24h != null ? m.headlineOption ?? m.outcomes[0].option : m.outcomes[0].option;
      const o = m.outcomes.find((x) => x.option === opt) ?? m.outcomes[0];
      const arrow = mv > 0 ? "▲" : "▼";
      const pts = (Math.abs(mv) * 100).toFixed(1);
      return `${arrow} ${clip(m.title, 48)} — ${clip(o.option, 24)} ${formatPct(o.probability)} (${pts}pt)`;
    })
    .join("\n");
}

async function sendMessage(text: string): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const channel = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !channel) return { sent: false, reason: "not configured" };
  // Telegram hard-limits a message to 4096 chars; clamp safely by code point
  // as a last resort so an over-length assembly never splits a surrogate pair.
  const safe = clampUtf16Safe(text, TELEGRAM_MAX_LEN);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: channel,
        text: safe,
        disable_web_page_preview: false,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error("[telegram] push failed:", res.status, body);
      return { sent: false, reason: `HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("[telegram] push error:", err);
    return { sent: false, reason: String(err) };
  }
}

function resultLine(f: WcFixture): string {
  const who =
    f.result === "draw"
      ? "战平"
      : f.result === "A"
        ? `${teamZh(f.teamA)} 胜`
        : f.result === "B"
          ? `${teamZh(f.teamB)} 胜`
          : "已结束";
  const score = f.score ? ` ${f.score}` : "";
  return `${teamZh(f.teamA)} vs ${teamZh(f.teamB)} — ${who}${score}`;
}

function fixtureLine(f: WcFixture): string {
  const kick = f.live ? "进行中" : f.kickoff ? formatCnKickoff(f.kickoff) : "待定";
  // The market's actual favorite — the draw included (common in group games).
  const best = Math.max(f.probA, f.probB, f.probDraw);
  // A freshly-listed fixture may have no parsed odds yet (all zero) — don't
  // assert "平局 0%" as the favorite; show kickoff + teams only.
  if (best <= 0) {
    return `${kick} ${teamZh(f.teamA)} vs ${teamZh(f.teamB)}（赔率待定）`;
  }
  const lead =
    best === f.probDraw
      ? `平局 ${formatPct(f.probDraw)}`
      : best === f.probA
        ? `${teamZh(f.teamA)}胜 ${formatPct(f.probA)}`
        : `${teamZh(f.teamB)}胜 ${formatPct(f.probB)}`;
  return `${kick} ${teamZh(f.teamA)} vs ${teamZh(f.teamB)}（${lead}）`;
}

// Truncate a market title for compact list lines.
function clip(s: string, n = 30): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function catalystBlock(issue: DailyIssue, n = 4): string {
  const entries = catalystCalendar(issue.markets).slice(0, n);
  if (!entries.length) return "";
  const lines = entries.map((e) => {
    const when = e.daysLeft === 0 ? "今日揭晓" : `${e.daysLeft}天后`;
    const cat = CATEGORY_META[e.category].label;
    return `· ${clip(e.title)}（${cat}）— ${e.leadOption} ${formatPct(e.leadProb)}｜${when}`;
  });
  return `📅 临近揭晓：\n${lines.join("\n")}\n\n`;
}

export type WcPushBlock = {
  headline: string;
  url: string;
  finished?: WcFixture[]; // last night's settled results
  upcoming?: WcFixture[]; // today's fixtures (kickoff + 1X2 odds)
  focus?: WcFixture | null; // tonight's focus fixture
};

export async function sendDailyPush(
  issue: DailyIssue,
  siteUrl: string,
  worldCup?: WcPushBlock
): Promise<{ sent: boolean; reason?: string }> {
  const permalink = `${siteUrl.replace(/\/$/, "")}/daily/${issue.date}`;
  const movers = topMovers(issue);

  // Investment read (资金信号 + 资产联动) — only when the edition carries it.
  let briefBlock = "";
  if (issue.briefing) {
    if (issue.briefing.moneyFlow) briefBlock += `💰 资金信号：\n${issue.briefing.moneyFlow}\n\n`;
    if (issue.briefing.assetLink) briefBlock += `🔗 资产联动：\n${issue.briefing.assetLink}\n\n`;
  }

  // 宏观视角 — a CORE-chip one-liner (all 10 sources in one line reads like a
  // wall on mobile) + 宏观定价 + 一周前瞻 (the highest-value read in a push).
  // The full section (三段 + 日历) lives on the web.
  let macroBlock = "";
  if (issue.macro) {
    const CORE_CHIPS = ["美债10Y", "联储目标", "标普500", "BTC", "VIX", "加密恐贪"];
    const chipLine = issue.macro.chips
      .filter((c) => CORE_CHIPS.includes(c.label))
      .slice(0, 5)
      .map((c) => `${c.label} ${c.value}${c.delta ? ` (${c.delta})` : ""}`)
      .join(" · ");
    const parts = [
      chipLine,
      issue.macro.view,
      issue.macro.watch ? `🔭 前瞻：${issue.macro.watch}` : "",
    ].filter((s) => s && s.trim().length > 0);
    if (parts.length) macroBlock = `🌍 宏观视角：\n${parts.join("\n")}\n\n`;
  }

  let wcBlock = "";
  if (worldCup) {
    const lines = [`🏆 世界杯：${worldCup.headline}`];
    const finished = (worldCup.finished ?? []).filter((f) => f.result).slice(0, 3);
    if (finished.length) {
      lines.push(`昨夜赛果（据 Polymarket 结算）：`);
      lines.push(...finished.map((f) => `· ${resultLine(f)}`));
    }
    const upcoming = (worldCup.upcoming ?? []).slice(0, 5);
    if (upcoming.length) {
      // Window spans ~28h, so kickoffs are often next-Beijing-day early hours —
      // each line carries the exact date; the header must not claim "今日".
      lines.push(`接下来的比赛（北京时间，附胜平负概率）：`);
      lines.push(...upcoming.map((f) => `· ${fixtureLine(f)}`));
    }
    if (worldCup.focus) lines.push(`今日焦点：${fixtureLine(worldCup.focus)}`);
    lines.push(`专题全文 → ${worldCup.url}`);
    wcBlock = lines.join("\n") + "\n\n";
  }

  const text =
    `📊 预测市场中文早报 · ${formatCnDate(issue.date)}\n\n` +
    `${issue.summary}\n\n` +
    briefBlock +
    macroBlock +
    (movers ? `📈 今日异动：\n${movers}\n\n` : "") +
    catalystBlock(issue) +
    wcBlock +
    `全文（前 ${issue.markets.length} 市场 + 中文解读）→ ${permalink}\n` +
    `以上为公开数据的信息解读，不构成投资建议`;

  return sendMessage(text);
}

// ── 新闻版推送（频道唯一日更）──────────────────────────────────
// 信号版仍在网站发布，Telegram 只推新闻版（v2 美股 & 加密快报，硬上限 ≤5 条）。

const TELEGRAM_MAX_LEN = 4096;
const MAX_NEWS_PUSH_ITEMS = 5;

const PLATFORM_HEADER_LABELS: Record<PredictionPlatform, string> = {
  polymarket: "Polymarket",
  kalshi: "Kalshi",
  manifold: "Manifold",
};

type NewsRenderProfile = {
  storyMaxCp: number;
  takeawayMaxCp: number;
  transmissionMaxCp: number;
  leadMaxCp: number;
  includeLead: boolean;
  includeMetrics: boolean;
  includeStory: boolean;
};

const NEWS_RENDER_PROFILES: readonly NewsRenderProfile[] = [
  {
    storyMaxCp: 160,
    takeawayMaxCp: 120,
    transmissionMaxCp: 100,
    leadMaxCp: 120,
    includeLead: true,
    includeMetrics: true,
    includeStory: true,
  },
  {
    storyMaxCp: 100,
    takeawayMaxCp: 80,
    transmissionMaxCp: 80,
    leadMaxCp: 80,
    includeLead: true,
    includeMetrics: false,
    includeStory: true,
  },
  {
    storyMaxCp: 60,
    takeawayMaxCp: 50,
    transmissionMaxCp: 50,
    leadMaxCp: 0,
    includeLead: false,
    includeMetrics: false,
    includeStory: true,
  },
  {
    storyMaxCp: 0,
    takeawayMaxCp: 40,
    transmissionMaxCp: 40,
    leadMaxCp: 0,
    includeLead: false,
    includeMetrics: false,
    includeStory: false,
  },
];

function cleanNewsText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

/** Clip by Unicode code point so a Telegram push never splits a surrogate pair. */
function clipCodePoints(value: unknown, maxCp: number): string {
  const cleaned = cleanNewsText(value);
  const points = Array.from(cleaned);
  if (points.length <= maxCp) return cleaned;
  if (maxCp <= 1) return points.slice(0, Math.max(0, maxCp)).join("");
  return `${points.slice(0, maxCp - 1).join("")}…`;
}

/** Clamp by UTF-16 code-unit limit without ever splitting a surrogate pair. */
function clampUtf16Safe(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  let out = "";
  for (const cp of Array.from(value)) {
    if (out.length + cp.length + 1 > maxLen) break;
    out += cp;
  }
  return `${out}…`;
}

function cleanHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function formatQuoteProb(p: number): string {
  if (!Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(1)}%`;
}

function formatQuoteMove(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m) || Math.abs(m) < 0.0005) return "";
  const sign = m > 0 ? "+" : "";
  return ` (${sign}${(m * 100).toFixed(1)}pt)`;
}

function formatPlatformQuote(q: PlatformQuote, includeMetrics: boolean): string {
  const isPlay = Boolean(q.isPlayMoney) || q.platform === "manifold";
  const label = isPlay
    ? "Manifold(模拟盘)"
    : q.platform === "polymarket"
      ? "Polymarket"
      : q.platform === "kalshi"
        ? "Kalshi"
        : cleanNewsText(q.platformLabel) || q.platform;
  const parts = [`${label} ${formatQuoteProb(q.probability)}${formatQuoteMove(q.move24h)}`];
  if (includeMetrics) {
    if (isPlay) {
      if (q.bettorCount != null && Number.isFinite(q.bettorCount) && q.bettorCount > 0) {
        parts.push(`${Math.round(q.bettorCount)}人`);
      }
    } else {
      if (q.volume24hr != null && Number.isFinite(q.volume24hr) && q.volume24hr > 0) {
        parts.push(`24h ${formatVolume(q.volume24hr)}`);
      }
      if (q.openInterest != null && Number.isFinite(q.openInterest) && q.openInterest > 0) {
        parts.push(`OI ${formatVolume(q.openInterest)}`);
      } else if (q.liquidity != null && Number.isFinite(q.liquidity) && q.liquidity > 0) {
        parts.push(`流动性 ${formatVolume(q.liquidity)}`);
      }
    }
  }
  return parts.join(" ");
}

function formatItemQuotes(item: NewsItem, includeMetrics: boolean): string {
  if (item.quotes && item.quotes.length > 0) {
    const rendered = item.quotes
      .slice(0, 3)
      .map((q) => formatPlatformQuote(q, includeMetrics));
    const spread =
      item.quotes.length >= 2 &&
      item.crossPlatformSpreadPt != null &&
      Number.isFinite(item.crossPlatformSpreadPt)
        ? `｜分歧 ${item.crossPlatformSpreadPt.toFixed(1)}pt`
        : "";
    return `📊 ${rendered.join(" ｜ ")}${spread}`;
  }

  // Legacy v1 fallback: never render `$0` for missing volume/liquidity.
  const move = formatMove(item.move24h);
  const opt = cleanNewsText(item.leadOption) || "领先选项";
  const parts = [
    `${opt} ${formatQuoteProb(item.leadProb)}${move.dir !== "flat" ? ` (${move.text})` : ""}`,
  ];
  if (includeMetrics) {
    if (Number.isFinite(item.volume24hr) && item.volume24hr > 0) {
      parts.push(`24h ${formatVolume(item.volume24hr)}`);
    }
    if (Number.isFinite(item.liquidity) && item.liquidity > 0) {
      parts.push(`流动性 ${formatVolume(item.liquidity)}`);
    }
  }
  return `📊 ${parts.join("｜")}`;
}

const PLATFORM_HEADER_ORDER: readonly PredictionPlatform[] = [
  "polymarket",
  "kalshi",
  "manifold",
];

function activePlatformLabels(items: readonly NewsItem[]): string[] {
  if (items.length === 0) return [];
  const seen = new Set<PredictionPlatform>();
  const add = (p: PredictionPlatform | undefined) => {
    if (p && p in PLATFORM_HEADER_LABELS) seen.add(p);
  };
  for (const item of items) {
    if (item.quotes && item.quotes.length > 0) {
      for (const q of item.quotes) add(q.platform);
    } else {
      add(item.primaryPlatform);
    }
  }
  // Legacy v1 items carry neither `quotes` nor `primaryPlatform`.
  if (seen.size === 0) return ["Polymarket"];
  return PLATFORM_HEADER_ORDER.filter((p) => seen.has(p)).map((p) => PLATFORM_HEADER_LABELS[p]);
}

function formatNewsItemBlock(
  item: NewsItem,
  index: number,
  profile: NewsRenderProfile,
  includeUrl = true
): string {
  const relLabel =
    item.relevance === "indirect"
      ? "间接传导"
      : item.relevance === "direct"
        ? "直接"
        : "";
  const scopeLabel =
    item.assetScope === "us_equities"
      ? "美股"
      : item.assetScope === "crypto"
        ? "加密"
        : item.assetScope === "both"
          ? "美股×加密"
          : "";
  const badgeParts = [relLabel, scopeLabel].filter(Boolean);
  const badge = badgeParts.length
    ? `[${badgeParts.join("·")}]`
    : `[${CATEGORY_META[item.category]?.label ?? "市场"}]`;
  const assets = (item.affectedAssets ?? []).map(cleanNewsText).filter(Boolean).slice(0, 4);
  const tagLine = `${index + 1}. ${badge}${assets.length ? ` ${assets.join(" · ")}` : ""}`;

  const lines: string[] = [tagLine, clipCodePoints(item.title, 80) || "未命名快报"];

  if (profile.includeStory) {
    const story = clipCodePoints(item.story, profile.storyMaxCp);
    if (story) lines.push(story);
  }

  lines.push(formatItemQuotes(item, profile.includeMetrics));

  if (item.relevance === "indirect") {
    const tx = clipCodePoints(item.transmission, profile.transmissionMaxCp);
    if (tx) lines.push(`🔗 传导：${tx}`);
  }

  const takeawaySource = cleanNewsText(item.tradingTakeaway) || cleanNewsText(item.significance);
  if (takeawaySource) {
    lines.push(`💡 ${clipCodePoints(takeawaySource, profile.takeawayMaxCp)}`);
  }

  if (includeUrl) {
    const safeUrl = cleanHttpsUrl(item.sourceUrl);
    if (safeUrl) lines.push(`→ ${safeUrl}`);
  }

  return lines.join("\n");
}

function buildNewsHeader(
  news: NewsBriefing,
  items: readonly NewsItem[],
  profile: NewsRenderProfile
): string {
  const platformList = activePlatformLabels(items);
  const metaLine = `${formatCnDate(news.date)} · 共 ${items.length} 条${platformList.length ? ` · ${platformList.join(" · ")}` : ""}`;
  const lines = ["📰 Prediction Daily · 美股 & 加密快报", metaLine];
  if (profile.includeLead) {
    const lead = clipCodePoints(news.marketDeskLead, profile.leadMaxCp);
    if (lead) lines.push(`🎯 ${lead}`);
  }
  return lines.join("\n");
}

function buildNewsFooter(news: NewsBriefing, siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `全文 → ${base}/news/${news.date}\n以上为公开数据的信息解读，不构成投资建议`;
}

/**
 * Pure formatter for the Telegram news push (v2 US equities & crypto desk format,
 * backwards-compatible with v1 rows). Hard-caps to 5 items and enforces Telegram's
 * 4096-char limit without ever splitting a URL or a UTF-16 surrogate pair.
 */
export function formatNewsPushText(news: NewsBriefing, siteUrl: string): string {
  const capped = news.items.slice(0, MAX_NEWS_PUSH_ITEMS);
  const footer = buildNewsFooter(news, siteUrl);

  if (capped.length === 0) {
    const emptyHeader = buildNewsHeader(news, [], NEWS_RENDER_PROFILES[0]);
    const text = [emptyHeader, "今日暂无达到美股/加密高信号门槛的预测市场快报。", footer].join("\n\n");
    return text.length <= TELEGRAM_MAX_LEN ? text : clampUtf16Safe(text, TELEGRAM_MAX_LEN);
  }

  // Try progressively tighter editorial profiles first to keep all <=5 items intact.
  for (const profile of NEWS_RENDER_PROFILES) {
    const header = buildNewsHeader(news, capped, profile);
    const blocks = capped.map((it, idx) => formatNewsItemBlock(it, idx, profile, true));
    const assembled = [header, ...blocks, footer].join("\n\n");
    if (assembled.length <= TELEGRAM_MAX_LEN) return assembled;
  }

  // Last-resort budget guard: assemble block-by-block with the tightest profile,
  // dropping trailing whole items (never slicing mid-item, mid-URL, or mid-emoji).
  const tightest = NEWS_RENDER_PROFILES[NEWS_RENDER_PROFILES.length - 1];
  const includedItems: NewsItem[] = [];
  const includedBlocks: string[] = [];

  for (const item of capped) {
    const nextItems = [...includedItems, item];
    const nextHeader = buildNewsHeader(news, nextItems, tightest);
    const withUrl = formatNewsItemBlock(item, includedItems.length, tightest, true);
    const candidate = [nextHeader, ...includedBlocks, withUrl, footer].join("\n\n");
    if (candidate.length <= TELEGRAM_MAX_LEN) {
      includedItems.push(item);
      includedBlocks.push(withUrl);
      continue;
    }
    // If an absurdly long URL alone caused the first item to overflow, omit the URL
    // rather than cutting mid-URL or returning zero items.
    if (includedItems.length === 0) {
      const withoutUrl = formatNewsItemBlock(item, 0, tightest, false);
      const fallback = [nextHeader, withoutUrl, footer].join("\n\n");
      if (fallback.length <= TELEGRAM_MAX_LEN) {
        includedItems.push(item);
        includedBlocks.push(withoutUrl);
      }
    }
    break;
  }

  if (includedBlocks.length === 0) {
    const minHeader = buildNewsHeader(news, [], tightest);
    const minimal = [minHeader, footer].join("\n\n");
    return minimal.length <= TELEGRAM_MAX_LEN ? minimal : clampUtf16Safe(minimal, TELEGRAM_MAX_LEN);
  }

  const finalHeader = buildNewsHeader(news, includedItems, tightest);
  return [finalHeader, ...includedBlocks, footer].join("\n\n");
}

export async function sendNewsPush(
  news: NewsBriefing,
  siteUrl: string
): Promise<{ sent: boolean; reason?: string }> {
  return sendMessage(formatNewsPushText(news, siteUrl));
}
