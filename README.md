# 市场观察仪表盘（我们的 GitHub Pages 项目副本）

- 线上：https://u3640598-cyber.github.io/indicators_dashboard/
- 仓库：https://github.com/u3640598-cyber/indicators_dashboard
- 上游队友仓库：https://github.com/LEUNG-Yat-Hei/indicators_dashboard （本地已配置为 `git remote upstream`，合并前先 `git fetch upstream`）
- 本副本保持上游的目录结构、五份 `data/*.json` 数据契约与 `frontend/next.config.ts` 的 `basePath: "/indicators_dashboard"` 不变，方便直接在 `frontend/app` 上继续加功能。
- 往 `main` push 会自动触发 GitHub Actions 构建并部署；每天香港时间 17:30 的定时任务会抓数、重算指标、重新构建并部署（也可能通过 Actions 页面手动触发）。
- 本地验证：在 `frontend/` 下运行 `npm ci && npm run build`，或运行其契约测试；数据字段/口径说明见上游 `frontend/README.md`。

## Panel 结构（2026-12-30 新增）

- 顶部两个大板块：**Indicators** 与 **Perspectives**（原构想中的 “View” 更名为 Perspectives，因为其下同时承载社交媒体观点和机构研报）。
- **Indicators → Indices**：`HSI` 保留上游原有完整仪表盘；`SPX` 为标普 500，用 Yahoo Finance `^GSPC` 作为代理，数据在 `data/spx_daily.json` / `data/spx_indicators.json`，RSI/BIAS 口径与 HSI 完全一致。SPX 面板在 HSI 市场宽度相同位置新增 **S&P 500 市场宽度**（50 日 / 200 日均线以上成份股比例，`data/spx_breadth.json`）；2006-01-03 至 2026-12-08 为 MacroMicro 公开镜像，2026-12-09 至 2026-12-29 用本地 S&P 500 成份股收盘价按同口径延伸并锚定接续（MacroMicro 图表 84638 页面有 Cloudflare 人机验证，未能直接抓取）。
- **SPX 的 FRED 10Y–2Y 美债利差**：在 S&P 500 市场宽度下方新增 `FRED T10Y2Y` 同口径面板（`data/fred_t10y2y.json`，2000-01-03 起，最新 2026-12-29 为 0.22 个百分点；负值为倒挂、红底标示）。FRED Graph CSV 在本构建环境连接超时，改由美国财政部官方 Daily Treasury Par Yield Curve Rates 的 10 Yr − 2 Yr 计算；每日随 GitHub Actions 在 09:30 UTC（香港 17:30）与 HSI/SPX 同一批更新，脚本 `scraper/update_fred_t10y2y.py` 每次只抓最近两个年度的 Treasury CSV 与现有历史合并。
- **Alert 小组件（右上角 + 下滑悬浮铃铛 + 清除提醒）**：HSI / SPX / 0700.HK 每个 Indicator 页面在标题右侧放置紧凑 Alert 小组件（`frontend/app/alerts/alert-widget.tsx`，不再占整行），显示相关帖子数、最新 2 条相关帖（可展开全部），点击提醒跳转到 Perspectives · Social Media 并用 `?post=<id>` 定位/高亮该帖；Social Media 帖子卡片下方也提供 `← HSI/SPX/0700.HK Indicator` 一键回到对应 Indicator，并用 `?alert=<id>` 在右上角 Alert 中高亮对应提醒。页面向下滚动超过约 240px 后右上角改为悬浮 **铃铛按钮**，右上角红点显示提醒数（超过 10 显示 `10+`，0 条不显示红点），点击弹出 Alert 列表可随时跳转对应帖子。顶部小组件和铃铛弹窗内均有 **清除提醒**：按 instrument 记录清除时间到 localStorage（`panel.alert-cleared.v1`），清掉当前通知与红点，之后晚于清除时间的新帖会重新出现。匹配逻辑在 `frontend/app/alerts/alert-matching.ts`，基于本地规则，新帖自动刷新后 Alert 同步更新。演示快照额外加入 7 条与 SPX / 美股宏观相关的历史归档贴（Bill Ackman 3 条、洪灝 4 条）；另加入 Howard Marks（@hmarksofficial）16 条帖子作为第 5 个 tracked person（人放在 Social Media，机构 Oaktree 放在 Report）。
- **Perspectives 卡片标签化**：Post 与 Report 改为紧凑标签卡片（`frontend/app/insights/tagging.ts`、`tag-rows.tsx`）：顶部作者/机构，每行三个 tag：产品/指数 · 五段立场（Strong Bear / Bear / Neutral / Bull / Strong Bull）· 期限（Short term / Mid term / Long term）；多产品或多期限观点显示多行。Post 卡片不展开全文，点击进入详情：Summary（原文 >50 字才生成，否则 Unavailable）、原文、互动数据，左下角「进入原帖 ↗」和右侧 Indicator 回跳。Report 卡片顶部机构徽标 + 标题 + tag 行 +「打开 PDF ↗ / 查看详情 →」；详情弹窗右侧原「命中证据」替换为 **REPORT SUMMARY**（核心观点 + 产品与观点 + 可选机构专门指数读数逐行列出，当前 GS 报告展示 GSFCI）。
- **Indicators → Ticker**：Demo 为 `0700.HK` 腾讯控股，数据在 `data/ticker_0700hk_daily.json` / `data/ticker_0700hk_indicators.json`；页面有 Ticker 输入入口，当前仅内置该 Demo，后续可扩展多标的。
- **Perspectives → Social Media**：默认展示内置 `data/social_demo.json` 快照（Bill Ackman / 洪灝 Hong Hao / Donald J. Trump / Elon Musk / Howard Marks 近期原创帖 + 23 条历史归档贴，共 103 条；Howard Marks 来自缓存 16 条）。**Filter 工具栏**支持按 Tag（产品/指数、五段立场、期限）与账号 dropdown 筛选；顶部一张张账号卡片列表保持不变，并与账号 dropdown 选中状态同步；filter 通过 `filter/account-filter.mjs` / `filter/tag-filter.mjs` 接入 `applyFilterPipeline`。右上角 **API 设置** 可切换 Demo / Xquik API / X Developer API v2 并填写自己的 Key/Token；Key 仅保存在浏览器 localStorage。由于 GitHub Pages 纯静态且两家 API 不返回浏览器 CORS 头，实时刷新需要在设置里填一个 API 代理地址（`proxy/README.md`，本地运行 `node proxy/server.mjs`，或把 `proxy/worker.mjs` + `proxy/core.mjs` 部署成 HTTPS Worker/反代）。实时模式下默认开启 **自动刷新**：保存后立即拉取一次，之后页面在前台时每 15 秒轮询；X Developer 使用 `since_id` 增量取新帖，Xquik 用小页拉取后按 ID 去重合并；发现新帖会直接更新 Social Media 与所有 Indicator 的 Alert 面板（设置里可关闭，Xquik 轮询消耗 credits）。
- **Filter 管线**：仓库根目录 `filter/` 是 Social Media 的统一过滤管线；除兼容用的 `pass-through` 外，新增 `createAccountFilter`（账号）与 `createTagFilter`（产品/立场/期限 tag 行，任一 tag 行同时匹配所选维度即通过），由 Social Media 的 Filter 工具栏传入 `applyFilterPipeline`。前端构建前由 `frontend/scripts/sync-filter.mjs` 自动同步到 `frontend/filter/`（该生成目录已 gitignore）。
- **Perspectives → Report View（Buyside / Sellside）**：Demo 共 **9 份报告**：Sellside 5 份（MS ×4 + GS ×1），Buyside 4 份（BlackRock Weekly Commentary、Apollo Daily Spark、Oaktree's Howard Marks Bloomberg 视频访谈、Brookfield 2027 Investment Outlook）。其中 7 份有 PDF（原 5 份 + BlackRock + Brookfield，放在 `frontend/public/reports/`），Apollo / Oaktree 为文本型摘要并带官网/视频外链。`data/reports_demo.json` 保存元数据、摘录、精编 summary/tags、`side` 与 `department`；Report View 顶部有 **全部 / Sellside / Buyside** 切换，分类依据是报告里的部门 / desk 而不是仅看品牌（`classifyReportSide`：Global Investment Research / Global Macro Strategist 等为 Sellside；Investment Institute / Asset Management / Chief Economist 等为 Buyside；支持 Goldman Asset Management 这类同品牌不同部门判为 Buyside）。机构简称简化：Morgan Stanley 显示 **MS**、Goldman Sachs 显示 **GS**。每张报告卡提供「打开 PDF ↗」（PDF 报告）或外链原文，以及「查看详情 →」；弹窗使用 PDF.js Canvas 阅读器或文本面板，右侧显示机构识别 + **REPORT SUMMARY**（原命中证据已移除）+ 元数据（含 side 与部门）。上传的 PDF 也用同一 Canvas 阅读器预览（Blob URL，本地处理，不上传服务器）。支持从 API 获取和上传报告（PDF/TXT/MD/HTML/JSON，本地 PDF.js 解析）。机构识别规则在 `frontend/app/reports/institution-classifier.ts`（含新增 Oaktree）。
- 新增行情脚本：`scraper/update_panel_markets.py` 每日随原 Actions 更新 SPX 与 0700.HK；社交 Demo 快照刷新脚本为 `scripts/fetch_social_snapshot.py`（需要环境变量 `XQUIK_API_KEY`，不把 Key 写入仓库）。
- 新增测试（在 `frontend/` 下，45 个全通过）：`node --test app/price-data.test.mjs app/breadth-data.test.mjs app/hsahp-data.test.mjs app/volatility-data.test.mjs app/kpi-math.test.mjs app/chart-range.test.mjs app/asset-data.test.mjs app/alerts/alert-matching.test.mjs app/social/social-normalize.test.mjs app/reports/classifier.test.mjs app/insights/tagging.test.mjs ../filter/filter.test.mjs`
- URL 深链：`#indicators/indices/hsi`、`#indicators/indices/spx`、`#indicators/ticker`、`#perspectives/social`、`#perspectives/reports`。

---

# HSI Volatility Index data

Run `uv run --locked python scraper/scrape_hsi_volatility.py` to download
available daily `^HSIL` history from Yahoo Finance to
`data/hsi_volatility.json`. Use `--period 1y` for a shorter history or
`--outdir PATH` to choose another output directory. Each run replaces the
file with the requested history after validation. The scheduled dashboard
update downloads the full available history.

The JSON contains source and as-of metadata plus daily OHLC and volume records.
Index values are in points. Yahoo Finance data may be delayed, and the latest
daily observation can be provisional during trading. Check source licensing
before redistribution or commercial use.

## Preparing AI market context

The final cell of `agent/testing.ipynb` prepares `market_context` and its JSON
form, `market_context_json`, from the locally saved HSI price, technical,
breadth, AH premium and volatility datasets. Run the existing scrapers first
when fresh data is needed. It includes the latest five HSI trading sessions,
newest first, prior-close price changes, source dates and missing values.
Values from older sources are explicitly dated, not forward-filled. The
context describes a preference for recent sessions; it does not calculate a
rating, call a model or transmit data.

Run the next notebook cell after preparing the context and initializing
`model` to send that context to the configured model provider for an
assessment of current conditions as of the latest HSI data date. The tool-capable model may also send search
queries to DuckDuckGo and requests to Financial Modeling Prep (FMP); FMP tools
require `FMP_API_KEY`. Review provider terms and data before running. For
notebooks, use `await aanalyze_market(model, market_context)`; synchronous
Python callers may use `analyze_market(model, market_context)`. Pass `tools=[]`
to either function to disable external tools. The LangChain prompt and response schema are in
`agent/market_analysis.py`. The response contains an integer rating from
-10 (bearish/short bias) to +10 (bullish/buy bias), or null if the model
cannot assess the evidence, plus a Chinese summary and limitations. The score
is an unvalidated model opinion, not a probability, trading instruction or
investment advice; check the underlying data and backtest independently.
