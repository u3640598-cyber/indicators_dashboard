# 市场观察仪表盘（我们的 GitHub Pages 项目副本）

- 线上：https://u3640598-cyber.github.io/indicators_dashboard/
- 仓库：https://github.com/u3640598-cyber/indicators_dashboard
- 上游队友仓库：https://github.com/LEUNG-Yat-Hei/indicators_dashboard （本地已配置为 `git remote upstream`，合并前先 `git fetch upstream`）
- 本副本保持上游的目录结构、五份 `data/*.json` 数据契约与 `frontend/next.config.ts` 的 `basePath: "/indicators_dashboard"` 不变，方便直接在 `frontend/app` 上继续加功能。
- 往 `main` push 会自动触发 GitHub Actions 构建并部署；每天香港时间 17:30 的定时任务会抓数、重算指标、重新构建并部署（也可能通过 Actions 页面手动触发）。
- 本地验证：在 `frontend/` 下运行 `npm ci && npm run build`，或运行其契约测试；数据字段/口径说明见上游 `frontend/README.md`。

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