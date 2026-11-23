// Same-origin free demo AI: /api/llm/v1/models and /api/llm/v1/chat/completions.
// The page calls this with no key; the Worker adds the owner's key and enforces the limits.
import { backendConfig, reply, sameOrigin, MAX_BODY_BYTES } from "./backend.js";

// Ends before Vercel's 60 s maxDuration, so a stalled stream fails on our terms.
const DEADLINE_MS = 57000;
const SLOW = "The free demo AI took too long. Try again.";
const DOWN = "The free demo AI is not available right now.";

function clientIp(request) {
  const forwarded = String(request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return forwarded || String(request.headers.get("x-real-ip") || "");
}

function relayHeaders(upstream, fallbackType) {
  return {
    "content-type": upstream.headers.get("content-type") || fallbackType,
    "cache-control": "no-store, no-transform",
    "x-content-type-options": "nosniff",
    "x-accel-buffering": "no",
  };
}

export async function proxyLlm(request, path, { env = process.env, fetchImpl = fetch, deadlineMs = DEADLINE_MS } = {}) {
  const target = backendConfig(env);
  if (!target) return reply({ ok: false, reason: "Backend not configured" }, 503);
  const p = String(path || "").replace(/^\/+/, "");

  if (request.method === "GET" && p === "models") {
    try {
      const r = await fetchImpl(new URL("/llm/v1/models", target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(10000) });
      return new Response(await r.text(), { status: r.status, headers: relayHeaders(r, "application/json") });
    } catch {
      return reply({ ok: false, reason: DOWN }, 502);
    }
  }
  if (request.method !== "POST" || p !== "chat/completions") return reply({ ok: false, reason: "Not found" }, 404);
  if (!sameOrigin(request)) return reply({ ok: false, reason: "The free demo AI only answers this site's own pages." }, 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) return reply({ ok: false, reason: "JSON content type required" }, 415);
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return reply({ ok: false, reason: "This conversation is too long for the free demo AI. Start a new chat." }, 413);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reply({ ok: false, reason: "This conversation is too long for the free demo AI. Start a new chat." }, 413);
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply({ ok: false, reason: "Invalid request body" }, 400);

  // One deadline for the whole call: before headers it is a 504; during the stream it errors
  // the body, so the browser's read fails instead of showing a cut-off answer as complete.
  const abort = new AbortController();
  request.signal?.addEventListener?.("abort", () => abort.abort(), { once: true });
  let timedOut = false;
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      abort.abort();
      resolve(null);
    }, deadlineMs);
  });

  let upstream;
  try {
    upstream = await Promise.race([
      fetchImpl(new URL("/llm/v1/chat/completions", target.base), {
        method: "POST",
        headers: { "x-demo-auth": target.auth, "x-client-ip": clientIp(request), "content-type": "application/json" },
        body: text,
        signal: abort.signal,
      }),
      deadline,
    ]);
  } catch {
    clearTimeout(timer);
    return timedOut ? reply({ ok: false, reason: SLOW }, 504) : reply({ ok: false, reason: DOWN }, 502);
  }
  if (!upstream) return reply({ ok: false, reason: SLOW }, 504);
  if (!upstream.ok || !upstream.body) {
    clearTimeout(timer);
    return new Response(await upstream.text(), { status: upstream.status, headers: relayHeaders(upstream, "application/json") });
  }

  const reader = upstream.body.getReader();
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const next = await Promise.race([reader.read(), deadline.then(() => ({ timeout: true }))]);
        if (next.timeout) {
          controller.error(new Error(SLOW));
          return;
        }
        if (next.done) {
          clearTimeout(timer);
          controller.close();
          return;
        }
        controller.enqueue(next.value);
      } catch (e) {
        clearTimeout(timer);
        controller.error(e);
      }
    },
    cancel() {
      clearTimeout(timer);
      abort.abort();
    },
  });
  return new Response(body, { status: 200, headers: relayHeaders(upstream, "text/event-stream") });
}
