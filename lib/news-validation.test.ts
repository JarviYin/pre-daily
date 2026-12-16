import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_ITEMS,
  MIN_ITEMS,
  parseNewsBriefingV2,
  parseNewsItems,
} from "./news-validation";

const slugs = new Set(["a", "b", "c", "d", "e", "f", "g"]);
const item = (slug: string, title = "真实市场新闻标题") => ({
  slug,
  title,
  story: "这是基于已知市场数据的新闻摘要。",
  significance: "这是相关市场的变化。",
  confidence: "流动性较低。",
});
const parse = (items: unknown[]) => parseNewsItems(JSON.stringify({ items }), slugs);

test("skips an overlong title (>80) without losing other ranked stories", () => {
  const boundary = "字".repeat(80);
  const valid = [item("a"), item("b", boundary), item("c"), item("e")];
  assert.deepEqual(
    parse([...valid.slice(0, 3), item("d", "字".repeat(81)), valid[3]]),
    valid,
  );
});

test("uses the next valid story as headline when the first item is invalid", () => {
  const valid = [item("b"), item("c"), item("d")];
  assert.deepEqual(parse([item("a", "过短"), ...valid]), valid);
});

test("filters malformed items, unknown slugs and duplicates before counting", () => {
  const valid = [item("a"), item("b"), item("c")];
  assert.deepEqual(
    parse([null, { slug: "e" }, item("bogus"), valid[0], item("a"), ...valid.slice(1)]),
    valid,
  );
  assert.throws(
    () => parse([item("bogus"), item("c", "字".repeat(81)), { slug: "a" }]),
    /only 0\/3 valid distinct items/,
  );
});

test("rejects malformed JSON and a missing or non-array items envelope", () => {
  for (const raw of ["{", "{}", '{"items":{}}', '{"items":[]}', "[]"]) {
    assert.throws(() => parseNewsItems(raw, slugs));
  }
});

test("accepts top-level JSON array and markdown-fenced JSON from OpenAI-compat providers", () => {
  const valid = [item("a"), item("b"), item("c")];
  assert.deepEqual(parseNewsItems(JSON.stringify(valid), slugs), valid);
  assert.deepEqual(
    parseNewsItems("```json\n" + JSON.stringify({ items: valid }) + "\n```", slugs),
    valid,
  );
  assert.deepEqual(
    parseNewsItems("```json\n" + JSON.stringify(valid) + "\n```", slugs),
    valid,
  );
});

test("hard-caps 7 valid items to MAX_ITEMS (5) in ranked order", () => {
  assert.equal(MAX_ITEMS, 5);
  const seven = ["a", "b", "c", "d", "e", "f", "g"].map((s) => item(s, `标题${s}概率升至65%`));
  const parsed = parse(seven);
  assert.equal(parsed.length, 5);
  assert.deepEqual(
    parsed.map((it) => it.slug),
    ["a", "b", "c", "d", "e"],
  );
  const v2 = parseNewsBriefingV2(JSON.stringify({ items: seven }), slugs);
  assert.equal(v2.items.length, 5);
});

test("MIN_ITEMS = 1 allows 1-2 high-signal items without failing", () => {
  assert.equal(MIN_ITEMS, 1);
  const one = [item("a", "美联储按兵不动概率升至76.5%")];
  assert.equal(parse(one).length, 1);
  const two = [item("a", "BTC 跌破 4 万美元概率 54.5%"), item("b", "标普500收于6850上方概率68.1%")];
  assert.equal(parse(two).length, 2);
});

test("indirect items require valid transmission (8-200 chars); valid ones pass", () => {
  const missingTx = {
    ...item("a", "霍尔木兹海峡风险升至32%"),
    relevance: "indirect",
    assetScope: "both",
  };
  const tooShortTx = {
    ...item("b", "关税升级概率升至45%"),
    relevance: "indirect",
    assetScope: "us_equities",
    transmission: "影响美股",
  };
  const tooLongTx = {
    ...item("c", "能源供应扰动概率41%"),
    relevance: "indirect",
    assetScope: "both",
    transmission: "传".repeat(201),
  };
  const validIndirect = {
    ...item("d", "关税升级概率升至48.0%"),
    relevance: "indirect",
    assetScope: "both",
    transmission: "关税抬升进口成本与再通胀预期，压制美股成长股估值并收紧加密流动性。",
    tradingTakeaway: "关注美债10Y收益率与纳指期指开盘定价，避免追高高β标的。",
  };

  const res = parseNewsBriefingV2(
    JSON.stringify({ items: [missingTx, tooShortTx, tooLongTx, validIndirect] }),
    slugs,
  );
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].slug, "d");
  assert.equal(res.items[0].relevance, "indirect");
  assert.equal(res.items[0].assetScope, "both");
  assert.equal(res.items[0].transmission, validIndirect.transmission);
  assert.equal(res.items[0].tradingTakeaway, validIndirect.tradingTakeaway);
});

test("sanitizes, uppercases, dedupes and caps affectedAssets at 4", () => {
  const raw = {
    items: [
      {
        ...item("a", "BTC 跌破 4 万概率升至 54.5%"),
        relevance: "direct",
        assetScope: "both",
        affectedAssets: [" btc ", "$eth", "#BTC", "  ", "nvda", "tsla", "aapl", "sol"],
      },
      {
        ...item("b", "美联储按兵不动概率 76.5%"),
        relevance: "direct",
        assetScope: "us_equities",
        affectedAssets: ["   ", ""],
      },
    ],
  };
  const res = parseNewsBriefingV2(JSON.stringify(raw), slugs);
  assert.deepEqual(res.items[0].affectedAssets, ["BTC", "ETH", "NVDA", "TSLA"]);
  assert.equal(res.items[1].affectedAssets, undefined);
});

test("parses marketDeskLead cleanly when provided and ignores invalid lead without failing", () => {
  const lead = "今日焦点集中在美联储利率预期重定价与比特币关键价位博弈，跨平台分歧扩大。";
  const res = parseNewsBriefingV2(
    JSON.stringify({
      marketDeskLead: `  ${lead}  `,
      items: [item("a")],
    }),
    slugs,
  );
  assert.equal(res.marketDeskLead, lead);
  assert.equal(res.items.length, 1);

  const badLeadRes = parseNewsBriefingV2(
    JSON.stringify({
      marketDeskLead: "太短",
      items: [item("a")],
    }),
    slugs,
  );
  assert.equal(badLeadRes.marketDeskLead, undefined);
  assert.equal(badLeadRes.items.length, 1);
});
