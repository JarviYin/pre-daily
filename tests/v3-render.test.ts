import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "@/app/page";
import MarketsPage from "@/app/markets/page";
import MarketDossierPage from "@/app/market/[slug]/page";
import ScorecardPage from "@/app/scorecard/page";
import NewsIndexPage from "@/app/news/page";
import TopicIndexPage from "@/app/topic/page";
import TopicPage from "@/app/topic/[slug]/page";
import ArchivePage from "@/app/archive/page";
import AboutPage from "@/app/about/page";
import sitemap from "@/app/sitemap";
import manifest from "@/app/manifest";
import { GET as getRssFeed } from "@/app/feed.xml/route";

const savedEnv = {
  nodeEnv: process.env.NODE_ENV,
  preview: process.env.PREDAILY_LOCAL_PREVIEW,
  dbUrl: process.env.DATABASE_URL,
  jev: process.env.JEV_ENABLED,
};

before(() => {
  Object.defineProperty(process.env, "NODE_ENV", {
    configurable: true,
    enumerable: true,
    value: "test",
    writable: true,
  });
  process.env.PREDAILY_LOCAL_PREVIEW = "1";
  delete process.env.DATABASE_URL;
  process.env.JEV_ENABLED = "0";
});

after(() => {
  Object.defineProperty(process.env, "NODE_ENV", {
    configurable: true,
    enumerable: true,
    value: savedEnv.nodeEnv,
    writable: true,
  });
  if (savedEnv.preview === undefined) delete process.env.PREDAILY_LOCAL_PREVIEW;
  else process.env.PREDAILY_LOCAL_PREVIEW = savedEnv.preview;
  if (savedEnv.dbUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = savedEnv.dbUrl;
  if (savedEnv.jev === undefined) delete process.env.JEV_ENABLED;
  else process.env.JEV_ENABLED = savedEnv.jev;
});

test("Home page renders v3 unified nav, recap, narrative, bilingual hero, Kalshi ref, and sparklines", async () => {
  const el = await Home();
  const html = renderToStaticMarkup(el);

  assert.match(html, /市场雷达/);
  assert.match(html, /复盘账本/);
  assert.match(html, /昨日判断复盘/);
  assert.match(html, /历期复盘账本/);
  assert.match(html, /美联储12月降息概率跃升至66%/);
  assert.match(html, /美联储 12 月议息会议是否降息 25bp/);
  assert.match(html, /Kalshi/);
  assert.match(html, /追踪 3 期/);
  assert.match(html, /复制早报速览/);
  assert.match(html, /30秒速览模式/);
  assert.match(html, /跨平台赔率对照/);
});

test("Markets explorer & single-market dossier render multi-day trajectory SVG and analyst timeline", async () => {
  const marketsEl = await MarketsPage();
  const marketsHtml = renderToStaticMarkup(marketsEl);
  assert.match(marketsHtml, /市场雷达 · 全周期信号检索库/);
  assert.match(marketsHtml, /共匹配 6 个已追踪世界事件市场/);
  assert.match(marketsHtml, /\/market\/fed-decision-in-december-preview/);

  const dossierEl = await MarketDossierPage({
    params: Promise.resolve({ slug: "fed-decision-in-december-preview" }),
  });
  const dossierHtml = renderToStaticMarkup(dossierEl);
  assert.match(dossierHtml, /单市场全周期追踪档案/);
  assert.match(dossierHtml, /累计入刊 3 期/);
  assert.match(dossierHtml, /跨期概率轨迹/);
  assert.match(dossierHtml, /<svg/);
  assert.match(dossierHtml, /历期入刊信号与 AI 解读时间轴/);
  assert.match(dossierHtml, /\/topic\/federal-reserve/);
});

test("Scorecard, News, Topics, Archive, About, RSS, and Sitemap all render valid v3 structures", async () => {
  const scorecardHtml = renderToStaticMarkup(await ScorecardPage());
  assert.match(scorecardHtml, /复盘账本 · 历期主编判断公开核验/);
  assert.match(scorecardHtml, /100%/);
  assert.match(scorecardHtml, /公开复盘纪律/);

  const newsHtml = renderToStaticMarkup(await NewsIndexPage());
  assert.match(newsHtml, /市场押注美联储12月降息25bp概率升至66%/);
  assert.match(newsHtml, /追踪 3 期/);

  const topicIdxHtml = renderToStaticMarkup(await TopicIndexPage());
  assert.match(topicIdxHtml, /美联储利率路径预测/);
  assert.match(topicIdxHtml, /AI大事预测时间线/);

  const topicDetailHtml = renderToStaticMarkup(
    await TopicPage({ params: Promise.resolve({ slug: "federal-reserve" }) })
  );
  assert.match(topicDetailHtml, /\/market\/fed-decision-in-december-preview/);

  const archiveHtml = renderToStaticMarkup(await ArchivePage());
  assert.match(archiveHtml, /2026 年 11 月/);
  assert.match(archiveHtml, /美联储12月降息概率跃升至66%/);

  const aboutHtml = renderToStaticMarkup(AboutPage());
  assert.match(aboutHtml, /多维产品矩阵（v3\.0）/);
  assert.match(aboutHtml, /Kalshi/);

  const rssRes = await getRssFeed();
  assert.equal(rssRes.status, 200);
  const rssXml = await rssRes.text();
  assert.match(rssXml, /<rss version="2\.0"/);
  assert.match(rssXml, /美联储12月降息概率跃升至66%/);

  const sm = await sitemap();
  const urls = sm.map((entry) => entry.url);
  assert.ok(urls.some((u) => u.endsWith("/markets")));
  assert.ok(urls.some((u) => u.endsWith("/scorecard")));
  assert.ok(urls.some((u) => u.includes("/market/fed-decision-in-december-preview")));

  const mf = manifest();
  assert.equal(mf.display, "standalone");
  assert.equal(mf.start_url, "/");
  assert.ok(mf.icons?.some((i) => i.sizes === "192x192" && i.type === "image/png"));
  assert.ok(mf.icons?.some((i) => i.sizes === "512x512" && i.type === "image/png"));
});
