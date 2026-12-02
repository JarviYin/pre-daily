import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { SiteNav } from "@/components/SiteNav";
import { graph, faqNode, breadcrumbNode, SITE } from "@/lib/seo";

export const metadata: Metadata = {
  title: "关于与方法论",
  description:
    "Prediction Daily 是什么、数据从哪来、今日异动与热度如何计算、跨平台赔率对照、复盘账本机制与免责声明。",
  alternates: { canonical: "/about" },
  openGraph: { title: "关于与方法论 · Prediction Daily", type: "article", url: "/about" },
};

const FAQ: { q: string; a: string }[] = [
  {
    q: "什么是预测市场？",
    a: "预测市场是参与者用真金白银对未来事件结果下注的市场。某个结果的交易价格直接反映市场对它发生概率的集体判断——例如某结果价格为 0.62 美元，约等于市场认为它有 62% 的概率发生。",
  },
  {
    q: "Prediction Daily 的数据来自哪里？",
    a: "核心市场概率、24 小时与 7 日变动、盘口价差、成交量与流动性均来自 Polymarket 公开 Gamma API（实时、无需鉴权）；宏观快照与日历取自美国财政部、纽约联储、CBOE、CoinGecko、ForexFactory 等公开源；部分同题合约附美国合规交易所 Kalshi 的公开免鉴权报价作跨市场印证。本站与 Polymarket、Kalshi 无隶属关系。",
  },
  {
    q: "“今日异动”和“热度”是怎么计算的？",
    a: "每个市场的复合热度分 = 24 小时概率变动幅度 + 资金放量倍数（24 小时成交量 ÷ 自身近 7 日日均）+ 新晋上线加成 + 临近揭晓且结果仍胶着的加成，并以流动性作为可信度门槛。头条为当日满足流动性与成交门槛的最大异动市场。",
  },
  {
    q: "什么是“复盘账本”（/scorecard）？",
    a: "每期早报发布次日，复盘程序自动对照昨日核心论点与今日同 slug 市场的真实走势：只有同市场仍在数据中且概率变动 ≥1.0 个百分点（或事件正式揭晓）时才判定为兑现（hit）或证伪（miss），否则如实记为未定（pending），所有历史记录在 /scorecard 公开可查。",
  },
  {
    q: "“信号早报”、“新闻版”和“我的三条”有什么区别？",
    a: "信号早报（/）面向关注宏观与交易信号的读者，包含论点线、异动榜、7日趋势、跨平台价差与宏观联动；新闻版（/news）将同一组真实概率改写为面向大众的世界要闻；我的三条（/for-you）支持按关注赛道快速筛出本期最相关的最多三条内容；此外还支持 3 分钟语音听读与 /markets 全周期市场检索。",
  },
  {
    q: "中文解读是人写的还是 AI 生成的？",
    a: "由大模型严格基于传入的真实公开市场与宏观数据生成，仅就量价结构与数据事实作推理，绝不编造数据外的外部事件或来源，不构成任何投资建议。",
  },
  {
    q: "多久更新一次？",
    a: "每天北京时间（UTC+8）08:00 自动发布一刊，可通过网站、RSS（/feed.xml）或 Telegram 频道 @predaily 获取。",
  },
];

const aboutPageNode = {
  "@type": "AboutPage",
  "@id": `${SITE}/about`,
  url: `${SITE}/about`,
  name: "关于与方法论 · Prediction Daily",
  inLanguage: "zh-CN",
  isPartOf: { "@id": `${SITE}/#website` },
  publisher: { "@id": `${SITE}/#organization` },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
        <span className="inline-block h-3.5 w-0.5 bg-bull" />
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 sm:px-6">
      <JsonLd data={graph(faqNode(FAQ), breadcrumbNode(null), aboutPageNode)} />

      <header className="pt-10 sm:pt-14">
        <Link href="/" className="block text-center">
          <span className="font-mono text-xl font-bold tracking-[0.2em] text-fg sm:text-2xl">
            PREDICTION<span className="text-bull"> · </span>DAILY
          </span>
        </Link>
        <p className="mt-3 text-center text-[15px] text-muted">关于与方法论（v3.0）</p>
        <SiteNav active="about" />
        <div className="masthead-rule mt-6 h-px w-full" />
      </header>

      <h1 className="mt-8 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
        关于 Prediction Daily
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Prediction Daily（预测市场中文早报）每天北京时间 08:00
        发布一刊，从全球预测市场挑出“今天真正发生变化”的世界事件——概率显著异动、资金加速放量、新晋上线或临近揭晓——结合官方宏观行情、跨平台报价对照与历期轨迹，提供真实、克制、可核验的中文信号解读。
      </p>

      <Section title="多维产品矩阵（v3.0）">
        <ul className="ml-4 list-disc space-y-1.5">
          <li>
            <strong className="text-fg">信号早报（/）</strong>：包含昨日复盘、今日核心论点线、最大异动、热度榜、宏观与跨平台对照，支持赛道筛选、30秒速览与 3 分钟通勤语音听读。
          </li>
          <li>
            <strong className="text-fg">新闻版（/news）</strong>：同一真实数据管线的公共新闻视角，改写为每日头条与全球要闻。
          </li>
          <li>
            <strong className="text-fg">我的三条（/for-you）</strong>：零账号负担，勾选 1–3 个关注主题即可从当期早报先读最相关的三条。
          </li>
          <li>
            <strong className="text-fg">市场雷达与单市场档案（/markets · /market/[slug]）</strong>：支持关键词检索全部历史入选市场，查看跨期概率曲线与历次 AI 判断演变。
          </li>
          <li>
            <strong className="text-fg">公开复盘账本（/scorecard）</strong>：逐期追踪早报核心论点在次日的真实赔率验证结果（兑现 / 证伪 / 未定）。
          </li>
        </ul>
      </Section>

      <Section title="数据来源与跨平台对照">
        <p>
          主市场数据取自{" "}
          <a
            href="https://polymarket.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-bull underline-offset-2 hover:underline"
          >
            Polymarket
          </a>{" "}
          公开 Gamma API；同题合规美元盘口对照取自{" "}
          <a
            href="https://kalshi.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-bull underline-offset-2 hover:underline"
          >
            Kalshi
          </a>{" "}
          公开 Trade API v2（严格经实体词与时间窗口双重匹配后展示）；宏观利率、波动率与日历取自美国财政部、纽约联储、CBOE、CoinGecko 与 ForexFactory 等公开源。任何外部源异常均独立优雅降级，绝不编造替代数字。
        </p>
      </Section>

      <Section title="常见问题">
        <dl className="space-y-4">
          {FAQ.map((x) => (
            <div key={x.q}>
              <dt className="text-[14px] font-medium text-fg">{x.q}</dt>
              <dd className="mt-1 text-[14px] leading-relaxed text-muted">{x.a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="免责声明">
        <p>
          本站为预测市场公开信息聚合与中文解读，所有内容仅供参考，不构成任何投资建议或交易招揽。本站与 Polymarket、Kalshi 无隶属关系。
        </p>
      </Section>
    </div>
  );
}
