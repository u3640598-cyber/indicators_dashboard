# 市场观察仪表盘（我们的 GitHub Pages 项目副本）

- 线上：https://u3640598-cyber.github.io/indicators_dashboard/
- 仓库：https://github.com/u3640598-cyber/indicators_dashboard
- 上游队友仓库：https://github.com/LEUNG-Yat-Hei/indicators_dashboard （本地已配置为 `git remote upstream`，合并前先 `git fetch upstream`）
- 本副本保持上游的目录结构、五份 `data/*.json` 数据契约与 `frontend/next.config.ts` 的 `basePath: "/indicators_dashboard"` 不变，方便直接在 `frontend/app` 上继续加功能。
- 往 `main` push 会自动触发 GitHub Actions 构建并部署；每天香港时间 17:30 的定时任务会抓数、重算指标、重新构建并部署（也可能通过 Actions 页面手动触发）。
- 本地验证：在 `frontend/` 下运行 `npm ci && npm run build`，或运行其契约测试；数据字段/口径说明见上游 `frontend/README.md`。

## Panel 结构（2026-12-30 新增）

- 顶部两个大板块：**Indicators** 与 **Perspectives**（原构想中的 “View” 更名为 Perspectives，因为其下同时承载社交媒体观点和机构研报）。
- **Indicators → Indices**：`HSI` 保留上游原有完整仪表盘；`SPX` 为标普 500，用 Yahoo Finance `^GSPC` 作为代理，数据在 `data/spx_daily.json` / `data/spx_indicators.json`，RSI/BIAS 口径与 HSI 完全一致。
- **Indicators → Ticker**：Demo 为 `0700.HK` 腾讯控股，数据在 `data/ticker_0700hk_daily.json` / `data/ticker_0700hk_indicators.json`；页面有 Ticker 输入入口，当前仅内置该 Demo，后续可扩展多标的。
- **Perspectives → Social Media**：默认展示内置 `data/social_demo.json` 快照（Bill Ackman / 洪灝 Hong Hao / Donald J. Trump / Elon Musk 各 20 条最新原创帖，来自 Xquik，2026-12-30 抓取）。右上角 **API 设置** 可切换 Demo / Xquik API / X Developer API v2 并填写自己的 Key/Token；Key 仅保存在浏览器 localStorage。由于 GitHub Pages 纯静态且两家 API 不返回浏览器 CORS 头，实时刷新需要在设置里填一个 API 代理地址（`proxy/README.md`，本地运行 `node proxy/server.mjs`，或把 `proxy/worker.mjs` + `proxy/core.mjs` 部署成 HTTPS Worker/反代）。
- **Filter 占位**：仓库根目录 `filter/` 是 Social Media 的统一过滤管线，目前只注册 `pass-through`（直接返回全部帖子）。后续只需在 `filter/` 添过滤器并登记到 `defaultFilters`，前端会自动调用 `applyFilterPipeline`。前端构建前由 `frontend/scripts/sync-filter.mjs` 自动同步到 `frontend/filter/`（该生成目录已 gitignore）。
- **Perspectives → Report View**：内置 5 份 Demo 报告（你提供的 4 份 Morgan Stanley + 1 份 Goldman Sachs PDF 的首页摘录，保存在 `data/reports_demo.json`，完整 PDF 不公开随仓）。支持 **从 API 获取**（Demo / 自定义 JSON API / FMP 新闻 API / Alpha Vantage 新闻 API）和 **上传报告**（PDF/TXT/MD/HTML/JSON，本地 PDF.js 解析，不上传服务器）。机构识别小智能体位于 `frontend/app/reports/institution-classifier.ts`，用本地确定性规则 + 证据评分识别机构并给出置信度/命中证据；新增机构规则在 `INSTITUTIONS` 中追加即可。
- 新增行情脚本：`scraper/update_panel_markets.py` 每日随原 Actions 更新 SPX 与 0700.HK；社交 Demo 快照刷新脚本为 `scripts/fetch_social_snapshot.py`（需要环境变量 `XQUIK_API_KEY`，不把 Key 写入仓库）。
- 新增测试（在 `frontend/` 下）：`node --test app/price-data.test.mjs app/breadth-data.test.mjs app/hsahp-data.test.mjs app/volatility-data.test.mjs app/kpi-math.test.mjs app/chart-range.test.mjs app/asset-data.test.mjs app/social/social-normalize.test.mjs app/reports/classifier.test.mjs ../filter/filter.test.mjs`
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
