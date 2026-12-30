#!/usr/bin/env node
/**
 * Local API proxy for the Market Panel.
 *
 *   node proxy/server.mjs
 *   PORT=8787 HOST=127.0.0.1 ALLOWED_ORIGIN=* node proxy/server.mjs
 *
 * Then enter http://127.0.0.1:8787 in the Social API settings / Report API
 * panel's "API 代理地址" field. The proxy never stores keys or request bodies.
 */
import http from "node:http";
import { handleRequest } from "./core.mjs";

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "127.0.0.1";
const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > 128 * 1024) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Request body too large" }));
        return;
      }
      chunks.push(chunk);
    }
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const url = `http://${req.headers.host || `${host}:${port}`}${req.url || "/"}`;
    const request = new Request(url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method || "GET") ? undefined : body });
    const response = await handleRequest(request, { allowedOrigin });
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Proxy error" }));
  }
});

server.listen(port, host, () => {
  console.log(`Market Panel API proxy listening on http://${host}:${port}`);
  console.log("Endpoints: POST /fetch/social, POST /fetch/report, POST /fetch/document, GET /health");
  console.log("No credentials are stored. Use only on a trusted machine / network.");
});
