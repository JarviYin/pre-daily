import type { DailyIssue, DailyMarket, SeoTopic } from "./types";

// ─────────────────────────────────────────────────────────────
// Isolated Local QA Fixtures (multi-day longitudinal dataset)
//
// SECURITY & HONESTY GUARD:
// `isIsolatedLocalPreview()` can ONLY return true when:
//   1. `process.env.NODE_ENV !== "production"`
//   2. `process.env.PREDAILY_LOCAL_PREVIEW === "1"`
//   3. `!process.env.DATABASE_URL` (explicitly isolated from production DB)
// Every string clearly marks itself as local preview sample data.
// ─────────────────────────────────────────────────────────────

export function isIsolatedLocalPreview(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.PREDAILY_LOCAL_PREVIEW === "1" &&
    !process.env.DATABASE_URL
  );
}

function buildMarketsForDay(dayIdx: 0 | 1 | 2): DailyMarket[] {
  // 3 sequential days (2026-11-01, 11-02, 11-03) so sparklines, dossiers, and
  // recap scorecards render full multi-day trajectories in isolated local QA.
  const fedProbs = [0.54, 0.58, 0.66];
  const fedDeltas = [0.03, 0.04, 0.08];
  const aiProbs = [0.41, 0.46, 0.52];
  const aiDeltas = [0.02, 0.05, 0.06];
  const btcProbs = [0.38, 0.35, 0.33];
  const btcDeltas = [-0.02, -0.03, -0.02];
  const geoProbs = [0.29, 0.34, 0.31];
  const geoDeltas = [0.04, 0.05, -0.03];
  const ipoProbs = [0.48, 0.49, 0.55];
  const ipoDeltas = [0.01, 0.01, 0.06];
  const polProbs = [0.61, 0.62, 0.60];
  const polDeltas = [0.01, 0.01, -0.02];

  return [
    {
      rank: 1,
      marketId: "pv-fed-dec",
      slug: "fed-decision-in-december-preview",
      sourceUrl: "https://polymarket.com/event/fed-decision-in-december",
      title: "Will the Fed decrease interest rates by 25 bps in December?",
      category: "macro",
      volume: 18_400_000 + dayIdx * 1_200_000,
      volume24hr: 2_100_000 + dayIdx * 450_000,
      volume1wk: 9_800_000,
      liquidity: 5_600_000,
      endDate: "2026-12-18T19:00:00.000Z",
      leadingChange: fedDeltas[dayIdx],
      move24h: fedDeltas[dayIdx],
      headlineOption: "25 bps decrease",
      surge: 2.3,
      isNew: false,
      role: "hero",
      heatScore: 2.15,
      badges: ["异动", "放量"],
      outcomes: [
        {
          option: "25 bps decrease",
          probability: fedProbs[dayIdx],
          change: fedDeltas[dayIdx],
          change7d: 0.12,
          spread: 0.008,
        },
        {
          option: "No change",
          probability: Number((0.94 - fedProbs[dayIdx]).toFixed(2)),
          change: -fedDeltas[dayIdx],
        },
        { option: "50+ bps decrease", probability: 0.06, change: 0 },
      ],
      analysis: {
        zhTitle: "【示例】美联储 12 月议息会议是否降息 25bp？",
        insight: `示例数据：降息25bp概率升至 ${(fedProbs[dayIdx] * 100).toFixed(0)}%，放量 2.3x 属高确信重定价，与 Kalshi 盘口方向一致。`,
        signal: "按兵不动份额向降息25bp转移，短端利率下行预期升温。",
        trade: "盘口价差仅 0.8pt、流动性充沛，观察后续就业与通胀数据催化。",
        risk: "本地隔离预览虚构样本，仅供 UI 验收，非真实行情。",
        kalshiRef: {
          eventTicker: "KXFEDDEC",
          marketTicker: "KXFEDDEC-26DEC-C25",
          title: "Fed decreases rate by 25bps in December",
          optionLabel: "25 bps decrease",
          probability: Number((fedProbs[dayIdx] - 0.03).toFixed(2)),
          spreadPt: 3.0,
          url: "https://kalshi.com/markets/kxfeddec",
        },
      },
    },
    {
      rank: 2,
      marketId: "pv-ai-leader",
      slug: "best-ai-model-end-of-2026-preview",
      sourceUrl: "https://polymarket.com/event/which-company-has-best-ai-model-end-of-2026",
      title: "Which company will have the best AI model at the end of 2026?",
      category: "ai",
      volume: 8_200_000 + dayIdx * 500_000,
      volume24hr: 950_000 + dayIdx * 180_000,
      volume1wk: 3_600_000,
      liquidity: 1_850_000,
      endDate: "2026-12-31T23:59:00.000Z",
      leadingChange: aiDeltas[dayIdx],
      move24h: aiDeltas[dayIdx],
      headlineOption: "Google",
      surge: 2.1,
      isNew: false,
      role: "heat",
      heatScore: 1.78,
      badges: ["异动", "放量", "临近揭晓"],
      outcomes: [
        { option: "Google", probability: aiProbs[dayIdx], change: aiDeltas[dayIdx], change7d: 0.11, spread: 0.012 },
        { option: "OpenAI", probability: Number((0.82 - aiProbs[dayIdx]).toFixed(2)), change: -aiDeltas[dayIdx] },
        { option: "Anthropic", probability: 0.18, change: 0 },
      ],
      analysis: {
        zhTitle: "【示例】2026 年底哪家公司拥有最强 AI 模型？",
        insight: `示例数据：Google 领先概率升至 ${(aiProbs[dayIdx] * 100).toFixed(0)}%，年末榜单结算临近带动资金持续流入。`,
        signal: "份额主要自第二名迁移，头部模型评测竞争白热化。",
        trade: "临近结算窗口，需留意评测基准规则与突发模型发布。",
        risk: "本地隔离预览虚构样本，非真实预测。",
      },
    },
    {
      rank: 3,
      marketId: "pv-ai-ipo",
      slug: "openai-ipo-by-2027-preview",
      sourceUrl: "https://polymarket.com/event/openai-ipo-by",
      title: "Will OpenAI file for an IPO before Q3 2027?",
      category: "ai",
      volume: 4_100_000,
      volume24hr: 620_000,
      volume1wk: 2_100_000,
      liquidity: 920_000,
      endDate: "2027-07-01T00:00:00.000Z",
      leadingChange: ipoDeltas[dayIdx],
      move24h: ipoDeltas[dayIdx],
      headlineOption: "Yes",
      surge: 2.0,
      isNew: true,
      role: "heat",
      heatScore: 1.54,
      badges: ["异动", "新晋"],
      outcomes: [
        { option: "Yes", probability: ipoProbs[dayIdx], change: ipoDeltas[dayIdx], change7d: 0.07, spread: 0.015 },
        { option: "No", probability: Number((1 - ipoProbs[dayIdx]).toFixed(2)), change: -ipoDeltas[dayIdx] },
      ],
      analysis: {
        zhTitle: "【示例】OpenAI 是否会在 2027 年 Q3 前递交 IPO 申请？",
        insight: `示例数据：是选项升至 ${(ipoProbs[dayIdx] * 100).toFixed(0)}%，新晋合约吸引科技股权关注资金。`,
        signal: "反映一级市场大型 AI 独角兽资本化预期升温。",
        trade: "远期市场存在向 50% 压缩倾向，宜跟踪架构重组公告。",
        risk: "本地隔离预览虚构样本。",
      },
    },
    {
      rank: 4,
      marketId: "pv-geo-talks",
      slug: "ceasefire-agreement-q1-preview",
      sourceUrl: "https://polymarket.com/event/ceasefire-agreement",
      title: "Will a formal ceasefire agreement be signed in Q1 2027?",
      category: "geopolitics",
      volume: 6_700_000,
      volume24hr: 540_000,
      volume1wk: 3_100_000,
      liquidity: 1_250_000,
      endDate: "2027-03-31T23:59:00.000Z",
      leadingChange: geoDeltas[dayIdx],
      move24h: geoDeltas[dayIdx],
      headlineOption: "Yes",
      surge: 1.3,
      isNew: false,
      role: "heat",
      heatScore: 1.22,
      badges: [],
      outcomes: [
        { option: "No", probability: Number((1 - geoProbs[dayIdx]).toFixed(2)), change: -geoDeltas[dayIdx] },
        { option: "Yes", probability: geoProbs[dayIdx], change: geoDeltas[dayIdx] },
      ],
      analysis: {
        zhTitle: "【示例】2027 年一季度内是否会签署正式停火协议？",
        insight: `示例数据：否选项占 ${((1 - geoProbs[dayIdx]) * 100).toFixed(0)}%，谈判预期在 ${Math.round(geoProbs[dayIdx] * 100)}% 附近拉锯。`,
        signal: "地缘风险溢价尚未完全消退，对能源与避险资产偏中性支撑。",
        trade: "量能温和，缺乏明确催化前以区间震荡对待。",
        risk: "本地隔离预览虚构样本。",
      },
    },
    {
      rank: 5,
      marketId: "pv-btc-reserve",
      slug: "strategic-crypto-reserve-bill-preview",
      sourceUrl: "https://polymarket.com/event/strategic-crypto-reserve",
      title: "Will the stablecoin regulatory framework pass Senate this session?",
      category: "crypto",
      volume: 9_400_000,
      volume24hr: 480_000,
      volume1wk: 2_900_000,
      liquidity: 2_300_000,
      endDate: "2027-01-20T00:00:00.000Z",
      leadingChange: -btcDeltas[dayIdx],
      move24h: btcDeltas[dayIdx],
      headlineOption: "Yes",
      surge: 1.2,
      isNew: false,
      role: "anchor",
      heatScore: 0.95,
      badges: ["持续高热"],
      outcomes: [
        { option: "No", probability: Number((1 - btcProbs[dayIdx]).toFixed(2)), change: -btcDeltas[dayIdx] },
        { option: "Yes", probability: btcProbs[dayIdx], change: btcDeltas[dayIdx], spread: 0.01 },
      ],
      analysis: {
        zhTitle: "【示例】稳定币监管框架法案能否在本届参议院会期内通过？",
        insight: `示例数据：通过概率回落至 ${(btcProbs[dayIdx] * 100).toFixed(0)}%，立法日程拥挤压制短期乐观情绪。`,
        signal: "短期合规催化推迟预期上升，加密板块情绪回归基本面。",
        trade: "高流动性常青盘口，关注委员会排期节点。",
        risk: "本地隔离预览虚构样本。",
        kalshiRef: {
          eventTicker: "KXSTABLEBILL",
          marketTicker: "KXSTABLEBILL-27JAN",
          title: "Stablecoin framework bill passes Senate",
          optionLabel: "Yes",
          probability: Number((btcProbs[dayIdx] + 0.04).toFixed(2)),
          spreadPt: -4.0,
          url: "https://kalshi.com/markets/kxstablebill",
        },
      },
    },
    {
      rank: 6,
      marketId: "pv-pol-budget",
      slug: "us-budget-continuing-resolution-preview",
      sourceUrl: "https://polymarket.com/event/us-budget-resolution",
      title: "Will Congress pass the full-year appropriations package before deadline?",
      category: "politics",
      volume: 5_300_000,
      volume24hr: 390_000,
      volume1wk: 2_400_000,
      liquidity: 1_400_000,
      endDate: "2026-12-22T05:00:00.000Z",
      leadingChange: polDeltas[dayIdx],
      move24h: polDeltas[dayIdx],
      headlineOption: "Yes",
      surge: 1.1,
      isNew: false,
      role: "anchor",
      heatScore: 0.88,
      badges: ["持续高热"],
      outcomes: [
        { option: "Yes", probability: polProbs[dayIdx], change: polDeltas[dayIdx] },
        { option: "No", probability: Number((1 - polProbs[dayIdx]).toFixed(2)), change: -polDeltas[dayIdx] },
      ],
      analysis: {
        zhTitle: "【示例】国会能否在截止日前通过拨款法案？",
        insight: `示例数据：通过概率维持在 ${(polProbs[dayIdx] * 100).toFixed(0)}%，市场倾向压线达成临时协议。`,
        signal: "停摆尾部风险受控，对美债短端扰动有限。",
        trade: "截止日前两周往往波动放大，当前位置中性。",
        risk: "本地隔离预览虚构样本。",
      },
    },
  ];
}

export const PREVIEW_ISSUES: DailyIssue[] = [
  {
    date: "2026-11-01",
    generatedAt: "2026-11-01T00:02:00.000Z",
    summary: "【本地预览示例】利率宽松预期初现端倪，12月降息25bp概率站上54%，AI年末评测盘同步升温。",
    briefing: {
      moneyFlow: "示例：宏观与 AI 板块承接主要增量资金。",
      assetLink: "示例：短端收益率预期回落利好成长科技。",
    },
    macro: null,
    narrative: {
      thesis: "【示例】12月降息押注越过半数关口，宽松预期重新主导宏观盘口",
      pillars: [
        {
          claim: "利率盘口率先放量突破 50% 分水岭",
          evidence: "12月降息25bp升至 54%（+3.0pt），流动性达 $5.6M。",
          soWhat: "宏观基准利率预期开始向宽松倾斜。",
        },
        {
          claim: "AI 年末模型评测竞争吸引增量筹码",
          evidence: "Google 年末最强模型概率升至 41%（+2.0pt）。",
          soWhat: "关注年末大模型发布窗口。",
        },
      ],
      counterView: "若就业与通胀数据超预期反弹，按兵不动定价可能迅速反扑。",
      watch: "观察次日降息盘口能否守住 55% 上方。",
    },
    recap: null,
    news: null,
    modelId: "local-preview-fixture",
    summaryModelId: "local-preview-fixture",
    costUsd: 0,
    markets: buildMarketsForDay(0),
  },
  {
    date: "2026-11-02",
    generatedAt: "2026-11-02T00:02:00.000Z",
    summary: "【本地预览示例】降息预期进一步巩固至58%，停火谈判预期小幅回暖但分歧犹存。",
    briefing: {
      moneyFlow: "示例：降息盘连续两日放量上行，加密立法盘小幅降温。",
      assetLink: "示例：美元与短端利率承压预期增强。",
    },
    macro: null,
    narrative: {
      thesis: "【示例】降息与AI双主线延续顺势上行，立法类盘口边际降温",
      pillars: [
        {
          claim: "12月降息概率续升至 58%",
          evidence: "单日再涨 +4.0pt，24h 成交突破 $2.5M。",
          soWhat: "宽松共识继续强化。",
        },
        {
          claim: "稳定币立法概率微降至 35%",
          evidence: "会期窗口收窄令买盘趋于谨慎（-3.0pt）。",
          soWhat: "政策催化预期后移。",
        },
      ],
      counterView: "若停火谈判取得实质突破，避险资产逻辑将面临重估。",
      watch: "跟踪停火协议盘口能否站稳 35% 及降息盘口向 65% 推进力度。",
    },
    recap: {
      prevDate: "2026-11-01",
      verdict: "hit",
      summary: "12月降息押注延续升温的判断今日兑现（54% → 58%）",
      detail: "降息25bp合约单日续涨 +4.0pt，AI模型榜同步走高至 46%。",
    },
    news: null,
    modelId: "local-preview-fixture",
    summaryModelId: "local-preview-fixture",
    costUsd: 0,
    markets: buildMarketsForDay(1),
  },
  {
    date: "2026-11-03",
    generatedAt: "2026-11-03T00:02:00.000Z",
    summary: "【本地预览示例】全部市场、赔率与解读均为本地隔离预览虚构样本：12月降息概率跃升至66%，AI赛道双星共振。",
    briefing: {
      moneyFlow: "示例数据：宏观利率与 AI 独角兽赛道出现放量 >2x 的高确信重定价，政治预算盘维持温和对峙。",
      assetLink: "示例数据：若降息概率稳居 65% 上方，短端美债与科技成长估值具备顺风支撑；若核心通胀超预期则失效。",
    },
    macro: {
      chips: [
        { label: "美债10Y", value: "4.28%", delta: "-6bp", tone: "down" },
        { label: "2s10s", value: "+18bp", tone: "flat" },
        { label: "联储目标", value: "4.25–4.50%" },
        { label: "BTC", value: "$94,200", delta: "+2.4%", tone: "up" },
        { label: "VIX", value: "15.8", delta: "-4.1%", tone: "up" },
      ],
      calendar: [
        {
          date: "2026-11-05T21:30:00+08:00",
          label: "【示例】美国非农新增就业",
          impact: "high",
          forecast: "145K",
          previous: "160K",
          source: "forexfactory",
        },
        {
          date: "2026-12-18",
          label: "【示例】FOMC议息会议",
          impact: "high",
          source: "fed",
        },
      ],
      view: "示例数据：预测市场对 12 月降息 25bp 给出 66% 定价，与美债收益率回落及 Kalshi 63% 盘口形成跨市场印证。",
      divergence: "示例数据：稳定币法案在 Kalshi 定价 37%，略高于 Polymarket 的 33%，显示美国本土合规资金对参议院排期略偏乐观。",
      watch: "示例数据：若本周就业数据显著强于预期，12 月降息赔率或回撤测试 55% 支撑。",
      crossVenue: [
        {
          polySlug: "fed-decision-in-december-preview",
          polyTitle: "Will the Fed decrease interest rates by 25 bps in December?",
          polyOption: "25 bps decrease",
          polyProb: 0.66,
          kalshiTicker: "KXFEDDEC-26DEC-C25",
          kalshiTitle: "Fed decreases rate by 25bps in December",
          kalshiProb: 0.63,
          kalshiUrl: "https://kalshi.com/markets/kxfeddec",
          spreadPt: 3.0,
        },
        {
          polySlug: "strategic-crypto-reserve-bill-preview",
          polyTitle: "Will the stablecoin regulatory framework pass Senate this session?",
          polyOption: "Yes",
          polyProb: 0.33,
          kalshiTicker: "KXSTABLEBILL-27JAN",
          kalshiTitle: "Stablecoin framework bill passes Senate",
          kalshiProb: 0.37,
          kalshiUrl: "https://kalshi.com/markets/kxstablebill",
          spreadPt: -4.0,
        },
      ],
    },
    narrative: {
      thesis: "【本地示例】美联储12月降息概率跃升至66%，宏观宽松与AI资本化预期共振",
      pillars: [
        {
          claim: "利率宽松押注连续三日加速放量",
          evidence: "12月降息25bp从 54% 升至 66%（24h +8.0pt，放量 2.3x），Kalshi 同步报 63%。",
          soWhat: "全球链上资金与美国合规盘口在宽松方向达成高确信共识。",
        },
        {
          claim: "AI 模型竞赛与 IPO 预期同步走强",
          evidence: "年末最强AI模型 Google 升至 52%（+6.0pt），OpenAI IPO 预期升至 55%（+6.0pt）。",
          soWhat: "科技焦点从单纯算力转向模型落地与头部公司资本化进程。",
        },
      ],
      counterView: "停火协议概率回落至 31%（-3.0pt），地缘不确定性与潜在通胀黏性仍是宽松叙事的主要反方风险。",
      watch: "紧盯就业数据公布前后 12 月降息盘口与 2Y 美债利差的联动反应。",
    },
    recap: {
      prevDate: "2026-11-02",
      verdict: "hit",
      summary: "降息与AI双主线延续强势，停火谈判盘回落验证分歧提示",
      detail: "12月降息再涨 +8.0pt 至 66%，停火协议回落 -3.0pt 至 31%。",
    },
    news: {
      date: "2026-11-03",
      modelId: "local-preview-fixture",
      generatedAt: "2026-11-03T00:03:00.000Z",
      costUsd: 0,
      items: [
        {
          slug: "fed-decision-in-december-preview",
          category: "macro",
          sourceUrl: "https://polymarket.com/event/fed-decision-in-december",
          endDate: "2026-12-18T19:00:00.000Z",
          leadOption: "25 bps decrease",
          leadProb: 0.66,
          move24h: 0.08,
          volume24hr: 3_000_000,
          liquidity: 5_600_000,
          title: "【示例】市场押注美联储12月降息25bp概率升至66%",
          story: "本地隔离预览示例：过去24小时降息25bp选项上涨8个百分点至66%，成交量较近7日均值放大2.3倍。",
          significance: "反映市场对年末货币政策宽松的定价显著升温。",
          confidence: "示例高流动性盘口（$5.6M），仅作本地界面预览。",
        },
        {
          slug: "best-ai-model-end-of-2026-preview",
          category: "ai",
          sourceUrl: "https://polymarket.com/event/which-company-has-best-ai-model-end-of-2026",
          endDate: "2026-12-31T23:59:00.000Z",
          leadOption: "Google",
          leadProb: 0.52,
          move24h: 0.06,
          volume24hr: 1_310_000,
          liquidity: 1_850_000,
          title: "【示例】2026年末最强AI模型押注Google反超至52%",
          story: "本地隔离预览示例：Google选项单日上升6个百分点突破半数关口。",
          significance: "年末前沿模型评测格局进入冲刺阶段。",
          confidence: "示例盘口流动性 $1.85M，仅作本地界面预览。",
        },
        {
          slug: "openai-ipo-by-2027-preview",
          category: "ai",
          sourceUrl: "https://polymarket.com/event/openai-ipo-by",
          endDate: "2027-07-01T00:00:00.000Z",
          leadOption: "Yes",
          leadProb: 0.55,
          move24h: 0.06,
          volume24hr: 620_000,
          liquidity: 920_000,
          title: "【示例】OpenAI在2027年Q3前递交IPO概率升至55%",
          story: "本地隔离预览示例：新晋上市时间线合约单日上行6个百分点。",
          significance: "头部生成式AI企业公开市场融资预期增强。",
          confidence: "示例新晋市场，仅作本地界面预览。",
        },
      ],
    },
    modelId: "local-preview-fixture",
    summaryModelId: "local-preview-fixture",
    costUsd: 0,
    markets: buildMarketsForDay(2),
  },
];

export const PREVIEW_TOPICS: SeoTopic[] = [
  {
    slug: "federal-reserve",
    zhTitle: "美联储利率路径预测",
    metaTitle: "【示例】美联储利率路径预测 - Prediction Daily",
    metaDescription: "本地隔离预览示例主题页。",
    h1: "【示例】美联储利率路径预测（概率跟踪）",
    intro: "本地隔离预览示例：汇总示例刊期中的利率决策市场轨迹。",
    keywords: ["fed", "fomc", "rate"],
    marketSlugs: ["fed-decision-in-december-preview"],
    firstSeen: "2026-11-01",
    lastUpdated: "2026-11-03",
    generatedAt: "2026-11-03T00:30:00.000Z",
  },
  {
    slug: "ai-timeline",
    zhTitle: "AI大事预测时间线",
    metaTitle: "【示例】AI大事预测时间线 - Prediction Daily",
    metaDescription: "本地隔离预览示例主题页。",
    h1: "【示例】AI大事预测时间线（概率跟踪）",
    intro: "本地隔离预览示例：汇总示例刊期中的大模型与 AI 资本化市场。",
    keywords: ["ai", "openai", "google"],
    marketSlugs: ["best-ai-model-end-of-2026-preview", "openai-ipo-by-2027-preview"],
    firstSeen: "2026-11-01",
    lastUpdated: "2026-11-03",
    generatedAt: "2026-11-03T00:30:00.000Z",
  },
];
