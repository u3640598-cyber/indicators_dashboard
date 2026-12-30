/**
 * Optional Cloudflare Worker entry point (pure Web Fetch API, no Node APIs).
 *
 * Deploy this file together with proxy/core.mjs, then set the optional
 * ALLOWED_ORIGIN environment variable (for example
 * https://u3640598-cyber.github.io) and treat the worker URL as the API proxy
 * address in the Panel settings. If you make it public, add your own access
 * control: it forwards the caller's own API keys but could otherwise be abused
 * as an open proxy.
 */
import { handleRequest } from "./core.mjs";

export default {
  async fetch(request, env) {
    return handleRequest(request, { allowedOrigin: env?.ALLOWED_ORIGIN || "*" });
  },
};
