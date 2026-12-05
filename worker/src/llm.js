// Free demo AI: forwards OpenAI-compatible chat completions to NVIDIA with the owner's key,
// within fixed per-IP and per-site limits. Stores no prompt or response content.
// Adapted from provider-sites/backend-worker/src/llm.js; the upstream URL is configurable (LLM_UPSTREAM) for tests.
import { hit, purgeOld, utcDay } from "./limits.js";
import { hashId } from "./crypto.js";

const NVIDIA_CHAT = "https://integrate.api.nvidia.com/v1/chat/completions";
// The free model spends part of this on hidden reasoning: 1024 cut replies off mid-sentence.
const MAX_TOKENS = 3072;
const MAX_MESSAGES = 120;
export const BUSY = "The free demo AI is busy or at its limit. Try again later, or add your own key in AI model settings.";
export const OFF = "The free demo AI is turned off. Add your own key in AI model settings.";
const SLOW = "The free demo AI took too long. Try again.";
const DOWN = "The free demo AI is not available right now. Try again later, or add your own key in AI model settings.";

function fail(status, message) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function freeModels(env) {
  return String(env.FREE_MODELS || "").split(",").map((m) => m.trim()).filter(Boolean);
}

export function handleModels(env) {
  const data = freeModels(env).map((id) => ({ id, object: "model", owned_by: "nvidia" }));
  return new Response(JSON.stringify({ object: "list", data }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function handleChat(request, env, { fetchImpl = fetch, now = Date.now, timeoutMs = 55000 } = {}) {
  if (env.FREE_LLM_ENABLED !== "true" || !env.NVIDIA_API_KEY) return fail(503, OFF);

  let body;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Expected a JSON chat completions request.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Expected a JSON chat completions request.");
  if (!freeModels(env).includes(body.model)) return fail(400, `The free demo AI only runs ${freeModels(env).join(", ")}.`);
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return fail(400, `A request needs 1 to ${MAX_MESSAGES} messages.`);
  }
  const requested = Number(body.max_tokens);
  body.max_tokens = Number.isInteger(requested) && requested > 0 ? Math.min(requested, MAX_TOKENS) : MAX_TOKENS;
  delete body.max_completion_tokens;
  body.n = 1;

  const t = now();
  const day = utcDay(t);
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  await purgeOld(env.DB, t);
  // Narrowest first: a request refused for its own IP never counts against the site-wide quota,
  // so one noisy client cannot lock every other visitor out for the day.
  const checks = [
    ["ip10m:" + Math.floor(t / 600000), ip, Number(env.LLM_IP_10MIN)],
    ["ipday:" + day, ip, Number(env.LLM_IP_DAY)],
    ["siteday:" + day, "w3gent", Number(env.LLM_SITE_DAY)],
  ];
  for (const [bucket, key, limit] of checks) {
    if (!(await hit(env.DB, bucket, key, limit, day)).ok) return fail(429, BUSY);
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  let upstream;
  try {
    upstream = await fetchImpl(env.LLM_UPSTREAM || NVIDIA_CHAT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.NVIDIA_API_KEY}`,
        "Content-Type": "application/json",
        Accept: body.stream ? "text/event-stream" : "application/json",
      },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
  } catch {
    return fail(abort.signal.aborted ? 504 : 502, abort.signal.aborted ? SLOW : DOWN);
  } finally {
    clearTimeout(timer);
  }
  if (upstream.status === 429) return fail(429, BUSY);
  if (!upstream.ok) return fail(502, DOWN);
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": upstream.headers.get("content-type") || "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
