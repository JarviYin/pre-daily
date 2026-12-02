import type { DailyIssue, DailyMarket } from "./types";
import { CATEGORY_META } from "./categories";
import { formatCnDate } from "./date";
import { formatMove, formatPct, formatVolume } from "./format";

// ─────────────────────────────────────────────────────────────
// Bilingual presentation, shareable citations & commuter audio script.
//
// Strict honesty rules:
//  • Never fabricate translations or invent facts.
//  • Primary Chinese title comes ONLY from `market.analysis.zhTitle` (generated
//    directly from the market's own data) or an exact-slug match in `issue.news`.
//  • Original English market title is ALWAYS preserved for auditability.
// ─────────────────────────────────────────────────────────────

const OUTCOME_ZH: Record<string, string> = {
  yes: "是 (Yes)",
  no: "否 (No)",
  "no change": "维持不变 (No change)",
  unchanged: "维持不变",
  other: "其他",
  "其他": "其他",
};

/** Clean bilingual display for common prediction market outcome labels. */
export function formatOutcomeLabel(option: string): string {
  const trimmed = option.trim();
  const exact = OUTCOME_ZH[trimmed.toLowerCase()];
  if (exact) return exact;

  // Common FOMC basis-point labels: "25 bps decrease" / "50+ bps increase"
  const bpsDec = trimmed.match(/^(\d+\+?)\s*bps\s+decrease$/i);
  if (bpsDec) return `降息 ${bpsDec[1]}bp`;
  const bpsInc = trimmed.match(/^(\d+\+?)\s*bps\s+increase$/i);
  if (bpsInc) return `加息 ${bpsInc[1]}bp`;

  return trimmed;
}

/** Build a slug -> Chinese headline lookup from an issue's NewsBriefing (if present). */
export function buildNewsTitleMap(issue: Pick<DailyIssue, "news">): Map<string, string> {
  const map = new Map<string, string>();
  if (!issue.news?.items) return map;
  for (const item of issue.news.items) {
    if (item.slug && item.title) {
      map.set(item.slug, item.title);
    }
  }
  return map;
}

/**
 * Resolve a trustworthy Chinese headline for a market when available:
 *  1) `market.analysis.zhTitle` (v3.0 native per-market translation)
 *  2) Exact-slug match from `newsTitleMap` (works immediately on historical issues!)
 *  3) `null` → caller renders `market.title` cleanly without guessing.
 */
export function resolveMarketZhTitle(
  market: Pick<DailyMarket, "slug" | "title" | "analysis">,
  newsTitleMap?: ReadonlyMap<string, string>
): string | null {
  const direct = market.analysis?.zhTitle?.trim();
  if (direct && direct !== market.title.trim()) return direct;
  const fromNews = newsTitleMap?.get(market.slug)?.trim();
  if (fromNews && fromNews !== market.title.trim()) return fromNews;
  return null;
}

/** Format a compact 1-click shareable morning digest for WeChat / Telegram / Notes. */
export function buildEditionShareText(issue: DailyIssue, siteUrl = "https://www.pre-daily.com"): string {
  const titleMap = buildNewsTitleMap(issue);
  const headline = issue.narrative?.thesis || issue.summary;
  const topMarkets = issue.markets.slice(0, 5).map((m, idx) => {
    const lead = m.outcomes[0];
    const mv = formatMove(m.move24h ?? m.leadingChange);
    const label = resolveMarketZhTitle(m, titleMap) ?? m.title;
    return `${idx + 1}. [${CATEGORY_META[m.category].label}] ${label}\n   → ${formatOutcomeLabel(lead?.option ?? "—")} ${formatPct(lead?.probability ?? 0)}（24h ${mv.text}｜流动性 ${formatVolume(m.liquidity)}）`;
  });

  const recapLine = issue.recap
    ? `🔁 昨日复盘：${issue.recap.verdict === "hit" ? "✅兑现" : issue.recap.verdict === "miss" ? "❌证伪" : "⏳未定"} · ${issue.recap.summary}\n`
    : "";

  return [
    `📊 Prediction Daily · 预测市场中文早报（${formatCnDate(issue.date)}）`,
    recapLine + `🎯 今日核心论点：${headline}`,
    "",
    "🔥 核心定价信号：",
    ...topMarkets,
    "",
    `🔗 完整早报与深度复盘：${siteUrl.replace(/\/$/, "")}/daily/${issue.date}`,
    "（基于 Polymarket 公开真实数据，仅供参考，不构成投资建议）",
  ].join("\n");
}

/** Format a single market's signal citation for instant sharing. */
export function buildCardShareText(
  market: DailyMarket,
  date: string,
  siteUrl = "https://www.pre-daily.com",
  zhTitle?: string | null
): string {
  const lead = market.outcomes[0];
  const mv = formatMove(market.move24h ?? market.leadingChange);
  const kalshi = market.analysis?.kalshiRef;
  const lines = [
    `📌 [${CATEGORY_META[market.category].label}] ${zhTitle || market.title}`,
    zhTitle ? `原题：${market.title}` : "",
    `📊 当前定价：${formatOutcomeLabel(lead?.option ?? "—")} ${formatPct(lead?.probability ?? 0)}（24h ${mv.text}｜24h量 ${formatVolume(market.volume24hr)}｜流动性 ${formatVolume(market.liquidity)}）`,
    kalshi
      ? `⚖️ 跨平台对照：Kalshi ${(kalshi.probability * 100).toFixed(0)}%（价差 ${kalshi.spreadPt >= 0 ? "+" : ""}${kalshi.spreadPt.toFixed(1)}pt）`
      : "",
    market.analysis?.insight ? `💡 解读：${market.analysis.insight}` : "",
    market.analysis?.signal ? `🧭 信号：${market.analysis.signal}` : "",
    `🔗 轨迹与历期解读：${siteUrl.replace(/\/$/, "")}/market/${market.slug} （${date} 刊）`,
  ].filter(Boolean);
  return lines.join("\n");
}

export type AudioSegment = {
  id: string;
  label: string;
  text: string;
};

/**
 * Build a natural, structured 3-minute Chinese commuter audio script strictly
 * from the issue's verified fields (zero hallucination, pure template assembly).
 */
export function buildAudioSegments(issue: DailyIssue): AudioSegment[] {
  const titleMap = buildNewsTitleMap(issue);
  const segments: AudioSegment[] = [];

  // 1. Opening + Thesis / Summary
  const thesisText = issue.narrative?.thesis
    ? `今日主编核心论点：${issue.narrative.thesis}。${issue.summary}`
    : `今日异动主线：${issue.summary}`;
  segments.push({
    id: "intro",
    label: "早报导语与今日论点",
    text: `早上好，欢迎收听 ${formatCnDate(issue.date)} Prediction Daily 预测市场中文早报。${thesisText}`,
  });

  // 2. Yesterday Recap (if present)
  if (issue.recap) {
    const verdictZh =
      issue.recap.verdict === "hit"
        ? "判断兑现"
        : issue.recap.verdict === "miss"
          ? "判断证伪"
          : "维持待定观察";
    segments.push({
      id: "recap",
      label: "昨日判断复盘",
      text: `先看昨日复盘：对照 ${formatCnDate(issue.recap.prevDate)} 早报，结果为${verdictZh}。${issue.recap.summary}。${issue.recap.detail || ""}`,
    });
  }

  // 3. Hero Mover
  const hero = issue.markets.find((m) => m.role === "hero") ?? issue.markets[0];
  if (hero) {
    const lead = hero.outcomes[0];
    const name = resolveMarketZhTitle(hero, titleMap) ?? hero.title;
    const mv = formatMove(hero.move24h ?? hero.leadingChange);
    segments.push({
      id: "hero",
      label: "今日最大异动",
      text: `今日头号异动来自${CATEGORY_META[hero.category].label}板块：${name}。领先选项 ${formatOutcomeLabel(lead?.option ?? "")} 当前概率 ${formatPct(lead?.probability ?? 0)}，过去24小时变动 ${mv.text}。${hero.analysis?.insight ?? ""} ${hero.analysis?.signal ?? ""}`,
    });
  }

  // 4. Top Heat Signals (top 3 non-hero markets)
  const heatTop = issue.markets.filter((m) => m !== hero).slice(0, 3);
  if (heatTop.length > 0) {
    const body = heatTop
      .map((m, idx) => {
        const lead = m.outcomes[0];
        const name = resolveMarketZhTitle(m, titleMap) ?? m.title;
        return `第 ${idx + 1} 条，${CATEGORY_META[m.category].label}：${name}，当前领先概率 ${formatPct(lead?.probability ?? 0)}。${m.analysis?.insight ?? ""}`;
      })
      .join(" ");
    segments.push({
      id: "heat",
      label: "焦点热度榜",
      text: `接下来速览三条焦点热度信号：${body}`,
    });
  }

  // 5. Macro & Watchlist Closing
  const watchParts = [
    issue.macro?.view,
    issue.narrative?.watch ? `明日重点观察：${issue.narrative.watch}` : issue.macro?.watch,
  ].filter(Boolean);
  segments.push({
    id: "closing",
    label: "宏观视角与明日观察",
    text:
      (watchParts.length > 0 ? watchParts.join("。") + "。" : "") +
      "以上就是本期早报核心内容，所有概率均来自公开预测市场定价，不构成投资建议。",
  });

  return segments;
}
