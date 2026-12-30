# Market Panel API proxy

GitHub Pages serves static files only: it cannot hold secrets or make server-side
requests. Xquik and the X Developer API also do not return browser CORS headers,
so the Social Media / Report API views use an **optional** user-supplied proxy.
The bundled Demo snapshot and Demo reports work without any proxy or key.

## Run locally

Requires Node.js 22+ (no npm packages needed):

```bash
node proxy/server.mjs
# -> http://127.0.0.1:8787
```

Then in the website:

1. Open **Perspectives → Social Media → API 设置**.
2. Choose **Xquik API** or **X Developer API v2**, paste your own key/token, and
   set **API 代理地址** to `http://127.0.0.1:8787`.
3. Save and click **刷新帖子**.

For **Perspectives → Report View → 从 API 获取**, set the same
`http://127.0.0.1:8787` in **报告 API 代理地址** to call APIs that do not allow
browser CORS. The same proxy address also powers the **智能体来源 (institution ×
file type)** panel: HTML search pages use `/fetch/report`, and official PDF
downloads (e.g. BlackRock Weekly Commentary) use `/fetch/document`.

The proxy keeps no credentials in memory/disk and logs nothing by default. It
binds to `127.0.0.1` by default. Do not expose it publicly without adding your
own authentication/allowlist.

## Deploy to Cloudflare Workers (optional)

Use `proxy/worker.mjs` as the Worker entry point together with `proxy/core.mjs`.
Set the `ALLOWED_ORIGIN` variable to your Pages origin
(`https://u3640598-cyber.github.io`) and paste the Worker HTTPS URL into the
website's API proxy field. Add access control if it is shared publicly.

Endpoints:

- `GET /health`
- `POST /fetch/social` — `{provider: "xquik"|"xdev", apiKey|bearerToken, baseUrl, accounts, perAccount}`
- `POST /fetch/report` — `{url, headers}` → `{ok, status, bodyText}`
- `POST /fetch/document` — `{url}` → `{ok, status, contentType, fileName, size, base64}` (≤ 20 MB)

Environment: `PORT` (default `8787`), `HOST` (default `127.0.0.1`),
`ALLOWED_ORIGIN` (default `*`).
