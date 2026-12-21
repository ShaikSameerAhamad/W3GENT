import { test } from "node:test";
import assert from "node:assert/strict";
import { handleChat, handleModels } from "../src/llm.js";
import worker from "../src/index.js";
import { callWorker, env as baseEnv } from "./helpers.mjs";

const MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const BUSY = "The free demo AI is busy or at its limit. Try again later, or add your own key in AI model settings.";
const OFF = "The free demo AI is turned off. Add your own key in AI model settings.";

function env(overrides = {}) {
  return baseEnv({
    NVIDIA_API_KEY: "nvapi-test-owner-key-xyz",
    FREE_LLM_ENABLED: "true",
    FREE_MODELS: MODEL,
    LLM_IP_10MIN: "40",
    LLM_IP_DAY: "300",
    LLM_SITE_DAY: "3000",
    ...overrides,
  });
}

function chatRequest(body = {}, ip = "203.0.113.7") {
  const headers = { "content-type": "application/json" };
  if (ip) headers["x-client-ip"] = ip;
  return new Request("https://worker.test/llm/v1/chat/completions", {
    method: "POST",
    headers,
    body: JSON.stringify({ model: MODEL, stream: true, messages: [{ role: "user", content: "hi" }], ...body }),
  });
}

function upstreamOk(record) {
  return async (url, init) => {
    record?.push({ url, init, body: JSON.parse(init.body) });
    return new Response("data: {\"x\":1}\n\ndata: [DONE]\n\n", { status: 200, headers: { "content-type": "text/event-stream" } });
  };
}

async function body(response) {
  return JSON.parse(await response.text());
}

// The free AI's own replies (at its limit, off, down) are a normal 200 chat answer asking for
// the visitor's key, streamed when the request streams (challenge office hours, 17 Dec 2026).
async function said(r) {
  assert.equal(r.status, 200);
  const text = await r.text();
  if (!r.headers.get("content-type").startsWith("text/event-stream")) return JSON.parse(text).choices[0].message.content;
  assert.ok(text.trimEnd().endsWith("data: [DONE]"));
  return text.split("\n").filter((l) => l.startsWith("data: {")).map((l) => JSON.parse(l.slice(6)).choices[0].delta.content || "").join("");
}

test("models lists only the free model", async () => {
  const r = handleModels(env());
  assert.deepEqual(await body(r), { object: "list", data: [{ id: MODEL, object: "model", owned_by: "nvidia" }] });
});

test("off switch: FREE_LLM_ENABLED false or no key → a chat reply asking for a key", async () => {
  for (const e of [env({ FREE_LLM_ENABLED: "false" }), env({ NVIDIA_API_KEY: undefined })]) {
    const calls = [];
    const r = await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(calls) });
    assert.equal(await said(r), OFF);
    assert.equal(calls.length, 0);
  }
});

test("unknown model → 400, upstream never called", async () => {
  const calls = [];
  const r = await handleChat(chatRequest({ model: "openai/gpt-4o" }), env(), { fetchImpl: upstreamOk(calls) });
  assert.equal(r.status, 400);
  assert.equal(calls.length, 0);
});

test("max_tokens capped at 3072, default 3072, n forced to 1", async () => {
  const calls = [];
  const e = env();
  await handleChat(chatRequest({ max_tokens: 5000, n: 3 }), e, { fetchImpl: upstreamOk(calls) });
  await handleChat(chatRequest({}), e, { fetchImpl: upstreamOk(calls) });
  await handleChat(chatRequest({ max_tokens: 200 }), e, { fetchImpl: upstreamOk(calls) });
  assert.equal(calls[0].body.max_tokens, 3072);
  assert.equal(calls[0].body.n, 1);
  assert.equal(calls[1].body.max_tokens, 3072);
  assert.equal(calls[2].body.max_tokens, 200);
  assert.equal(calls[0].url, "https://integrate.api.nvidia.com/v1/chat/completions");
});

test("upstream gets Bearer NVIDIA_API_KEY, and the key never appears in the response", async () => {
  const calls = [];
  const r = await handleChat(chatRequest(), env(), { fetchImpl: upstreamOk(calls) });
  assert.equal(calls[0].init.headers.Authorization, "Bearer nvapi-test-owner-key-xyz");
  const text = await r.text();
  assert.ok(!text.includes("nvapi-test-owner-key-xyz"));
  for (const [, v] of r.headers) assert.ok(!v.includes("nvapi-test-owner-key-xyz"));
});

test("41st call from one IP within 10 min → the busy reply", async () => {
  const e = env();
  const now = () => Date.UTC(2026, 11, 1, 10, 0, 0);
  for (let i = 0; i < 40; i++) assert.equal((await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(), now })).status, 200);
  assert.equal(await said(await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(), now })), BUSY);
});

test("301st call from one IP in a day → the busy reply", async () => {
  const e = env({ LLM_IP_10MIN: "1000" });
  let t = Date.UTC(2026, 11, 1, 0, 0, 0);
  const now = () => t;
  for (let i = 0; i < 300; i++) {
    t += 1000;
    assert.equal((await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(), now })).status, 200);
  }
  assert.equal(await said(await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(), now })), BUSY);
});

test("3001st site call in a day → the busy reply, across different IPs", async () => {
  const e = env({ LLM_SITE_DAY: "3000" });
  const now = () => Date.UTC(2026, 11, 2, 9, 0, 0);
  for (let i = 0; i < 3000; i++) {
    const r = await handleChat(chatRequest({}, `198.51.${Math.floor(i / 200)}.${i % 200}`), e, { fetchImpl: upstreamOk(), now });
    assert.equal(r.status, 200);
  }
  assert.equal(await said(await handleChat(chatRequest({}, "192.0.2.1"), e, { fetchImpl: upstreamOk(), now })), BUSY);
});

test("missing x-client-ip uses the shared unknown bucket and is still limited", async () => {
  const e = env({ LLM_IP_10MIN: "2" });
  const now = () => Date.UTC(2026, 11, 3, 9, 0, 0);
  assert.equal((await handleChat(chatRequest({}, null), e, { fetchImpl: upstreamOk(), now })).status, 200);
  assert.equal((await handleChat(chatRequest({}, null), e, { fetchImpl: upstreamOk(), now })).status, 200);
  assert.equal(await said(await handleChat(chatRequest({}, null), e, { fetchImpl: upstreamOk(), now })), BUSY);
});

test("more than 120 messages → 400, no upstream call, no count", async () => {
  const e = env({ LLM_IP_10MIN: "1" });
  const calls = [];
  const many = Array.from({ length: 121 }, () => ({ role: "user", content: "x" }));
  const r = await handleChat(chatRequest({ messages: many }), e, { fetchImpl: upstreamOk(calls) });
  assert.equal(r.status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(calls) })).status, 200, "the refused call was not counted");
});

test("upstream timeout → 504 with a clear message", async () => {
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  const r = await handleChat(chatRequest(), env(), { fetchImpl: hang, timeoutMs: 20 });
  assert.equal(r.status, 504);
  assert.deepEqual(await body(r), { error: { message: "The free demo AI took too long. Try again." } });
});

test("upstream 429 maps to the busy reply", async () => {
  const limited = async () => new Response("{}", { status: 429 });
  assert.equal(await said(await handleChat(chatRequest(), env(), { fetchImpl: limited })), BUSY);
});

test("a request that does not stream gets the busy reply as one JSON chat answer", async () => {
  const limited = async () => new Response("{}", { status: 429 });
  const r = await handleChat(chatRequest({ stream: false }), env(), { fetchImpl: limited });
  assert.match(r.headers.get("content-type"), /^application\/json/);
  assert.equal(await said(r), BUSY);
});

test("upstream down → a chat reply asking to try later or add a key", async () => {
  const down = async () => new Response("{}", { status: 500 });
  assert.match(await said(await handleChat(chatRequest(), env(), { fetchImpl: down })), /not available right now.*add your own key/);
});

test("the stream body is passed through unchanged", async () => {
  const r = await handleChat(chatRequest(), env(), { fetchImpl: upstreamOk() });
  assert.equal(r.headers.get("content-type"), "text/event-stream");
  assert.equal(await r.text(), "data: {\"x\":1}\n\ndata: [DONE]\n\n");
});

test("worker routes /llm/v1/models behind the backend key", async () => {
  assert.equal((await callWorker(worker, env(), "GET", "/llm/v1/models", { auth: null })).status, 403);
  const r = await callWorker(worker, env(), "GET", "/llm/v1/models");
  assert.equal(r.json.data[0].id, MODEL);
});

test("one IP's refused requests never use up the site's daily quota (narrowest limit first)", async () => {
  const e = env({ LLM_IP_10MIN: "2", LLM_SITE_DAY: "5" });
  const now = () => Date.UTC(2026, 11, 4, 9, 0, 0);
  for (let i = 0; i < 10; i++) await handleChat(chatRequest({}, "203.0.113.50"), e, { fetchImpl: upstreamOk(), now });
  const other = await handleChat(chatRequest({}, "198.51.100.77"), e, { fetchImpl: upstreamOk(), now });
  assert.equal(other.status, 200, "another visitor was locked out by one IP's refused requests");
});

test("upstream URL comes from LLM_UPSTREAM", async () => {
  const calls = [];
  await handleChat(chatRequest(), env({ LLM_UPSTREAM: "http://127.0.0.1:9/v1/chat/completions" }), { fetchImpl: upstreamOk(calls) });
  assert.equal(calls[0].url, "http://127.0.0.1:9/v1/chat/completions");
});

test("worker routes chat completions without a workspace", async () => {
  const calls = [];
  const saved = globalThis.fetch;
  globalThis.fetch = upstreamOk(calls);
  try {
    const r = await callWorker(worker, env(), "POST", "/llm/v1/chat/completions", { body: { model: MODEL, stream: true, messages: [{ role: "user", content: "hi" }] }, headers: { "x-client-ip": "203.0.113.9" } });
    assert.equal(r.status, 200);
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = saved;
  }
});

// 21 Dec 2026: the free model sometimes stalls for close to a minute before answering; the
// hidden reasoning it does before every answer adds seconds to each call.
const hangThen = (calls, okAfter) => (url, init) => {
  calls.push(JSON.parse(init.body));
  if (calls.length > okAfter) return upstreamOk()(url, init);
  return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
};

test("a streamed call that stalls is dropped after the first wait and tried once more", async () => {
  const calls = [];
  const r = await handleChat(chatRequest(), env(), { fetchImpl: hangThen(calls, 1), timeoutMs: 1000, firstWaitMs: 20 });
  assert.equal(r.status, 200);
  assert.equal(calls.length, 2);
});

test("two stalls in a row → 504, with no third try", async () => {
  const calls = [];
  const r = await handleChat(chatRequest(), env(), { fetchImpl: hangThen(calls, 9), timeoutMs: 80, firstWaitMs: 20 });
  assert.equal(r.status, 504);
  assert.equal(calls.length, 2);
});

test("a call that does not stream is never cut at the first wait", async () => {
  const calls = [];
  const r = await handleChat(chatRequest({ stream: false }), env(), { fetchImpl: hangThen(calls, 9), timeoutMs: 60, firstWaitMs: 20 });
  assert.equal(r.status, 504);
  assert.equal(calls.length, 1);
});

test("a retried call counts once against the limits", async () => {
  const e = env({ LLM_IP_10MIN: "1" });
  const now = () => Date.UTC(2026, 11, 21, 10);
  assert.equal((await handleChat(chatRequest(), e, { fetchImpl: hangThen([], 1), timeoutMs: 1000, firstWaitMs: 20, now })).status, 200);
  assert.equal(await said(await handleChat(chatRequest(), e, { fetchImpl: upstreamOk(), now })), BUSY);
});

test("LLM_THINKING off turns the model's hidden reasoning off, unless the caller set it", async () => {
  const calls = [];
  await handleChat(chatRequest(), env({ LLM_THINKING: "off" }), { fetchImpl: upstreamOk(calls) });
  await handleChat(chatRequest({ chat_template_kwargs: { enable_thinking: true } }), env({ LLM_THINKING: "off" }), { fetchImpl: upstreamOk(calls) });
  await handleChat(chatRequest(), env(), { fetchImpl: upstreamOk(calls) });
  assert.deepEqual(calls[0].body.chat_template_kwargs, { enable_thinking: false });
  assert.deepEqual(calls[1].body.chat_template_kwargs, { enable_thinking: true });
  assert.equal(calls[2].body.chat_template_kwargs, undefined);
});

// 21 Dec 2026: a reply cut off mid-answer ("Labor cost: ₹5") looked complete in the chat.
const sse = (...events) => events.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join("");
const chunk = (content, finish = null) => ({ choices: [{ index: 0, delta: { content }, finish_reason: finish }] });
const FULL = sse(chunk("Labor cost: ₹549."), chunk("", "stop"), "[DONE]");
const AT_LIMIT = sse(chunk("Labor cost: ₹5"), chunk("", "length"), "[DONE]");
const ENDED_EARLY = sse(chunk("Labor cost: ₹5"));
const answers = (calls, ...bodies) => async (url, init) => {
  calls.push(JSON.parse(init.body));
  return new Response(bodies[Math.min(calls.length, bodies.length) - 1], { status: 200, headers: { "content-type": "text/event-stream" } });
};

test("a reply cut at the token limit is tried once more, and the full reply is sent", async () => {
  const calls = [];
  const r = await handleChat(chatRequest(), env(), { fetchImpl: answers(calls, AT_LIMIT, FULL) });
  assert.equal(calls.length, 2);
  assert.equal(await r.text(), FULL);
});

test("a stream that ends without its end marker is tried once more", async () => {
  const calls = [];
  const r = await handleChat(chatRequest(), env(), { fetchImpl: answers(calls, ENDED_EARLY, FULL) });
  assert.equal(calls.length, 2);
  assert.equal(await r.text(), FULL);
});

test("cut off twice → the chat is told plainly, and the half answer is never shown", async () => {
  const calls = [];
  const text = await said(await handleChat(chatRequest(), env(), { fetchImpl: answers(calls, AT_LIMIT, AT_LIMIT, FULL) }));
  assert.equal(calls.length, 2);
  assert.equal(text, "The free demo AI's answer was cut off before the end. Please ask again.");
});

test("a stream that goes quiet mid-answer is dropped after the wait and tried once more", async () => {
  const calls = [];
  const quiet = (url, init) => {
    calls.push(1);
    if (calls.length > 1) return new Response(FULL, { status: 200, headers: { "content-type": "text/event-stream" } });
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(sse(chunk("Labor cost: ₹5")))); init.signal.addEventListener("abort", () => c.error(new DOMException("aborted", "AbortError"))); } });
    return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  const r = await handleChat(chatRequest(), env(), { fetchImpl: quiet, firstWaitMs: 20, timeoutMs: 1000 });
  assert.equal(calls.length, 2);
  assert.equal(await r.text(), FULL);
});

test("a cut-off reply is not retried once the overall limit has passed", async () => {
  const calls = [];
  let t = 0;
  const slow = async (url, init) => { calls.push(1); t += 60000; return new Response(AT_LIMIT, { status: 200, headers: { "content-type": "text/event-stream" } }); };
  const text = await said(await handleChat(chatRequest(), env(), { fetchImpl: slow, now: () => t }));
  assert.equal(calls.length, 1);
  assert.match(text, /cut off before the end/);
});
