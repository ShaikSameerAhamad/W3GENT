// W3GENT's public addresses for other agents (differentiator 7): /mcp, /a2a, the Agent Card,
// /api/v1/check and /badge.svg. The Worker answers; this adds the backend key and the caller's IP.
// No cookie is read or set, and only the protocol's own headers are passed on (plus Authorization
// for /mcp and the OAuth endpoints, for W3GENT Events).
import { backendConfig, clientIp, reply } from "./backend.js";

const MAX_BYTES = 16384;
const TIMEOUT_MS = 25000;
const IN = ["content-type", "accept", "origin", "mcp-protocol-version", "mcp-method", "mcp-name", "a2a-version"];
const OUT = ["content-type", "cache-control", "etag", "allow", "www-authenticate", "x-content-type-options", "access-control-allow-origin", "access-control-allow-methods", "access-control-allow-headers", "access-control-expose-headers", "access-control-max-age"];
const CORS = { "access-control-allow-origin": "*" };

export async function proxyAgent(request, what, { env = process.env, fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const target = backendConfig(env);
  const unavailable = () => reply({ ok: false, reason: "backend_unavailable" }, 503, CORS);
  if (!target) return unavailable();
  const headers = { "x-demo-auth": target.auth, "x-client-ip": clientIp(request) };
  for (const name of IN) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value.slice(0, 300);
  }
  // W3GENT Events: an API key or OAuth token, only where sign-in means something.
  const authorization = request.headers.get("authorization");
  if (authorization !== null && (what === "mcp" || what.startsWith("oauth/"))) headers.authorization = authorization.slice(0, 300);
  let body;
  if (request.method === "POST") {
    if (Number(request.headers.get("content-length") || 0) > MAX_BYTES) return reply({ ok: false, reason: "body_too_large" }, 413, CORS);
    body = await request.text();
    if (new TextEncoder().encode(body).length > MAX_BYTES) return reply({ ok: false, reason: "body_too_large" }, 413, CORS);
  }
  const url = new URL("/public/agent/" + what, target.base);
  url.search = new URL(request.url).search;
  try {
    const upstream = await fetchImpl(url, { method: request.method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
    const out = {};
    for (const name of OUT) {
      const value = upstream.headers.get(name);
      if (value !== null) out[name] = value;
    }
    const text = await upstream.text();
    return new Response(upstream.status === 204 || upstream.status === 202 ? null : text, { status: upstream.status, headers: out });
  } catch {
    return unavailable();
  }
}
