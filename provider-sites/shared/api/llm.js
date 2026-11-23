// Same-origin free demo AI: /api/llm/v1/models and /api/llm/v1/chat/completions.
// The page calls this with no key; the Worker adds the owner's NVIDIA key and enforces limits.
import { once } from "node:events";
import { fail, sameOrigin, clientIp, backend, bodyTooLarge, relay } from "./_http.js";

export default async function handler(req, res) {
  const path = String(req.query.path || "").replace(/^\/+/, "");
  const target = backend();
  if (!target) return fail(res, 503, "Backend not configured");
  try {
    if (req.method === "GET" && path === "models") {
      const r = await fetch(new URL("/llm/v1/models", target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(10000) });
      return relay(res, r);
    }
    if (req.method !== "POST" || path !== "chat/completions") return fail(res, 404, "Not found");
    if (!sameOrigin(req)) return fail(res, 403, "The free demo AI only answers this site's own pages.");
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) return fail(res, 415, "JSON content type required");
    if (bodyTooLarge(req)) return fail(res, 413, "This conversation is too long for the free demo AI. Start a new chat.");
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return fail(res, 400, "Invalid request body");

    const abort = new AbortController();
    res.on("close", () => { if (!res.writableEnded) abort.abort(); });
    const r = await fetch(new URL("/llm/v1/chat/completions", target.base), {
      method: "POST",
      headers: { "x-demo-auth": target.auth, "x-client-ip": clientIp(req), "content-type": "application/json" },
      body: JSON.stringify(req.body),
      signal: abort.signal,
    });
    if (!r.ok || !r.body) return relay(res, r);
    res.status(200);
    res.setHeader("content-type", r.headers.get("content-type") || "text/event-stream");
    res.setHeader("cache-control", "no-store, no-transform");
    res.setHeader("x-accel-buffering", "no");
    res.flushHeaders?.();
    try {
      for await (const chunk of r.body) {
        if (res.destroyed) break;
        if (!res.write(chunk)) await once(res, "drain");
      }
    } catch {
      // The stream broke after it started; end what was sent. The runtime reports the cut-off.
    }
    if (!res.writableEnded) res.end();
  } catch {
    if (!res.headersSent) return fail(res, 502, "The free demo AI is not available right now.");
    if (!res.writableEnded) res.end();
  }
}
