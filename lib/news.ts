// 新闻版 v2（US Equities & Crypto Multi-Platform News Desk）生成：
// 从 Polymarket + Kalshi（CFTC 合规美元盘口）+ Manifold（MANA 模拟盘情绪参考）
// 拉取实时美股与加密相关候选池，经单次 LLM 调用筛选 ≤5 条高信号交易快报，
// 区分直接相关（direct）与间接传导（indirect），并确定性注入所有盘口报价、
// 跨平台分歧与可信 URL。
//
// 诚实纪律（零编造铁律）：
//  • slug 必须原样来自真实多平台候选池，模型编造的 slug 直接丢弃；
//  • 概率、24h 变化、成交量、流动性、OI、quotes、crossPlatformSpreadPt、
//    sourceUrl、hasDossier 全部由本模块从候选对象确定性注入，非模型产出；
//  • platforms 仅列出最终条目 quotes 中真实出现的平台；
//  • 有效条目 < MIN_ITEMS (1) 时抛错降级，绝不硬凑娱乐/体育噪声；硬上限 MAX_ITEMS (5)。
import {
  client,
  analysisModelId,
  estimateCost,
  thinkingParam,
  withLlmRetry,
  type Usage,
} from "./llm";
import { CATEGORY_META } from "./categories";
import { formatVolume } from "./format";
import { MIN_ITEMS, parseNewsBriefingV2 } from "./news-validation";
import {
  fetchMultiPlatformFinancePool,
  type NormalizedPlatformMarket,
} from "./platforms";
import type {
  DailyIssue,
  NewsAssetScope,
  NewsBriefing,
  NewsItem,
  NewsRelevance,
  PlatformQuote,
  PredictionPlatform,
} from "./types";

const PLATFORM_ORDER: readonly PredictionPlatform[] = ["polymarket", "kalshi", "manifold"];

const PLATFORM_PROMPT_LABELS: Record<PredictionPlatform, string> = {
  polymarket: "Polymarket",
  kalshi: "Kalshi(CFTC美元)",
  manifold: "Manifold(MANA模拟盘)",
};

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

function formatQuoteForPrompt(q: PlatformQuote): string {
  const label = PLATFORM_PROMPT_LABELS[q.platform] ?? q.platformLabel;
  const mv =
    q.move24h != null && Number.isFinite(q.move24h) && Math.abs(q.move24h) >= 0.0005
      ? ` ${q.move24h >= 0 ? "+" : ""}${(q.move24h * 100).toFixed(1)}pt`
      : "";
  const metrics: string[] = [];
  if (q.isPlayMoney || q.platform === "manifold") {
    if (q.bettorCount != null && q.bettorCount > 0) {
      metrics.push(`${Math.round(q.bettorCount)}人参与/模拟盘`);
    } else {
      metrics.push("模拟盘");
    }
  } else {
    if (q.volume24hr != null && q.volume24hr > 0) metrics.push(`24h ${formatVolume(q.volume24hr)}`);
    if (q.openInterest != null && q.openInterest > 0) metrics.push(`OI ${formatVolume(q.openInterest)}`);
    if (q.liquidity != null && q.liquidity > 0) metrics.push(`流动性 ${formatVolume(q.liquidity)}`);
  }
  const suffix = metrics.length > 0 ? `(${metrics.join(", ")})` : "";
  return `${label}: ${q.option} ${pct(q.probability)}${mv}${suffix}`;
}

function formatCandidateLine(c: NormalizedPlatformMarket, index: number, nowMs: number): string {
  const primaryLabel = PLATFORM_PROMPT_LABELS[c.primaryPlatform];
  const quoteStr = c.quotes.map(formatQuoteForPrompt).join(" ｜ ");
  const spreadStr =
    c.crossPlatformSpreadPt != null && c.quotes.length >= 2
      ? `｜跨平台分歧 ${c.crossPlatformSpreadPt.toFixed(1)}pt`
      : "";
  const assetsStr = c.matchedAssets.length > 0 ? `｜关联资产=${c.matchedAssets.join(",")}` : "";
  const daysLeft =
    c.endDate && Number.isFinite(Date.parse(c.endDate))
      ? `｜${Math.max(0, Math.round((Date.parse(c.endDate) - nowMs) / 86_400_000))}天后截止`
      : "";
  return (
    `${index + 1}. slug=${c.slug} [${primaryLabel}] [${CATEGORY_META[c.category].label}] ` +
    `[参考分类:${c.relevance}/${c.assetScope}] ${c.title}\n` +
    `   报价：${quoteStr}${spreadStr}${assetsStr}${daysLeft}`
  );
}

/**
 * Pure prompt builder for the v2 multi-platform US equities & crypto news desk.
 */
export function buildNewsPromptV2(
  issue: Pick<DailyIssue, "date" | "summary">,
  candidates: readonly NormalizedPlatformMarket[],
  activePlatforms: readonly PredictionPlatform[],
  nowMs = Date.now()
): string {
  const platformSummary =
    activePlatforms.length > 0
      ? activePlatforms.map((p) => PLATFORM_PROMPT_LABELS[p]).join("、")
      : "Polymarket";
  const lines = candidates.map((c, i) => formatCandidateLine(c, i, nowMs));

  return (
    `今日（${issue.date}）多平台预测市场真实候选数据（活跃来源：${platformSummary}；slug 仅用于定位，严禁改动）：\n` +
    `${lines.join("\n")}\n\n` +
    `今日主刊参考主线：${issue.summary}\n\n` +
    "请作为「美股 & Crypto 多平台预测市场交易快报主编」，从中严格精选 1 至 5 条（建议 4–5 条，硬上限 5 条；高信号不足时宁缺毋滥，绝不塞入体育、娱乐或无关事件凑数）最有投资与交易价值的快报，输出严格 JSON 对象（顶层必须是含 marketDeskLead 与 items 的对象）：\n" +
    "{\n" +
    '  "marketDeskLead": "1句（15-120字）概括今日美股与加密预测市场的核心主线与跨平台定价信号",\n' +
    '  "items": [\n' +
    "    {\n" +
    '      "slug": "必须原样来自上方候选列表的 slug，严禁改动或虚构",\n' +
    '      "title": "断言式快报标题（≤50字，必须含具体数字/概率，如「美联储1月加息25bp概率升至76.2%，Kalshi报78.5%」）",\n' +
    '      "story": "发生了什么（2-3句）：客观叙述各平台最新概率、24h变化或跨平台分歧；数据未提供催化原因时如实写「盘口数据未显示具体催化」，严禁编造新闻事件",\n' +
    '      "significance": "市场含义（1-2句）：对美股指数/个股、美债利率或加密资产的定价含义",\n' +
    '      "tradingTakeaway": "交易视角（1句）：基于当前概率、流动性/OI、跨平台分歧或截止日期的具体观察点与风控提示",\n' +
    '      "confidence": "可信度注记（1句，≤45字）：资金深度/OI/跨平台一致度/临近截止；若仅 Manifold 必须明确标注「模拟盘情绪参考」",\n' +
    '      "relevance": "direct 或 indirect",\n' +
    '      "assetScope": "us_equities 或 crypto 或 both",\n' +
    '      "affectedAssets": ["1-4个真实资产代码，如 BTC, ETH, SPX, NDX, NVDA, US10Y, OIL"],\n' +
    '      "transmission": "仅当 relevance 为 indirect 时必填（8-200字）：1句写清从该事件到美股/加密的因果传导链；direct 条目可省略"\n' +
    "    }\n" +
    "  ]\n" +
    "}\n\n" +
    "选材与编辑纪律：\n" +
    "1. 多平台视角：优先挑选多平台同题印证或出现跨平台分歧的宏观/加密/美股事件；若 Kalshi（CFTC 美元盘口）或 Manifold（MANA 模拟盘）有独特高信号美股/加密合约，请主动纳入以形成跨平台互补，严禁只挑 Polymarket。\n" +
    "2. 诚实区分模拟盘：引用 Manifold 时必须标明其为 MANA 模拟盘情绪参考，绝不可将其写为真金白银美元成交量。\n" +
    "3. 直接 vs 间接：direct 指直接定价美股/加密资产或美联储/CPI/衰退/AI 科技巨头；indirect 指关税、地缘/油价、美国财政或供应链等外生催化——indirect 必须写出清晰的 transmission 传导路径。\n" +
    "4. 排序：items[0] 为今日最具交易价值的头条，其余按「资产相关性 × 跨平台确信度/分歧 × 24h异动与临近催化」降序，严格不超过 5 条。"
  );
}

function normalizeFallbackAssets(raw: readonly string[]): string[] | undefined {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const cleaned = entry.trim().replace(/^[$#]+/, "").toUpperCase();
    if (!cleaned || cleaned.length > 24 || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= 4) break;
  }
  return out.length > 0 ? out : undefined;
}

export interface AssembleNewsBriefingV2Input {
  date: string;
  raw: string;
  candidates: readonly NormalizedPlatformMarket[];
  modelId: string;
  costUsd: number;
  generatedAt?: string;
}

/**
 * Pure deterministic v2 assembly: validates LLM JSON against candidate slugs,
 * enforces <=5 hard cap and indirect transmission invariant, and injects all
 * market quotes, spread, URLs, and dossier linkage directly from verified data.
 */
export function assembleNewsBriefingV2(input: AssembleNewsBriefingV2Input): NewsBriefing {
  if (input.candidates.length === 0) {
    throw new Error("news briefing: multi-platform finance candidate pool is empty");
  }

  const bySlug = new Map(input.candidates.map((c) => [c.slug, c]));
  const parsed = parseNewsBriefingV2(input.raw, new Set(bySlug.keys()));

  const items: NewsItem[] = [];
  for (const it of parsed.items) {
    const c = bySlug.get(it.slug);
    if (!c) continue;

    const relevance: NewsRelevance = it.relevance ?? c.relevance;
    const transmission =
      relevance === "indirect" ? it.transmission?.trim() || undefined : undefined;
    // Match QA Gate 15 invariant: indirect items must ALWAYS carry non-empty transmission.
    if (relevance === "indirect" && !transmission) continue;

    const assetScope: NewsAssetScope = it.assetScope ?? c.assetScope;
    const affectedAssets =
      it.affectedAssets && it.affectedAssets.length > 0
        ? it.affectedAssets.slice(0, 4)
        : normalizeFallbackAssets(c.matchedAssets);

    const item: NewsItem = {
      slug: c.slug,
      category: c.category,
      sourceUrl: c.sourceUrl,
      endDate: c.endDate,
      leadOption: c.leadOption,
      leadProb: c.leadProb,
      move24h: c.move24h,
      volume24hr: c.volume24hr ?? 0,
      liquidity: c.liquidity ?? 0,
      title: it.title,
      story: it.story,
      significance: it.significance,
      confidence: it.confidence,
      primaryPlatform: c.primaryPlatform,
      hasDossier: c.hasDossier,
      relevance,
      assetScope,
      quotes: c.quotes,
      crossPlatformSpreadPt: c.crossPlatformSpreadPt,
    };
    if (affectedAssets) item.affectedAssets = affectedAssets;
    if (transmission) item.transmission = transmission;
    if (it.tradingTakeaway) item.tradingTakeaway = it.tradingTakeaway;

    items.push(item);
  }

  if (items.length < MIN_ITEMS) {
    throw new Error(
      `news briefing: only ${items.length}/${parsed.items.length} assembled items satisfy v2 invariants (min ${MIN_ITEMS})`
    );
  }

  // Truthfully derive `platforms` ONLY from platforms actually present in final item quotes.
  const citedPlatforms = new Set<PredictionPlatform>();
  for (const item of items) {
    for (const q of item.quotes ?? []) {
      citedPlatforms.add(q.platform);
    }
  }
  const platforms = PLATFORM_ORDER.filter((p) => citedPlatforms.has(p));

  const briefing: NewsBriefing = {
    date: input.date,
    items,
    modelId: input.modelId,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    costUsd: input.costUsd,
    schemaVersion: 2,
    platforms,
  };
  if (parsed.marketDeskLead) {
    briefing.marketDeskLead = parsed.marketDeskLead;
  }
  return briefing;
}

/**
 * 生成当日新闻版（v2 多平台美股 & 加密快报）。
 * 内部拉取 Polymarket + Kalshi + Manifold 候选池并做单次 LLM 调用；
 * 候选池为空或有效条目 < MIN_ITEMS 时抛错，调用方按 best-effort 降级。
 */
export async function generateNewsBriefing(issue: DailyIssue): Promise<NewsBriefing> {
  const { candidates, activePlatforms } = await fetchMultiPlatformFinancePool(issue.markets);
  if (candidates.length === 0) {
    throw new Error("news briefing: multi-platform finance candidate pool is empty");
  }

  const model = analysisModelId();
  const prompt = buildNewsPromptV2(issue, candidates, activePlatforms);
  const res = await withLlmRetry("newsBriefing", () =>
    client().chat.completions.create({
      model,
      messages: [
        {
          role: "system",
          content:
            "你是《Prediction Daily》美股与加密资产（US Equities & Crypto）多平台预测市场交易快报主编。" +
            "你基于 Polymarket、Kalshi（CFTC 合规美元盘口）与 Manifold（MANA 模拟盘）的真实候选数据，为投资和交易者精选每日 1-5 条高信号快报。" +
            "铁律：①只使用给定候选 slug 与真实数字，绝不编造数据外的催化事件或行情；②严格区分 direct（直接资产/宏观定价）与 indirect（外生催化，必写清晰 transmission 传导路径）；" +
            "③引用 Manifold 必须诚实注明为模拟盘参考，不与真金白银美元混淆；④标题必含具体数字/概率，绝不超过 5 条，全部用简体中文输出严格 JSON。",
        },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.35,
      max_tokens: 4500,
      // Thinking shares max_tokens with content; keep disabled so JSON never truncates.
      ...thinkingParam(model, false),
    })
  );

  const usage: Usage = {
    promptTokens: res.usage?.prompt_tokens ?? 0,
    completionTokens: res.usage?.completion_tokens ?? 0,
  };

  const raw = (res.choices[0]?.message?.content ?? "").trim();
  if (!raw) throw new Error("LLM returned empty news briefing JSON");

  return assembleNewsBriefingV2({
    date: issue.date,
    raw,
    candidates,
    modelId: model,
    costUsd: estimateCost(usage),
  });
}
