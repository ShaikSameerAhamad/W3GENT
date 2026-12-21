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
const CUT = "The free demo AI's answer was cut off before the end. Please ask again.";
const DOWN = "The free demo AI is not available right now. Try again later, or add your own key in AI model settings.";

// At its limit, off or down, the free AI still answers: a normal 200 chat reply asking for the
// visitor's own key, streamed when the request streams (challenge office hours, 17 Dec 2026:
// "A 200 chat reply asking for a key when the free allowance runs out is fine").
export function sayInChat(message, body) {
  const id = "w3gent-free-ai";
  const created = Math.floor(Date.now() / 1000);
  const model = typeof body?.model === "string" ? body.model : "free-demo-ai";
  const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
  if (body?.stream) {
    const chunk = (delta, finish) => "data: " + JSON.stringify({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta, finish_reason: finish }] }) + "\n\n";
    const sse = chunk({ role: "assistant", content: message }, null) + chunk({}, "stop") + "data: [DONE]\n\n";
    return new Response(sse, { status: 200, headers: { ...headers, "content-type": "text/event-stream" } });
  }
  const answer = { id, object: "chat.completion", created, model, choices: [{ index: 0, message: { role: "assistant", content: message }, finish_reason: "stop" }] };
  return new Response(JSON.stringify(answer), { status: 200, headers: { ...headers, "content-type": "application/json; charset=utf-8" } });
}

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

export async function handleChat(request, env, { fetchImpl = fetch, now = Date.now, timeoutMs = 55000, firstWaitMs = 20000 } = {}) {
  let body;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Expected a JSON chat completions request.");
  }
  if (env.FREE_LLM_ENABLED !== "true" || !env.NVIDIA_API_KEY) return sayInChat(OFF, body);
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Expected a JSON chat completions request.");
  if (!freeModels(env).includes(body.model)) return fail(400, `The free demo AI only runs ${freeModels(env).join(", ")}.`);
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return fail(400, `A request needs 1 to ${MAX_MESSAGES} messages.`);
  }
  const requested = Number(body.max_tokens);
  body.max_tokens = Number.isInteger(requested) && requested > 0 ? Math.min(requested, MAX_TOKENS) : MAX_TOKENS;
  delete body.max_completion_tokens;
  body.n = 1;
  // The free model reasons in hidden tokens before every answer; off saves seconds per call.
  if (env.LLM_THINKING === "off" && body.chat_template_kwargs === undefined) body.chat_template_kwargs = { enable_thinking: false };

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
    if (!(await hit(env.DB, bucket, key, limit, day)).ok) return sayInChat(BUSY, body);
  }

  // A streamed answer starts within seconds; one that hasn't started by firstWaitMs has stalled
  // (seen up to a minute), so it is dropped and tried once more within the same overall limit.
  // A streamed reply is read whole before it is sent: one cut off (at the token limit, ended
  // without its end marker, or quiet for firstWaitMs) would show a half answer as if complete
  // ("Labor cost: ₹5", 21 Dec 2026), so it is tried once more, or the chat is told plainly.
  // A call that doesn't stream only answers when it's complete, so it gets the whole limit.
  const started = now();
  const tries = body.stream && firstWaitMs < timeoutMs ? 2 : 1;
  for (let attempt = 1; attempt <= tries; attempt++) {
    const left = timeoutMs - (now() - started);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), attempt < tries ? Math.min(firstWaitMs, left) : left);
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
      if (!abort.signal.aborted) return fail(502, DOWN);
      if (attempt === tries) return fail(504, SLOW);
      continue;
    } finally {
      clearTimeout(timer);
    }
    if (upstream.status === 429) return sayInChat(BUSY, body);
    if (!upstream.ok) return sayInChat(DOWN, body);
    const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
    if (!body.stream) return new Response(upstream.body, { status: 200, headers: { ...headers, "content-type": upstream.headers.get("content-type") || "application/json" } });
    const text = await readWhole(upstream.body, abort, firstWaitMs);
    if (text !== null && complete(text)) return new Response(text, { status: 200, headers: { ...headers, "content-type": "text/event-stream" } });
    if (attempt === tries || now() - started >= timeoutMs) return sayInChat(CUT, body);
  }
  return sayInChat(CUT, body);
}

// The whole stream as text, or null when it broke off or went quiet for idleMs.
async function readWhole(stream, abort, idleMs) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let idle;
  try {
    for (;;) {
      idle = setTimeout(() => abort.abort(), idleMs);
      const { done, value } = await reader.read();
      clearTimeout(idle);
      if (done) return text + decoder.decode();
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    clearTimeout(idle);
    return null;
  }
}

// Complete: it ends with the end marker and no choice stopped at the token limit.
const complete = (text) => /(^|\n)data: \[DONE\]\s*$/.test(text) && !/"finish_reason"\s*:\s*"length"/.test(text);
