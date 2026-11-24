// Same-origin free demo AI: /api/llm/v1/models and /api/llm/v1/chat/completions.
// The page calls this with no key; the Worker adds the owner's NVIDIA key and enforces limits.
import { once } from "node:events";
import { fail, sameOrigin, clientIp, backend, bodyTooLarge, relay } from "./_http.js";

// Ends before Vercel's 60 s maxDuration, so a stalled stream fails on our terms.
const DEADLINE_MS = 57000;

export function createLlmHandler({ deadlineMs = DEADLINE_MS } = {}) {
  return async function handler(req, res) {
    const path = String(req.query.path || "").replace(/^\/+/, "");
    const target = backend();
    if (!target) return fail(res, 503, "Backend not configured");
    const abort = new AbortController();
    // A stream that breaks or stalls is destroyed, not ended: the browser's read then fails
    // and the chat shows an error instead of a cut-off answer that looks complete.
    const cutOff = () => {
      abort.abort();
      if (!res.writableEnded && !res.destroyed) res.destroy();
    };
    const deadline = setTimeout(() => {
      if (!res.headersSent) {
        abort.abort();
        fail(res, 504, "The free demo AI took too long. Try again.");
      } else cutOff();
    }, deadlineMs);
    try {
      if (req.method === "GET" && path === "models") {
        const r = await fetch(new URL("/llm/v1/models", target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(10000) });
        return await relay(res, r);
      }
      if (req.method !== "POST" || path !== "chat/completions") return fail(res, 404, "Not found");
      if (!sameOrigin(req)) return fail(res, 403, "The free demo AI only answers this site's own pages.");
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) return fail(res, 415, "JSON content type required");
      if (bodyTooLarge(req)) return fail(res, 413, "This conversation is too long for the free demo AI. Start a new chat.");
      if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return fail(res, 400, "Invalid request body");

      res.on("close", () => { if (!res.writableEnded) abort.abort(); });
      const r = await fetch(new URL("/llm/v1/chat/completions", target.base), {
        method: "POST",
        headers: { "x-demo-auth": target.auth, "x-client-ip": clientIp(req), "content-type": "application/json" },
        body: JSON.stringify(req.body),
        signal: abort.signal,
      });
      if (!r.ok || !r.body) return await relay(res, r);
      res.status(200);
      res.setHeader("content-type", r.headers.get("content-type") || "text/event-stream");
      res.setHeader("cache-control", "no-store, no-transform");
      res.setHeader("x-accel-buffering", "no");
      res.flushHeaders?.();
      const reader = r.body.getReader();
      const aborted = new Promise((resolve) => abort.signal.addEventListener("abort", () => resolve({ aborted: true }), { once: true }));
      try {
        for (;;) {
          const next = await Promise.race([reader.read(), aborted]);
          if (next.aborted || res.destroyed) return cutOff();
          if (next.done) break;
          if (!res.write(next.value)) await once(res, "drain");
        }
      } catch {
        return cutOff();
      }
      if (!res.writableEnded) res.end();
    } catch {
      if (!res.headersSent) return fail(res, 502, "The free demo AI is not available right now.");
      cutOff();
    } finally {
      clearTimeout(deadline);
    }
  };
}

export default createLlmHandler();
