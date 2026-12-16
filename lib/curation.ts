// ─────────────────────────────────────────────────────────────
// Curation: keep WORLD-EVENT markets, drop MECHANICAL CHURN.
//
// Why this exists: ranking by volume (or even by raw 24h price move) is
// dominated by markets whose "movement" is the EVENT happening, not the
// WORLD changing its mind:
//  • sports / esports games — a match mechanically swings 50→85% as it is
//    played; that is a score, not news.
//  • recurring price ladders — "Bitcoin above X on June 2", "Crude hit Y by
//    EOD" auto-resolve daily; they churn volume without carrying a narrative.
//  • vanity-count markets — "Elon # tweets this week", "MrBeast video views".
//
// A daily SIGNAL digest wants markets where the implied probability of a real
// world question (politics, geopolitics, macro, crypto narratives, tech/AI,
// culture) shifted. So we exclude the churn by Gamma tags, with a light
// title-pattern backstop, and LOG every exclusion (auditable, never silent).
// ─────────────────────────────────────────────────────────────

// Tag tokens that mark a sports / esports market. Whole-token matched against
// tokenized tag slugs+labels, so "games" won't hit "video games" prose etc.
// Includes season-long futures (World Cup Winner, NBA Champion) — per product
// decision "world events only", those are out too.
const SPORTS_TAGS = new Set([
  "sports", "esports", "games", "game",
  "mlb", "nba", "nfl", "nhl", "ncaa", "wnba",
  "soccer", "football", "basketball", "baseball", "hockey",
  "tennis", "atp", "wta", "golf", "pga", "ufc", "mma", "boxing",
  "cricket", "rugby", "f1", "formula", "nascar", "motogp",
  "cup", "league", "champions", "playoffs", "champion", "finals",
  "premier", "laliga", "bundesliga", "serie", "epl",
  "garros", "wimbledon", "olympics", "olympic",
  // esports
  "lol", "dota", "valorant", "csgo", "cs2", "iem", "esl",
]);

// Multiword tags / phrases that reliably mark mechanical churn. Matched as
// case-insensitive substrings against the hyphen-normalized tag string.
// NOTE: "recurring" is intentionally NOT blanket-dropped — Polymarket tags
// flagship AI/equities/macro markets (best AI model, largest company, Fed
// meetings, GPU rental pricing) with "recurring". Intraday / price-ladder churn
// is blocked via specific churn tags and narrow title regexes below.
const CHURN_PHRASES = [
  "crypto prices",
  "hit price",
  "tweet markets",
  "counter strike",
  "league of legends",
  "multi strikes",
  "up or down",
  "5 min",
  "15 min",
  "hourly",
];

// Tags that are purely operational/decoration on Polymarket and carry no topic
// signal — ignored so they never accidentally classify a market.
const NOISE_TAGS = new Set([
  "hide from new", "earn 4%", "rewards", "main election", "macro election 2",
]);

// Tags that indicate non-investment entertainment / celebrity / gossip noise.
const NON_INVESTMENT_TAGS = new Set([
  "pop culture",
  "celebrities",
  "celebrity",
  "entertainment",
  "movies",
  "movie",
  "box office",
  "music",
  "grammys",
  "oscars",
  "reality tv",
  "gossip",
  "dating",
  "science",
  "math",
  "millennium prize",
  "weather",
  "climate",
]);

function tokenize(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

export type CurationVerdict = { keep: boolean; reason: string };

/**
 * Decide whether an event is a world-event market worth a daily slot.
 * `tags` are raw tag slugs/labels; `title` is the event title.
 */
export function curate(tags: string[], title: string): CurationVerdict {
  const tagStr = tags.join(" ").toLowerCase().replace(/[-_]+/g, " ");
  const tagTokens = new Set(tags.flatMap(tokenize));

  // 1) Sports / esports by whole-token tag match.
  for (const t of tagTokens) {
    if (SPORTS_TAGS.has(t)) return { keep: false, reason: `sports/esports tag:${t}` };
  }

  // 2) Mechanical price-ladder / intraday / vanity-count by phrase match.
  for (const p of CHURN_PHRASES) {
    if (tagStr.includes(p)) return { keep: false, reason: `mechanical tag:${p}` };
  }

  // 3) Title-pattern backstop for intraday / price ladders that slipped past tags.
  //    Kept DELIBERATELY NARROW so real world/corporate events (e.g. "Will Iran
  //    hit Israel by end of June?" or "Will Anthropic's valuation hit __ by
  //    December 31?") are never falsely dropped.
  const tt = title.toLowerCase();
  const isValuationMilestone = /\b(?:valuation|market cap|fdv)\b/.test(tt);
  const ladder =
    /\b(?:above|below)\s+_+/.test(tt) || // "above ___", "below ___"
    (!isValuationMilestone && /\bhit\s+_+/.test(tt)) || // "hit ___" (non-valuation)
    /\bwhat price will\b/.test(tt) ||
    /\bhit\s+\$?\d[\d.,]*\s*k?\b.*\bby\b/.test(tt) || // "hit $150k by …"
    /\bup or down\b/.test(tt) ||
    /\b(?:5|15)\s*(?:min|minute)s?\b/.test(tt) ||
    /\bprice range on\b/.test(tt) ||
    /\bat \d{1,2}(?::\d{2})?\s*(?:am|pm)\s*(?:est|edt|et|utc)\b/.test(tt);
  if (ladder) return { keep: false, reason: "title:price-ladder" };

  // Noise tags are simply ignored (not a reason to drop); kept for clarity.
  void NOISE_TAGS;

  return { keep: true, reason: "world-event" };
}

export type FinanceRelevanceResult = {
  relevance: "direct" | "indirect";
  assetScope: "us_equities" | "crypto" | "both";
  matchedAssets: string[];
};

type AssetRule = {
  asset: string;
  scope: "us_equities" | "crypto" | "both";
  pattern: RegExp;
};

const DIRECT_CRYPTO_RULES: AssetRule[] = [
  { asset: "BTC", scope: "crypto", pattern: /\b(?:bitcoin|btc|satoshi)\b/i },
  { asset: "ETH", scope: "crypto", pattern: /\b(?:ethereum|eth|ether)\b/i },
  { asset: "SOL", scope: "crypto", pattern: /\b(?:solana|sol)\b/i },
  { asset: "XRP", scope: "crypto", pattern: /\b(?:xrp|ripple)\b/i },
  { asset: "COIN", scope: "crypto", pattern: /\b(?:coinbase|binance|kraken|microstrategy|mstr)\b/i },
  {
    asset: "CRYPTO",
    scope: "crypto",
    pattern:
      /\b(?:crypto|cryptocurrency|stablecoin|usdc|usdt|tether|defi|clarity act|fit21|genius act|bitcoin etf|ethereum etf|crypto etf|spot etf|sec crypto|token launch|fdv)\b/i,
  },
];

const DIRECT_MACRO_RULES: AssetRule[] = [
  {
    asset: "US10Y",
    scope: "both",
    pattern:
      /\b(?:fed|federal reserve|fomc|powell|warsh|fed chair|interest rate|interest rates|rate cut|rate cuts|rate hike|fed funds|treasury|10-year|10y|yield|yields|bond market)\b/i,
  },
  {
    asset: "SPX",
    scope: "both",
    pattern:
      /\b(?:cpi|pce|inflation|nfp|nonfarm|payroll|payrolls|unemployment|jobs report|gdp|recession|nber|stagflation|soft landing)\b/i,
  },
  {
    asset: "DXY",
    scope: "both",
    pattern: /\b(?:ecb|boj|bank of japan|bank of england|central bank|dollar index|dxy|yen)\b/i,
  },
];

const DIRECT_EQUITIES_RULES: AssetRule[] = [
  {
    asset: "SPX",
    scope: "us_equities",
    pattern: /\b(?:s&p\s*500|s&p|spx|sp500|dow jones|russell 2000|vix|stock market|us equities|bear market|bull market)\b/i,
  },
  { asset: "NDX", scope: "us_equities", pattern: /\b(?:nasdaq|ndx|qqq|big tech|mag\s*7|magnificent 7)\b/i },
  { asset: "NVDA", scope: "us_equities", pattern: /\b(?:nvidia|nvda|jensen huang|b300|h200|h100|blackwell)\b/i },
  { asset: "TSLA", scope: "us_equities", pattern: /\b(?:tesla|tsla|robotaxi|cybercab)\b/i },
  { asset: "AAPL", scope: "us_equities", pattern: /\b(?:apple|aapl)\b/i },
  { asset: "MSFT", scope: "us_equities", pattern: /\b(?:microsoft|msft)\b/i },
  { asset: "GOOGL", scope: "us_equities", pattern: /\b(?:google|alphabet|googl|gemini)\b/i },
  { asset: "AMZN", scope: "us_equities", pattern: /\b(?:amazon|amzn|aws)\b/i },
  { asset: "META", scope: "us_equities", pattern: /\b(?:meta platforms|meta stock|\bmeta\b)\b/i },
  { asset: "AMD", scope: "us_equities", pattern: /\b(?:amd|intel|intc|broadcom|avgo|tsmc|tsm|asml)\b/i },
  {
    asset: "AI",
    scope: "us_equities",
    pattern:
      /\b(?:openai|anthropic|claude|deepseek|xai|grok|ai model|agi|ai bubble|ai companies|gpu rental|corporate default)\b/i,
  },
  {
    asset: "SPX",
    scope: "us_equities",
    pattern: /\b(?:ipo|earnings|largest company|market cap|antitrust|doj antitrust|ftc|bankruptcy|default before)\b/i,
  },
];

const INDIRECT_RULES: AssetRule[] = [
  {
    asset: "SPX",
    scope: "both",
    pattern: /\b(?:tariff|tariffs|trade war|export control|export controls|chip ban|sanctions|embargo)\b/i,
  },
  {
    asset: "OIL",
    scope: "both",
    pattern: /\b(?:oil|crude|wti|brent|opec|hormuz|strait of hormuz|energy shock|natural gas)\b/i,
  },
  {
    asset: "GOLD",
    scope: "both",
    pattern: /\b(?:gold price|spot gold|\bgold\b.*\b(?:above|below|record|ath|oz)\b|copper)\b/i,
  },
  {
    asset: "SPX",
    scope: "both",
    pattern:
      /\b(?:us-china|taiwan|iran|russia|ukraine|ceasefire|middle east|nato)\b.*\b(?:war|strike|strikes|invasion|blockade|ceasefire|peace|sanctions|nuclear|tariff|hormuz|military)\b|\b(?:war|strike|strikes|invasion|blockade|ceasefire|peace|sanctions|nuclear|hormuz)\b.*\b(?:china|taiwan|iran|russia|ukraine|israel|middle east)\b/i,
  },
  {
    asset: "US10Y",
    scope: "both",
    pattern:
      /\b(?:government shutdown|us shutdown|debt ceiling|tax cut|tax bill|corporate tax|budget deficit|fiscal deficit|reconciliation bill)\b/i,
  },
  {
    asset: "NVDA",
    scope: "us_equities",
    pattern: /\b(?:semiconductor|foundry|data center|ai compute|gpu supply|wafer|power grid)\b/i,
  },
];

const NON_INVESTMENT_TITLE_RE =
  /\b(?:affairs?|dating|married|marriage|divorce|pregnant|baby|box office|oscar|oscars|grammy|grammys|emmy|golden globe|rotten tomatoes|spotify|billboard|youtube views|mrbeast|tweets?|followers|gta\s*(?:vi|6)|movie|album|song|concert|tour|super bowl|world cup|nba|nfl|mlb|nhl|ufc|wimbledon|olympics|millennium prize|nobel peace|nobel prize in literature|will i\b|my blog)\b/i;

const LOCAL_POLITICS_RE =
  /\b(?:mayor|mayoral|governor|gubernatorial|city council|district attorney|borough|sheriff|school board)\b/i;

const NON_CORE_LOCAL_MACRO_RE =
  /\b(?:south africa|brazil|turkey|argentina|mexico|colombia|chile|peru|poland|hungary|czech|romania|nigeria|kenya|egypt|philippines|thailand|indonesia|malaysia|vietnam|pakistan|sri lanka|new zealand|norway|sweden|iceland)\b/i;

const CORE_GLOBAL_MARKET_HOOK_RE =
  /\b(?:us|u\.s\.|united states|fed|fomc|ecb|boj|bank of england|s&p|nasdaq|bitcoin|btc|ethereum|eth|crypto|oil|crude|opec|tariff|nvidia|tesla|apple|openai|anthropic)\b/i;

/**
 * Deterministic relevance classifier for US equities & crypto trading/investing.
 * Returns null for sports, pop culture, celebrity gossip, pure academic trivia,
 * personal-opinion questions, or local elections with no market link.
 */
export function classifyFinanceRelevance(input: {
  title: string;
  tags?: string[];
  category?: string;
}): FinanceRelevanceResult | null {
  const title = (input.title ?? "").trim();
  if (!title) return null;

  const tags = input.tags ?? [];
  const tagStr = tags.join(" ").toLowerCase().replace(/[-_]+/g, " ");
  const tagTokens = new Set(tags.flatMap(tokenize));

  // 1) Hard reject non-investment noise (sports, pop culture, celebrity gossip, math trivia).
  if (input.category === "sports") return null;
  for (const t of tagTokens) {
    if (SPORTS_TAGS.has(t)) return null;
  }
  for (const nt of NON_INVESTMENT_TAGS) {
    if (tagStr.includes(nt)) return null;
  }
  if (NON_INVESTMENT_TITLE_RE.test(title)) return null;

  // Local elections with no explicit financial/market hook are noise.
  if (
    LOCAL_POLITICS_RE.test(title) &&
    !/\b(?:tax|tariff|crypto|bitcoin|stock|market|budget|bond)\b/i.test(title)
  ) {
    return null;
  }

  // Non-core emerging/small-country local macro prints (e.g. "South Africa Annual Inflation")
  // with no US/G7/crypto/oil/tariff hook are off-focus for a US equities & crypto desk.
  if (NON_CORE_LOCAL_MACRO_RE.test(title) && !CORE_GLOBAL_MARKET_HOOK_RE.test(title)) {
    return null;
  }

  // Evaluate against the title (primary truth) so noisy platform tags (e.g. a
  // celebrity market tagged "finance") cannot smuggle non-finance questions in.
  const assets: string[] = [];
  let hasCrypto = false;
  let hasEquities = false;
  let hasBoth = false;
  let isDirect = false;

  const record = (rule: AssetRule, direct: boolean) => {
    if (direct) isDirect = true;
    if (rule.scope === "crypto") hasCrypto = true;
    else if (rule.scope === "us_equities") hasEquities = true;
    else hasBoth = true;
    if (!assets.includes(rule.asset)) assets.push(rule.asset);
  };

  for (const rule of DIRECT_CRYPTO_RULES) {
    if (rule.pattern.test(title)) record(rule, true);
  }
  for (const rule of DIRECT_MACRO_RULES) {
    if (rule.pattern.test(title)) record(rule, true);
  }
  for (const rule of DIRECT_EQUITIES_RULES) {
    if (rule.pattern.test(title)) record(rule, true);
  }

  // Also check indirect rules to enrich asset tags (e.g. "Oil" / "NVDA") or classify
  // indirect-only macro/geopolitical transmission stories.
  let hasIndirect = false;
  for (const rule of INDIRECT_RULES) {
    if (rule.pattern.test(title)) {
      hasIndirect = true;
      record(rule, false);
    }
  }

  if (!isDirect && !hasIndirect) return null;

  // Macro / rates / broad geopolitical shocks affect both US equities & crypto.
  const assetScope: "us_equities" | "crypto" | "both" =
    hasBoth || (hasCrypto && hasEquities)
      ? "both"
      : hasCrypto
        ? "crypto"
        : "us_equities";

  // Ensure BTC is included alongside SPX/US10Y on macro/both items only when
  // appropriate, and cap matchedAssets at 4 grounded symbols.
  if (assetScope === "both" && assets.includes("US10Y") && !assets.includes("SPX")) {
    assets.push("SPX");
  }
  if (assetScope === "both" && !hasCrypto && assets.length < 3) {
    assets.push("BTC");
  }

  return {
    relevance: isDirect ? "direct" : "indirect",
    assetScope,
    matchedAssets: assets.slice(0, 4),
  };
}
