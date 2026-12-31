# 市场观察仪表盘（我们的 GitHub Pages 项目副本）

- 线上：https://u3640598-cyber.github.io/indicators_dashboard/
- 仓库：https://github.com/u3640598-cyber/indicators_dashboard
- 上游队友仓库：https://github.com/LEUNG-Yat-Hei/indicators_dashboard （本地已配置为 `git remote upstream`，合并前先 `git fetch upstream`）
- 本副本保持上游的目录结构、五份 `data/*.json` 数据契约与 `frontend/next.config.ts` 的 `basePath: "/indicators_dashboard"` 不变，方便直接在 `frontend/app` 上继续加功能。
- 往 `main` push 会自动触发 GitHub Actions 构建并部署；每天香港时间 17:30 的定时任务会抓数、重算指标、重新构建并部署（也可能通过 Actions 页面手动触发）。
- 本地验证：在 `frontend/` 下运行 `npm ci && npm run build`，或运行其契约测试；数据字段/口径说明见上游 `frontend/README.md`。

## ⚠️ 登录与安全说明（必读）

截至 **v1.10.0**，登录已从纯 localStorage 本地演示升级为 **Supabase Auth 邮箱账号**，同一个邮箱可在不同设备登录并同步个人偏好；但这仍不是面向敏感数据的完整生产安全方案：

- 账号、密码、登录 session、邮箱确认由 Supabase Auth 管理；前端只使用 **publishable public key**（`supabase-client.ts`），绝不放入 `service_role` / `sb_secret_...` key。项目 URL 与 publishable key 是客户端公开配置。
- 登录后的 Social Filter、Alert 已读/已清除 ID、报告 API 设置、Social API 设置、智能体来源保存在 Supabase Auth 的 `user_metadata.panel_cloud_preferences_v1`（仅该登录账号可经 `updateUser` 更新），同时缓存到当前浏览器按 userId 隔离的 localStorage；换设备用同一邮箱登录会从云端拉取并覆盖本地缓存。未登录的 guest 设置仍只保存在当前浏览器，不跨设备。
- **本版暂不提供忘记密码 / reset password**（代码界面已移除；后续另行配置邮件模板与 SMTP 后再加入）。注册依赖 Supabase 邮箱确认；建议在 Supabase Dashboard → Authentication 配置自定义 SMTP（Resend/Brevo/SendGrid 等）以保证任意邮箱能收到确认邮件，并把 Site URL / Redirect URLs 配置为 `https://u3640598-cyber.github.io/indicators_dashboard/`。默认 Supabase 邮件服务的发送频率和收件限制较严格。
- **请勿在本站使用真实敏感密码、私人资料、客户数据、付费/未公开研报或重要 API Key**。个人 API 设置会随账号同步到 `user_metadata` 并缓存在浏览器；任何能操作已登录浏览器或打开 DevTools 的人都能读取该账号状态。当前数据均为公开资料，登录不控制公开内容访问。
- 若要把本站用于真实团队、受保护内容或公开注册，仍需自行完善安全：配置自定义 SMTP 与邮件模板、密码重置/MFA、会话策略、速率限制、最小权限、审计、后端 Secret 托管、隐私与合规；若把偏好迁到 Postgres 表，必须启用 Row Level Security。不要依赖前端或 publishable key 保护机密。

历史 v1.4.0–v1.9.0 的 localStorage 本地演示账号代码仍保留在 `auth-store.ts` 作为旧版/单元测试用途，但 v1.10.0 的登录弹窗已改用 Supabase Auth；旧的浏览器本地账号不会自动迁移，需在 Supabase 重新注册并完成邮箱确认。

## Panel 结构（2026-12-30 新增）

- 顶部两个大板块：**Indicators** 与 **Perspectives**（原构想中的 “View” 更名为 Perspectives，因为其下同时承载社交媒体观点和机构研报）。
- **云账号与跨设备偏好同步（v1.10.0）**：顶部栏「登录 / 注册」改为 Supabase Auth 邮箱登录（`auth-control.tsx` + `supabase-client.ts` + `cloud-prefs.ts` + `storage-scope.ts`）；`@supabase/supabase-js` 以 publishable key 连接项目，session 自动持久化/刷新并监听 `onAuthStateChange`。登录后 `hydrateCloudPreferences` 把 `user_metadata.panel_cloud_preferences_v1` 中的偏好写入按 userId 隔离的 localStorage，各模块保存时经 `persistScopedPreference` 写本地并防抖调用 `supabase.auth.updateUser` 同步云端；退出时清除本地 userId 作用域与云缓存。首次登录新账号为空；同一账号在第二台设备登录会看到同一份 Filter/Alert/API 设置。**本版不含 reset password**；注册若 Supabase 开启邮箱确认（`mailer_autoconfirm=false`），会提示用户打开确认邮件后再登录。安全边界见上方说明。
- **本地账号与每人独立 Filter（v1.4.0，旧版本）**：v1.4.0–v1.9.0 使用 `auth-store.ts` 的 localStorage 本地演示账号（每浏览器最多 50 个，PBKDF2 哈希，未登录 guest 独立）；v1.10.0 起 UI 已改用 Supabase，这些旧本地账号不再用于线上登录，仅保留测试/历史实现。
- **Version Control（版本控制中心）**：顶部栏显示当前版本 chip（现为 `v1.10.0 Cloud Accounts`，历史条目仍保留 v1.0.0–v1.9.0），点击打开「版本历史」弹窗；版本注册表在 `data/versions.json`，组件 `frontend/app/version-control.tsx`；显示当前版本、发布日期、标签、摘要、关键特性及 GitHub Release / tag 与源码树链接。每个版本对应 annotated Git tag 与 GitHub Release，管理员可用旧 tag 重新部署回滚；`v1.0.0 — Data Reach Baseline` 始终保留在 tag `v1.0.0` (24e1cbd)，后续版本逐个保留。
- **Report View 数据依据 tag（v1.6.0）**：每张报告卡在原有产品/立场/期限 tag 之下显示证据数据 tag 对：灰色「数据名称」tag + 橙色「数值」tag（例如 `10Y UST Yield` `4.90%`、`Headline CPI (YoY)` `3.7%`、`S&P 500 2027 Target` `8,700`、`Implied Upside` `~25%`）；详情弹窗也显示 DATA BASIS 区块。数据来自 `data/reports_demo.json` 的精编 `dataTags` 与 `scraper/update_public_reports.py` 的 `extract_data_tags`（按机构模板从官方 PDF/HTML 文本提取真实数值）。当前 24 张卡中 17 张有数据依据 tag 对；无明确数值证据的报告不强行生成。
- **Alert 产品范围与产品 tag（v1.7.0）**：Alert 小组件和悬浮铃铛新增「当前页产品 / 全部产品」筛选，默认当前页产品；映射与帖子 tag 同源（HSI → 恒生指数 / 港股、SPX → S&P 500、0700.HK → 腾讯 (0700.HK)）。每条提醒显示该帖 Tag 中涉及的全部产品标签；切换全部产品保留宽规则匹配的跨市场/宏观提醒；未读数/全部清除按当前筛选范围计算。SPX 当前页产品 3 条 vs 全部产品 10 条。
- **HSI Alert 铃铛（v1.8.0）**：HSI iframe 页右上角新增常驻悬浮 Alert 铃铛（因 iframe 内部滚动不触发父页面 scroll，铃铛不依赖滚动阈值一直显示）。`AlertWidget` 新增 `alwaysShowFloating` / `hideInline`；`HsiLiveDashboard` 接收 socialAccounts / socialPosts / focusAlertId 并沿用同款产品范围筛选（默认 恒生指数 / 港股）、产品 tag、未读徽标（12 条 → 10+）、全部清除与 Perspective 跳转；从 Social 带 `?alert=` 跳到 HSI 会自动打开铃铛弹窗并定位高亮。Terrence 外部页面保持未改。
- **券商免费公开研究（v1.9.0）**：新增 3 家定时来源：**Schwab Weekly Trader's Outlook**（公开网页，更新为完整浏览器请求头后取正文，2026-12-18）、**Fidelity Viewpoints: Market Sense**（直连公开 PDF `MMDDYY_Market-Sense-download.pdf`，回溯最近周二，2026-12-15，7页）、**Interactive Brokers IBKR Campus Traders' Insight**（公开栏目取 IBKR Market Insights 最新两篇，2026-12-30 / 12-28）。当前自动来源 19 份、Report View 28 卡（9 Demo + 19 auto），20/28 带数据依据 tag 对。Schwab Asset Management 与 Fidelity US HTML 仍 403，未绕过登录/付费墙；IBKR 客户研究终端/演示账户内部内容也未抓取；只接入可公开取得的页面与 PDF。
- **GitHub Actions 定时批量智能体（公开来源，v1.3.0）**：新增 `.github/workflows/update-public-reports.yml`（每日 22:30 UTC = 06:30 HKT + workflow_dispatch），运行 `scraper/update_public_reports.py`（Python requests + BeautifulSoup + PyMuPDF，确定性规则，不需要 API Key）：
  - **FactSet Earnings Insight**：按官方公开 PDF 路径 `advantage.factset.com/hubfs/.../EarningsInsight_MMDDYY.pdf` 扫描最近周五，发现新期次自动解析/生成 tags（FactSet / Q / EPS+x% / P/E xx）与摘要、保存 PDF，并追加到 SPX Data Reach（保留全部人工精编 5 篇 + 最多 8 篇 auto）。
  - **BlackRock Weekly Commentary**：官方 weekly 页面解析最新 `weekly-investment-commentary-*.pdf`，把 `/gls-download/literature/` 转为可直取 PDF，保存至 `frontend/public/auto-reports/` 并进入自动公开报告库（保留最近 3 篇）。
  - **Apollo Daily Spark**：官方 listing 取最新 2 篇文章（标题/日期/正文），作为文本报告进入自动公开报告库（保留最近 2 篇）。
  - **Brookfield Investment Outlook**：检查官网页面 PDF，与仓库已捆绑 Demo PDF 比较 SHA-256，相同则跳过避免重复；有更新才追加（保留 1 篇）。
  - **v1.2.0 新增固定公开来源**：**Morgan Stanley Wealth Management GIC Weekly**（官方稳定 PDF `https://www.morganstanley.com/pub/content/dam/mscampaign/wealth-management/wmir-assets/gic-weekly.pdf`，从首页解析日期，side=Sellside）；**Bank of America Private Bank CIO Capital Market Outlook**（`privatebank.bankofamerica.com/articles/market-update.html` 周度列表 → 最新文章页 → 官方 PDF，side=Sellside）；**J.P. Morgan Asset Management The Weekly Brief**（官方 EMEA 公开 PDF `.../the-weekly-brief/mi-weekly-market-brief-en.pdf`，PDF metadata 日期，side=Buyside）。保留上限 Auto_LIMITS：BlackRock 3 / Apollo 2 / Brookfield 1 / MS 2 / BofA 2 / JPM 2；当前 auto 共 6 篇（BlackRock 12-14、Apollo 12-30/12-29、MS GIC 12-21、BofA CMO 12-14、JPM Weekly Brief 12-20）。Point72 未找到公开常规 weekly commentary（Market Intelligence 为内部专有研究，仅有公开 blog/访谈），未纳入自动来源。
  - **v1.3.0 再新增**：**Goldman Sachs Asset Management Weekly Market Monitor**（官方页面 `https://am.gs.com/en-hk/advisors/insights/article/market-monitor-weekly` 解析 `market_monitor_*.pdf`，最新 2026-12-18，8页，Buyside）；**Nomura International Wealth Management Vantage Point Weekly Investment Guide**（官方 CIO Corner PDF 路径回扫最近 12 个周二，最新 2026-12-01，7页，Sellside）。当前自动公开来源 8 份（BlackRock 1、Apollo 2、MS 1、BofA 1、JPM 1、GS 1、Nomura 1）；Report View = 17 卡（9 demo + 8 auto）。WorldQuant 无公开 weekly digest；Bernstein Private Wealth 为季度 Perspective / 主题 whitepaper，Bernstein Research 行业 weekly 为机构客户内容；国泰海通官方明确研报仅向签约客户发布平台提供，CICC/CITIC 公开周度多为零散报告/第三方转载，均不纳入自动抓取。
  - **v1.5.0 周报清单扩展**：新增 **First Trust Monday Morning Outlook**（官方列表最新文章 URL 直接返回 PDF，2026-12-28，2页）、**Wells Fargo Investment Strategy**（官方周度页→PDF，2026-12-28，12页，自动剥离 Akamai multipart 外壳）、**TD Economics The Weekly Bottom Line**（官方周度页→PDF，2026-12-24，6页）、**Scotiabank Global Week Ahead**（列表→文章→PDF，2026-12-18，15页）、**Amundi Weekly Market Directions**（官方列表→HTML 文章，2026-12-21）、**HSBC Asset Management Investment Weekly**（HK listing→HTML 文章，2026-12-18）、**Edward Jones Weekly Market Update**（滚动 HTML 页，2026-12-24）。当前 `public_reports.json` 15 条、auto PDF 10 个（~8.6MB）、Report View 24 卡（9 Demo + 15 auto）。未接入：Northern Trust（栏目 JS 壳，无稳定直链）、Invesco（406）、DBS（Cloudflare 403）、RBC U.S. Week Ahead（未找到官方稳定直链）、UBS Washington Weekly（403 不稳定）；Allianz Research / GS Top of Mind / Morgan Stanley Thoughts on the Market / Schroders Equity Lens 属专题、播客或月度，非固定周报，暂未放入无人值守源。
  - 输出 `data/public_reports.json`；Report View 自动将 auto reports 映射成 `LibraryReport`（sourceKind api，来源标签「自动公开来源 · 机构」，卡片 pill 显示「自动更新」），无需访客本地代理；所有访客看到同一批结果。单源失败不阻断其他源；脚本幂等（无新内容不改 updatedAt，不产生每日空 commit）。工作流在仓库 Secrets 方面当前无需 key；以后接 LLM/付费数据源时使用 GitHub Secrets，绝不放进前端。
  - 版本控制：旧 tag/release **v1.0.0 (24e1cbd) 未动**；新版本 **v1.1.0 — Autonomous Public Feed** 已登记（tag/release 发布后可见）。
- **Indicators → Indices**：`HSI` 保留上游原有完整仪表盘；`SPX` 为标普 500，用 Yahoo Finance `^GSPC` 作为代理，数据在 `data/spx_daily.json` / `data/spx_indicators.json`，RSI/BIAS 口径与 HSI 完全一致。SPX 面板在 HSI 市场宽度相同位置新增 **S&P 500 市场宽度**（50 日 / 200 日均线以上成份股比例，`data/spx_breadth.json`）；2006-01-03 至 2026-12-08 为 MacroMicro 公开镜像，2026-12-09 至 2026-12-29 用本地 S&P 500 成份股收盘价按同口径延伸并锚定接续（MacroMicro 图表 84638 页面有 Cloudflare 人机验证，未能直接抓取）。
- **SPX 的 FRED 10Y–2Y 美债利差**：在 S&P 500 市场宽度下方新增 `FRED T10Y2Y` 同口径面板（`data/fred_t10y2y.json`，2000-01-03 起，最新 2026-12-29 为 0.22 个百分点；负值为倒挂、红底标示）。FRED Graph CSV 在本构建环境连接超时，改由美国财政部官方 Daily Treasury Par Yield Curve Rates 的 10 Yr − 2 Yr 计算；每日随 GitHub Actions 在 09:30 UTC（香港 17:30）与 HSI/SPX 同一批更新，脚本 `scraper/update_fred_t10y2y.py` 每次只抓最近两个年度的 Treasury CSV 与现有历史合并。
- **SPX Data Reach（基本面数据专区 · FactSet）**：在 SPX 仪表盘 FRED 利差下方新增 `Data Reach 基本面数据专区`（`frontend/app/data-reach.tsx`，数据 `data/data_reach_spx.json`），内置 5 篇 FactSet Earnings Insight PDF（用户提供的 2026-11-06、11-13、11-20、12-04、12-18 五期，复制到 `frontend/public/data-reach/`）。每张卡片显示 FactSet 徽标、日期、季度、FactSet 归类 tags（如 FactSet / Q3 / EPS+31.4% / P/E 17.7x 或 FactSet / Q4 / EPS+29.1% / CY27 EPS+16.4% / P/E 16.9x）与核心观点摘要；点击卡片打开 Data Reach 详情弹窗：左侧 PDF.js Canvas 预览（复用 PdfCanvasViewer，翻页/缩放）+ 右侧 FactSet 来源徽章、REPORT SUMMARY（核心观点 + 关键数据与观点）、tags、关键指标（4 个）与 report facts；卡片也提供直接「打开 PDF ↗」。仅 SPX 显示；HSI 保持 Terrence iframe 不变，Ticker / 其余指数不显示。
- **Alert 小组件（右上角 + 下滑悬浮铃铛 + 单条/全部清除）**：HSI / SPX / 0700.HK 每个 Indicator 页面标题右侧放置紧凑 Alert 小组件（`frontend/app/alerts/alert-widget.tsx`），显示未读数/总数、最新 2 条（可展开全部）；点击提醒跳转 `#perspectives/social?post=<id>` 定位/高亮帖子，Social 卡片下方有 `← HSI/SPX/0700.HK Indicator` 一键返回并用 `?alert=<id>` 高亮。向下滚动超过 240px 后变为右上角悬浮 **铃铛**，红点显示未读数量（>10 显示 `10+`，0 未读不显示）。每条提醒可单独「清除」，顶部与弹窗也有「全部清除」；清除后消息保留在列表（标记「已清除」/半透明），只是未读数与红点减少，不会消失。已读 ID 按 instrument 存入 localStorage `panel.alert-read.v1`。匹配逻辑 `alert-matching.ts` 基于本地规则，新帖刷新后自动更新。快照含 103 条（含 Howard Marks @hmarksofficial 16 条）。
- **Perspectives 卡片标签化**：Post 与 Report 改为紧凑标签卡片（`frontend/app/insights/tagging.ts`、`tag-rows.tsx`）：顶部作者/机构，每行三个 tag：产品/指数 · 五段立场（Strong Bear / Bear / Neutral / Bull / Strong Bull）· 期限（Short term / Mid term / Long term）；多产品或多期限观点显示多行。Post 卡片不展开全文，点击进入详情：Summary（原文 >50 字才生成，否则 Unavailable）、原文、互动数据，左下角「进入原帖 ↗」和右侧 Indicator 回跳。Report 卡片顶部机构徽标 + 标题 + tag 行 +「打开 PDF ↗ / 查看详情 →」；详情弹窗右侧原「命中证据」替换为 **REPORT SUMMARY**（核心观点 + 产品与观点 + 可选机构专门指数读数逐行列出，当前 GS 报告展示 GSFCI）。
- **Indicators → Ticker**：Demo 为 `0700.HK` 腾讯控股，数据在 `data/ticker_0700hk_daily.json` / `data/ticker_0700hk_indicators.json`；页面有 Ticker 输入入口，当前仅内置该 Demo，后续可扩展多标的。
- **Perspectives → Social Media**：默认展示内置 `data/social_demo.json` 快照（Bill Ackman / 洪灝 Hong Hao / Donald J. Trump / Elon Musk / Howard Marks 近期原创帖 + 23 条历史归档贴，共 103 条；Howard Marks 来自缓存 16 条）。**Filter 工具栏**支持按 Tag（产品/指数、五段立场、期限）与账号 dropdown 筛选；顶部一张张账号卡片列表保持不变，并与账号 dropdown 选中状态同步；filter 通过 `filter/account-filter.mjs` / `filter/tag-filter.mjs` 接入 `applyFilterPipeline`。右上角 **API 设置** 可切换 Demo / Xquik API / X Developer API v2 并填写自己的 Key/Token；Key 仅保存在浏览器 localStorage。由于 GitHub Pages 纯静态且两家 API 不返回浏览器 CORS 头，实时刷新需要在设置里填一个 API 代理地址（`proxy/README.md`，本地运行 `node proxy/server.mjs`，或把 `proxy/worker.mjs` + `proxy/core.mjs` 部署成 HTTPS Worker/反代）。实时模式下默认开启 **自动刷新**：保存后立即拉取一次，之后页面在前台时每 15 秒轮询；X Developer 使用 `since_id` 增量取新帖，Xquik 用小页拉取后按 ID 去重合并；发现新帖会直接更新 Social Media 与所有 Indicator 的 Alert 面板（设置里可关闭，Xquik 轮询消耗 credits）。
- **Filter 管线**：仓库根目录 `filter/` 是 Social Media 的统一过滤管线；除兼容用的 `pass-through` 外，新增 `createAccountFilter`（账号）与 `createTagFilter`（产品/立场/期限 tag 行，任一 tag 行同时匹配所选维度即通过），由 Social Media 的 Filter 工具栏传入 `applyFilterPipeline`。前端构建前由 `frontend/scripts/sync-filter.mjs` 自动同步到 `frontend/filter/`（该生成目录已 gitignore）。
- **Perspectives → Report View（Buyside / Sellside）**：Demo 共 **9 份报告**：Sellside 5 份（MS ×4 + GS ×1），Buyside 4 份（BlackRock Weekly Commentary、Apollo Daily Spark、Oaktree's Howard Marks Bloomberg 视频访谈、Brookfield 2027 Investment Outlook）。其中 7 份有 PDF（原 5 份 + BlackRock + Brookfield，放在 `frontend/public/reports/`），Apollo / Oaktree 为文本型摘要并带官网/视频外链。`data/reports_demo.json` 保存元数据、摘录、精编 summary/tags、`side` 与 `department`；Report View 顶部有 **全部 / Sellside / Buyside** 切换，分类依据是报告里的部门 / desk 而不是仅看品牌（`classifyReportSide`：Global Investment Research / Global Macro Strategist 等为 Sellside；Investment Institute / Asset Management / Chief Economist 等为 Buyside；支持 Goldman Asset Management 这类同品牌不同部门判为 Buyside）。机构简称简化：Morgan Stanley 显示 **MS**、Goldman Sachs 显示 **GS**。每张报告卡提供「打开 PDF ↗」（PDF 报告）或外链原文，以及「查看详情 →」；弹窗使用 PDF.js Canvas 阅读器或文本面板，右侧显示机构识别 + **REPORT SUMMARY**（原命中证据已移除）+ 元数据（含 side 与部门）。上传的 PDF 也用同一 Canvas 阅读器预览（Blob URL，本地处理，不上传服务器）。支持从 API 获取和上传报告（PDF/TXT/MD/HTML/JSON，本地 PDF.js 解析）。机构识别规则在 `frontend/app/reports/institution-classifier.ts`（含新增 Oaktree）。 **智能体 API 来源**：API 面板新增「机构 × 文件类型 · 自动生成 API 来源」：输入机构（BlackRock / MS / JPM / Point72 或任意名称）与文件类型（如 Weekly Commentary），本地规则智能体按机构官网域名自动匹配来源、生成名为「机构-文件类型」的可开关 API 来源（重复时追加（1）、（2）…，已读 `source-agent.ts`）；保存到 localStorage `panel.report-agent-sources.v1`。BlackRock Weekly Commentary 使用官方页面解析最新 PDF 链接并下载纯官方 PDF（通过代理 `/fetch/document`，转换为本地 Blob 后 PDF.js 预览），其他机构生成官网域名的 Google News RSS 搜索源并把最新匹配条目加入报告库；每个来源可单独开/关、刷新、删除，支持「获取已开启来源的最新文件」。跨域读取使用 API 代理地址。**从 API 获取**表单在 Endpoint URL 上方新增「API 备注（名称）」并默认「本网站」，自定义 API 获取的报告库来源会使用该名称标记。
- **Indicators → Indices → HSI（Terrence 外部仪表盘）**：HSI tab 直接嵌入 `https://leung-yat-hei.github.io/indicators_dashboard/`（`frontend/app/live-dashboard-view.tsx` 的 `HsiLiveDashboard`：width 100%、height 100vh、border none、allow fullscreen），替换本门户原先复制的 HSI 仪表盘展示；SPX 仍使用本门户的 S&P 500 仪表盘。两个项目保持独立仓库/独立 GitHub Pages 部署，Terrence 每次更新重部署后门户自动展示最新版；本仓库不复制其代码。顶部细条提供「刷新嵌入页面」「新标签打开 ↗」；支持监听来自 `https://leung-yat-hei.github.io` 的 postMessage 高度（`number` 或 `{height|iframeHeight|dashboardHeight}`）自适应，未收到时回退 100vh 内部滚动。Perspectives 保持 Social Media / Report View 两个 tab，不再有 Live Dashboard tab。
- 新增行情脚本：`scraper/update_panel_markets.py` 每日随原 Actions 更新 SPX 与 0700.HK；社交 Demo 快照刷新脚本为 `scripts/fetch_social_snapshot.py`（需要环境变量 `XQUIK_API_KEY`，不把 Key 写入仓库）。
- 新增测试（在 `frontend/` 下，54 个全通过）：`node --test app/price-data.test.mjs app/breadth-data.test.mjs app/hsahp-data.test.mjs app/volatility-data.test.mjs app/kpi-math.test.mjs app/chart-range.test.mjs app/asset-data.test.mjs app/alerts/alert-matching.test.mjs app/social/social-normalize.test.mjs app/reports/classifier.test.mjs app/reports/source-agent.test.mjs app/insights/tagging.test.mjs app/data-reach.test.mjs app/version-control.test.mjs app/public-reports.test.mjs app/auth-store.test.mjs ../filter/filter.test.mjs`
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
