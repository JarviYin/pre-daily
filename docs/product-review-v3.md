# Prediction Daily v3.0 — 产品深度 Review、市场调研与升级交付说明

## 一、 升级背景与当前产品诊断

通过对仓库全量代码（数据管线、LLM 编排、UI 组件树、SEO 循环、Telegram 推送及本地增量 `/for-you`）的逐模块审查，定位了 v2.x 阶段的六项核心短板：

1. **视觉涨跌语义丢失**：`app/globals.css` 在纸媒化实验中被改为纯灰阶（`--bull: #262626` / `--bear: #525252`），且 `ProbabilityBar` 硬编码暗色灰阶，导致全站涨跌异动、复盘兑现/证伪、宏观涨跌失去颜色区分。
2. **纵向历史断层（孤岛快照）**：`issue_items` 每日积累市场快照与 AI 解读，但前端缺少单市场档案页、缺少跨期概率走势微图（Sparkline），也未采集 Gamma 提供的 `oneWeekPriceChange`（7日趋势）与盘口 `spread`（买卖价差）。
3. **单一平台视野**：仅展示 Polymarket 单一来源，缺少美国 CFTC 监管合规交易所 **Kalshi** 的跨平台赔率对照。
4. **复盘资产未公开沉淀**：每日生成的 `recap`（`hit` / `miss` / `pending`）次日即沉入库底，缺少公开透明的历史复盘账本。
5. **全站导航割裂与晨间通勤摩擦**：各子路由页眉不统一、首页无 `/topic` 入口；长页面缺乏赛道过滤、30秒速览模式、双语标题呈现、一键复制速览及通勤语音听读；页脚与 `vercel.json` 仍保留已结束的世界杯专题推广与冗余定时任务。
6. **年末 Watchlist 跨年维护**：`lib/gamma.ts` 的 `AI_WATCHLIST_SLUGS` 增补 2027 常青 AI 预测合约。

---

## 二、 市场调研核心结论（2025–2026 全球预测市场信息产品对标）

- **Polymarket × Kalshi 双源对照（对标 The Prob / Adjacent News / Alphascope）**：全球链上资金与美国合规机构/零售美元资金的共识与价差已成为核心信号维度；Kalshi Trade API v2 提供免鉴权公开行情接口，适合做零成本、优雅降级的跨平台印证。
- **截面赔率 + 轨迹深度 + 微观价差（对标 Alphascope / Hashdive）**：结合 7 日变动、盘口价差与历史 AI 观点演变时间轴，才能区分「趋势突破」与「宽价差噪音」。
- **公开复盘账本（对标 Metaculus / Silver Bulletin）**：如实展示历史判断的兑现、证伪与待定，是预测类媒体的核心信任壁垒。
- **3 分钟晨间认知过滤（对标 Axios AM / Finimize / Sherwood）**：分类速筛、30秒紧凑扫读、通勤语音播报与一键复制结构化引用是提升晨间完读率与社交转发的关键设计。

---

## 三、 v3.0 交付清单（零数据库破坏性迁移）

1. **双模金融视觉系统 (`app/globals.css`, `app/layout.tsx`, `components/ThemeToggle.tsx`, `components/ProbabilityBar.tsx`)**
   - 默认日间纸媒主题保持 `#ffffff` 纯白画布（100% 兼容 `/for-you` 既有视觉验收），恢复翡绿 `--bull` 与绯红 `--bear` 语义色，并支持一键切换暗色金融终端主题 `[data-theme="dark"]`。
2. **统一信息架构与通勤工具栏 (`components/SiteNav.tsx`, `components/AudioBriefing.tsx`, `components/CopyBriefButton.tsx`, `components/EditionMarketSection.tsx`, `lib/bilingual.ts`)**
   - 全站统一导航覆盖：信号早报 `/` · 新闻版 `/news` · 我的三条 `/for-you` · 市场雷达 `/markets` · 主题跟踪 `/topic` · 复盘账本 `/scorecard` · 归档 `/archive`。
   - 支持 **🎧 3 分钟听早报**（浏览器原生语音合成、倍速切换、章节进度）、**📋 一键复制早报速览 / 单卡引用**、**页内赛道筛选**、**⚡ 30秒速览模式** 与 **中英双语标题**。
3. **单市场全周期档案与走势图 (`app/market/[slug]/page.tsx`, `app/market/[slug]/opengraph-image.tsx`, `components/Sparkline.tsx`, `lib/market-history.ts`, `lib/db/market-queries.ts`)**
   - 在 `HeroMover`、`MarketCard`、`NewsView`、`/topic/[slug]` 内嵌跨期概率 SVG 微图与「追踪 N 期 →」入口。
   - `/market/[slug]` 展示完整概率轨迹图 + 成交量柱状图、最新分布与历次入选早报的 AI 解读演变时间轴，并配备动态 OG 分享卡。
4. **市场雷达检索库 (`app/markets/page.tsx`, `components/MarketsDirectory.tsx`)**
   - 支持中英文关键词检索、赛道过滤与五维排序（最新上榜 / 24h异动 / 追踪期数 / 历史波幅 / 流动性）。
5. **公开复盘账本与按月归档 (`app/scorecard/page.tsx`, `components/ScorecardView.tsx`, `lib/scorecard.ts`, `lib/db/scorecard-queries.ts`, `components/ArchiveBrowser.tsx`)**
   - 自动配对每期核心论点与次日 `recap` 验证结果，展示方向兑现率、判定纪律说明与可筛选明细账本；`/archive` 升级为按月分组并支持关键词搜索。
6. **数据管线升级 (`lib/kalshi.ts`, `lib/gamma.ts`, `lib/llm.ts`, `lib/macro.ts`, `lib/pipeline.ts`)**
   - 新增 Kalshi 免鉴权公开 API 抓取与严格双锚点（实体词 + 时间窗口 + 极性一致性）匹配；提取 Gamma `change7d` 与 `spread`；所有新增字段均以可选属性存入既有 `jsonb` 列，无需执行任何 `ALTER TABLE`，对线上生产库零侵入。
