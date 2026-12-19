import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import llm, { createLlmHandler } from "../shared/api/llm.js";
import admin from "../shared/api/admin.js";
import index from "../voltparts/api/index.js";
import { fakeReq, FakeRes, stubFetch, streamOf } from "./fake-http.mjs";

const SITE = "https://voltparts-agentic.vercel.app";
let stub;
beforeEach(() => {
  process.env.BACKEND_URL = "https://backend.test";
  process.env.BACKEND_AUTH = "backend-auth-for-tests";
});
afterEach(() => stub?.restore());

const chatBody = { model: "nvidia/nemotron-3.5-super-vl-120b-a12b", stream: true, messages: [{ role: "user", content: "hi" }] };
const post = (handler, query, body, headers = {}) => {
  const res = new FakeRes();
  return handler(fakeReq({ method: "POST", query, body, headers: { origin: SITE, "content-type": "application/json", ...headers } }), res).then(() => res);
};

test("llm POST from a foreign Origin → 403, backend not called", async () => {
  stub = stubFetch(() => new Response("{}"));
  const res = await post(llm, { path: "chat/completions" }, chatBody, { origin: "https://evil.example" });
  assert.equal(res.statusCode, 403);
  assert.equal(stub.calls.length, 0);
});

test("llm POST body over 256 KB → 413, backend not called", async () => {
  stub = stubFetch(() => new Response("{}"));
  const big = { ...chatBody, messages: [{ role: "user", content: "x".repeat(300 * 1024) }] };
  const res = await post(llm, { path: "chat/completions" }, big);
  assert.equal(res.statusCode, 413);
  assert.equal(stub.calls.length, 0);
});

test("llm POST forwards x-demo-auth and x-client-ip and streams 3 chunks in order", async () => {
  stub = stubFetch(() => new Response(streamOf(["data: a\n\n", "data: b\n\n", "data: [DONE]\n\n"]), { headers: { "content-type": "text/event-stream" } }));
  const res = await post(llm, { path: "chat/completions" }, chatBody, { "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
  assert.equal(stub.calls[0].url, "https://backend.test/llm/v1/chat/completions");
  assert.equal(stub.calls[0].init.headers["x-demo-auth"], "backend-auth-for-tests");
  assert.equal(stub.calls[0].init.headers["x-client-ip"], "203.0.113.5");
  assert.deepEqual(JSON.parse(stub.calls[0].init.body), chatBody);
  assert.equal(res.statusCode, 200);
  assert.equal(res.getHeader("content-type"), "text/event-stream");
  assert.equal(res.getHeader("x-accel-buffering"), "no");
  assert.deepEqual(res.chunks.map(String), ["data: a\n\n", "data: b\n\n", "data: [DONE]\n\n"]);
  assert.ok(res.writableEnded);
});

test("llm stream broken by the backend destroys the response, so the chat shows an error", async () => {
  stub = stubFetch(() => new Response(streamOf(["data: a\n\n", "data: b\n\n"], { failAfter: 1 }), { headers: { "content-type": "text/event-stream" } }));
  const res = await post(llm, { path: "chat/completions" }, chatBody);
  assert.deepEqual(res.chunks.map(String), ["data: a\n\n"]);
  assert.equal(res.destroyed, true, "a cut-off stream must not end cleanly");
  assert.equal(res.writableEnded, false);
});

test("llm stream that stalls past the deadline is destroyed", async () => {
  const stalled = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("data: a\n\n")); } });
  stub = stubFetch(() => new Response(stalled, { headers: { "content-type": "text/event-stream" } }));
  const res = await post(createLlmHandler({ deadlineMs: 30 }), { path: "chat/completions" }, chatBody);
  assert.equal(res.destroyed, true);
  assert.equal(res.writableEnded, false);
});

test("llm passes backend errors through with their status", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ error: { message: "busy" } }), { status: 429, headers: { "content-type": "application/json" } }));
  const res = await post(llm, { path: "chat/completions" }, chatBody);
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.error.message, "busy");
});

test("llm GET models works without Origin", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ object: "list", data: [] }), { headers: { "content-type": "application/json" } }));
  const res = new FakeRes();
  await llm(fakeReq({ method: "GET", query: { path: "models" } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(stub.calls[0].url, "https://backend.test/llm/v1/models");
});

test("llm unknown path → 404", async () => {
  stub = stubFetch(() => new Response("{}"));
  const res = new FakeRes();
  await llm(fakeReq({ method: "GET", query: { path: "../admin/login" } }), res);
  assert.equal(res.statusCode, 404);
  assert.equal(stub.calls.length, 0);
});

test("admin session sets the HttpOnly cookie and the response body has no token", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ ok: true, token: "tok.sig", expiresAt: 123 }), { headers: { "content-type": "application/json" } }));
  const res = await post(admin, { route: "session" }, { password: "pw" }, { "x-forwarded-for": "203.0.113.5" });
  assert.equal(stub.calls[0].url, "https://backend.test/admin/login");
  assert.equal(stub.calls[0].init.headers["x-client-ip"], "203.0.113.5");
  assert.equal(res.getHeader("set-cookie"), "w3_admin=tok.sig; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=7200");
  assert.deepEqual(res.body, { ok: true, expiresAt: 123 });
  assert.ok(!res.text.includes("tok.sig"));
});

test("admin session with a wrong password passes the refusal through and sets no cookie", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ ok: false, reason: "Wrong password." }), { status: 401, headers: { "content-type": "application/json" } }));
  const res = await post(admin, { route: "session" }, { password: "nope" });
  assert.equal(res.statusCode, 401);
  assert.equal(res.getHeader("set-cookie"), undefined);
});

test("admin GET inventory without cookie → 401, backend not called", async () => {
  stub = stubFetch(() => new Response("{}"));
  const res = new FakeRes();
  await admin(fakeReq({ method: "GET", query: { route: "inventory" } }), res);
  assert.equal(res.statusCode, 401);
  assert.equal(stub.calls.length, 0);
});

test("admin GET inventory with cookie forwards x-admin-token", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ ok: true, parts: [] }), { headers: { "content-type": "application/json" } }));
  const res = new FakeRes();
  await admin(fakeReq({ method: "GET", query: { route: "inventory" }, headers: { cookie: "other=1; w3_admin=tok.sig" } }), res);
  assert.equal(stub.calls[0].url, "https://backend.test/admin/inventory");
  assert.equal(stub.calls[0].init.headers["x-admin-token"], "tok.sig");
  assert.equal(res.body.ok, true);
});

test("admin POST stock with cookie but foreign Origin → 403", async () => {
  stub = stubFetch(() => new Response("{}"));
  const res = await post(admin, { route: "stock" }, { sku: "X", stock: 1, expectedRevision: 1 }, { origin: "https://evil.example", cookie: "w3_admin=tok.sig" });
  assert.equal(res.statusCode, 403);
  assert.equal(stub.calls.length, 0);
});

test("admin unknown route → 404", async () => {
  stub = stubFetch(() => new Response("{}"));
  const res = new FakeRes();
  await admin(fakeReq({ method: "GET", query: { route: "login" }, headers: { cookie: "w3_admin=tok.sig" } }), res);
  assert.equal(res.statusCode, 404);
});

test("admin DELETE session clears the cookie", async () => {
  const res = new FakeRes();
  await admin(fakeReq({ method: "DELETE", query: { route: "session" }, headers: { origin: SITE } }), res);
  assert.equal(res.getHeader("set-cookie"), "w3_admin=; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=0");
  assert.equal(res.body.ok, true);
});

test("existing api/index.js routes unchanged", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ ok: true, parts: [] })));
  const res = new FakeRes();
  await index(fakeReq({ method: "GET", query: { route: "catalog" } }), res);
  assert.equal(stub.calls[0].url, "https://backend.test/api/catalog");
  const cross = await post(index, { route: "reservations" }, { sku: "X" }, { origin: "https://evil.example" });
  assert.equal(cross.statusCode, 403);
});

test("shop owner (demo): a same-origin stock change reaches the backend with the visitor's IP", async () => {
  stub = stubFetch(() => new Response(JSON.stringify({ ok: true, sku: "BAT-1", stock: 3 })));
  const res = await post(index, { route: "demo-owner/stock" }, { sku: "BAT-1", stock: 3 }, { "x-forwarded-for": "203.0.113.5" });
  assert.equal(res.statusCode, 200);
  assert.equal(stub.calls[0].url, "https://backend.test/api/demo-owner/stock");
  assert.equal(stub.calls[0].init.headers["x-client-ip"], "203.0.113.5");
  assert.deepEqual(JSON.parse(stub.calls[0].init.body), { sku: "BAT-1", stock: 3 });
  const cross = await post(index, { route: "demo-owner/stock" }, { sku: "BAT-1", stock: 3 }, { origin: "https://evil.example" });
  assert.equal(cross.statusCode, 403);
  assert.equal(stub.calls.length, 1);
});

// Vercel parses req.body on first read and throws on broken JSON: that's the sender's mistake, not an outage.
test("a write with broken JSON → 400 on both sites, backend not called", async () => {
  const { default: mendwell } = await import("../mendwell/api/index.js");
  for (const [handler, host, route] of [[index, "voltparts-agentic.vercel.app", "demo-owner/stock"], [mendwell, "mendwell-agentic.vercel.app", "appointments"]]) {
    const req = { method: "POST", query: { route }, headers: { origin: "https://" + host, host, "content-type": "application/json" }, get body() { throw new Error("Invalid JSON"); } };
    const res = new FakeRes();
    await handler(req, res);
    assert.equal(res.statusCode, 400, host);
  }
});
