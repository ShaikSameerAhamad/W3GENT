import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyLlm } from "../src/server/llm-proxy.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const BODY = JSON.stringify({ model: "m", stream: true, messages: [{ role: "user", content: "hi" }] });

function chat(headers = {}, body = BODY) {
  return new Request(ORIGIN + "/api/llm/v1/chat/completions", {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body,
  });
}

const sse = "data: {\"x\":1}\n\ndata: [DONE]\n\n";
function upstream(record) {
  return async (url, init) => {
    record?.push({ url: String(url), init });
    return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
}

test("POST from another origin is 403", async () => {
  const calls = [];
  const r = await proxyLlm(chat({ origin: "https://evil.example" }), "chat/completions", { env: ENV, fetchImpl: upstream(calls) });
  assert.equal(r.status, 403);
  assert.equal(calls.length, 0);
});

test("non-JSON is 415", async () => {
  const r = await proxyLlm(chat({ "content-type": "text/plain" }), "chat/completions", { env: ENV, fetchImpl: upstream() });
  assert.equal(r.status, 415);
});

test("stream passes through", async () => {
  const calls = [];
  const r = await proxyLlm(chat(), "chat/completions", { env: ENV, fetchImpl: upstream(calls) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "text/event-stream");
  assert.equal(await r.text(), sse);
  assert.equal(calls[0].url, "https://backend.test/llm/v1/chat/completions");
  assert.equal(calls[0].init.headers["x-demo-auth"], ENV.BACKEND_AUTH);
});

test("deadline gives 504 before headers", async () => {
  const never = () => new Promise(() => {});
  const r = await proxyLlm(chat(), "chat/completions", { env: ENV, fetchImpl: never, deadlineMs: 50 });
  assert.equal(r.status, 504);
  assert.match((await r.json()).reason, /took too long/);
});

test("client IP is forwarded", async () => {
  const calls = [];
  const r = await proxyLlm(chat({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }), "chat/completions", { env: ENV, fetchImpl: upstream(calls) });
  await r.text();
  assert.equal(calls[0].init.headers["x-client-ip"], "203.0.113.5");
});
