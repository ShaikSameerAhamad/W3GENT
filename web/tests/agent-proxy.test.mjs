// Differentiator 7: the site's public addresses for other agents forward to the Worker with the
// backend key and the caller's IP, and never a cookie or anything else of the caller's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { proxyAgent } from "../src/server/agent-proxy.js";

const env = { BACKEND_URL: "https://api.example", BACKEND_AUTH: "k" };
const forward = async (what, init = {}, url = "https://w3gent.vercel.app/x", upstream = () => new Response("{}", { headers: { "content-type": "application/json", "access-control-allow-origin": "*", "set-cookie": "a=b" } })) => {
  let sent;
  const r = await proxyAgent(new Request(url, init), what, { env, fetchImpl: async (u, i) => ((sent = { url: String(u), init: i }), upstream()) });
  return { r, sent, text: await r.text() };
};

test("only the protocol headers (and, for /mcp, Authorization) travel; never a cookie or workspace", async () => {
  const headers = { cookie: "w3g_ws=secret", authorization: "Bearer x", "x-forwarded-for": "203.0.113.9, 10.0.0.1", "content-type": "application/json", accept: "application/json", origin: "https://agent.example", "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list", "mcp-name": "x", "a2a-version": "1.0", "x-workspace-secret": "s", "x-demo-auth": "forged" };
  const { r, sent } = await forward("mcp", { method: "POST", headers, body: "{}" });
  assert.equal(sent.url, "https://api.example/public/agent/mcp");
  assert.deepEqual(sent.init.headers, { "x-demo-auth": "k", "x-client-ip": "203.0.113.9", "content-type": "application/json", accept: "application/json", origin: "https://agent.example", "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list", "mcp-name": "x", "a2a-version": "1.0", authorization: "Bearer x" });
  assert.equal(sent.init.body, "{}");
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.equal(r.headers.get("set-cookie"), null);
});

test("the query is kept for the check and the badge; other methods pass through without a body", async () => {
  const { sent } = await forward("badge", {}, "https://w3gent.vercel.app/badge.svg?site=https%3A%2F%2Fa.example", () => new Response("<svg/>", { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600" } }));
  assert.equal(sent.url, "https://api.example/public/agent/badge?site=https%3A%2F%2Fa.example");
  const pre = await forward("a2a", { method: "OPTIONS" }, "https://w3gent.vercel.app/a2a", () => new Response(null, { status: 204 }));
  assert.equal(pre.r.status, 204);
  assert.equal(pre.sent.init.body, undefined);
  const get = await forward("mcp", {}, "https://w3gent.vercel.app/mcp", () => new Response("{}", { status: 405, headers: { allow: "POST, OPTIONS" } }));
  assert.deepEqual([get.r.status, get.r.headers.get("allow")], [405, "POST, OPTIONS"]);
});

test("an oversized body and an unreachable backend answer plainly", async () => {
  const big = await forward("mcp", { method: "POST", body: "x".repeat(16385) });
  assert.equal(big.r.status, 413);
  assert.equal(big.sent, undefined);
  const down = await forward("check", {}, "https://w3gent.vercel.app/api/v1/check", () => { throw Error("down"); });
  assert.equal(down.r.status, 503);
  assert.equal(down.r.headers.get("access-control-allow-origin"), "*");
  assert.equal((await proxyAgent(new Request("https://w3gent.vercel.app/mcp"), "mcp", { env: {} })).status, 503);
});

test("each public address has its route, outside the page middleware", () => {
  for (const [file, what, methods] of [
    ["mcp", "mcp", ["GET", "POST", "DELETE", "OPTIONS"]],
    ["a2a", "a2a", ["GET", "POST", "OPTIONS"]],
    [".well-known/agent-card.json", "card", ["GET"]],
    ["api/v1/check", "check", ["GET"]],
    ["badge.svg", "badge", ["GET"]],
  ]) {
    const path = new URL(`../src/app/${file}/route.ts`, import.meta.url);
    assert.ok(existsSync(path), file);
    const src = readFileSync(path, "utf8");
    assert.ok(src.includes(`"${what}"`), file);
    for (const m of methods) assert.match(src, new RegExp(`\\b${m}\\b`), `${file} ${m}`);
  }
  const middleware = readFileSync(new URL("../src/middleware.ts", import.meta.url), "utf8");
  for (const skip of ["mcp$", "a2a$", "badge\\\\.svg"]) assert.ok(middleware.includes(skip), skip);
});
