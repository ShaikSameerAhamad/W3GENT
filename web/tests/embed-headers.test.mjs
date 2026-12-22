import { test } from "node:test";
import assert from "node:assert/strict";
import { embedCsp, fetchEmbedView, encodeView, decodeView } from "../src/server/embed-headers.js";

const SELF = "https://w3gent.vercel.app";
const PROVIDER = { name: "VoltParts", origin: "https://voltparts-agentic.vercel.app", networkUrl: "https://voltparts-agentic.vercel.app/parts_supply" };
const view = (frameAncestors, over = {}) => ({ status: "active", provider: PROVIDER, frameAncestors, ...over });
const directive = (csp, name) => (csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) || "").split(" ").slice(1);
const TOKEN = "T".repeat(43);

test("frame-ancestors lists exact hosts and self", () => {
  const csp = embedCsp("n1", view(["https://host.test", SELF]), { selfOrigin: SELF });
  assert.deepEqual(directive(csp, "frame-ancestors"), ["https://host.test", "'self'"]);
  assert.ok(csp.includes("'nonce-n1'"));
});

test('"*" becomes https:', () => {
  assert.deepEqual(directive(embedCsp("n", view("*"), { selfOrigin: SELF }), "frame-ancestors"), ["https:"]);
  assert.deepEqual(directive(embedCsp("n", view("*"), { selfOrigin: "http://localhost:3100", localHost: true }), "frame-ancestors"), ["https:", "http://127.0.0.1:*", "http://localhost:*"]);
});

test("no view is 'none'", () => {
  for (const v of [null, { status: "not_found" }, { status: "unavailable" }, view([])]) {
    assert.deepEqual(directive(embedCsp("n", v, { selfOrigin: SELF }), "frame-ancestors"), ["'none'"], JSON.stringify(v));
  }
});

test("connect-src and frame-src name only the provider", () => {
  const csp = embedCsp("n", view("*"), { selfOrigin: SELF });
  assert.deepEqual(directive(csp, "connect-src"), ["'self'", PROVIDER.origin]);
  assert.deepEqual(directive(csp, "frame-src"), [PROVIDER.origin]);
  const none = embedCsp("n", null, { selfOrigin: SELF });
  assert.deepEqual(directive(none, "connect-src"), ["'self'"]);
  assert.deepEqual(directive(none, "frame-src"), ["'none'"]);
  assert.ok(!csp.includes("https://api.otari.ai"), "no routers: the embed runs no model");
});

test("a backend timeout is unavailable", async () => {
  const env = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "k" };
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("t", "TimeoutError"))));
  assert.deepEqual(await fetchEmbedView(TOKEN, { env, fetchImpl: hang, timeoutMs: 30 }), { status: "unavailable" });
  assert.deepEqual(await fetchEmbedView(TOKEN, { env: {}, fetchImpl: hang }), { status: "unavailable" });
  assert.deepEqual(await fetchEmbedView(TOKEN, { env, fetchImpl: async () => new Response("{}", { status: 500 }) }), { status: "unavailable" });
  assert.deepEqual(await fetchEmbedView(TOKEN, { env, fetchImpl: async () => new Response('{"ok":false,"reason":"share_not_found"}', { status: 404 }) }), { status: "not_found" });
  let called = false;
  assert.deepEqual(await fetchEmbedView("bad token", { env, fetchImpl: async () => ((called = true), new Response("{}")) }), { status: "not_found" });
  assert.equal(called, false);
  const calls = [];
  const v = await fetchEmbedView(TOKEN, { env, fetchImpl: async (url, init) => (calls.push({ url: String(url), init }), Response.json({ ok: true, embed: view("*") })) });
  assert.equal(v.status, "active");
  assert.equal(calls[0].url, "https://backend.test/embeds/" + TOKEN);
  assert.equal(calls[0].init.headers["x-demo-auth"], "k");
});

test("the view travels in a header only when small enough", () => {
  const v = view("*", { capability: { actionName: "a", inputSchema: {} }, args: { sku: "x" } });
  assert.deepEqual(decodeView(encodeView(v)), v);
  assert.equal(encodeView(view("*", { args: { big: "x".repeat(20000) } })), null);
  assert.equal(decodeView("%%%"), null);
  assert.equal(decodeView(null), null);
});

test("a widget's embed may talk to and frame both of its sites", async () => {
  const { embedCsp } = await import("../src/server/embed-headers.js");
  const csp = embedCsp("n0nce", { kind: "widget", status: "active", providers: ["https://a.example", "https://b.example"], frameAncestors: "*" });
  const dir = (name) => csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(name + " ")) ?? "";
  for (const o of ["https://a.example", "https://b.example"]) {
    assert.ok(dir("connect-src").includes(o), "connect " + o);
    assert.ok(dir("frame-src").includes(o), "frame " + o);
  }
});
