// Differentiator 7: W3GENT's MCP server, stateless Streamable HTTP, current and 2025 clients.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "../src/mcp.js";
import { env, ctx, fakeWeb, restoreFetch } from "./agent-helpers.mjs";

afterEach(restoreFetch);

const send = async (body, headers = {}, method = "POST", e = env()) => {
  const res = await handleMcp(new Request("https://worker.test/public/agent/mcp", { method, headers, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) }), ctx(e));
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
};
const rpc = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });

const V = "2026-07-28";
const meta = (v = V) => ({ "io.modelcontextprotocol/protocolVersion": v, "io.modelcontextprotocol/clientCapabilities": {} });
const modern = (method, params = {}, extra = {}) =>
  send(rpc(method, { ...params, _meta: meta() }), { "mcp-protocol-version": V, "mcp-method": method, ...(params.name ? { "mcp-name": params.name } : {}), ...extra });

test("a 2025 client initializes, gets no session, and lists the four tools", async () => {
  const init = await send(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }), { "mcp-protocol-version": "2025-06-18" });
  assert.equal(init.status, 200);
  assert.equal(init.json.result.protocolVersion, "2025-06-18");
  assert.deepEqual(init.json.result.capabilities, { tools: {} });
  assert.equal(init.json.result.serverInfo.name, "w3gent");
  assert.match(init.json.result.instructions, /creates nothing/);
  assert.equal(init.headers.get("mcp-session-id"), null);
  const note = await send({ jsonrpc: "2.0", method: "notifications/initialized" }, { "mcp-protocol-version": "2025-06-18" });
  assert.deepEqual([note.status, note.json], [202, null]);
  const list = await send(rpc("tools/list"), { "mcp-protocol-version": "2025-11-25" });
  assert.deepEqual(list.json.result.tools.map((t) => t.name), ["search_sites", "check_site", "list_watchable", "start_watch", "list_events", "poll_events", "subscribe_webhook", "unsubscribe_webhook"]);
  assert.equal(list.json.result.resultType, undefined);
  assert.deepEqual((await send(rpc("ping"))).json.result, {});
});

test("an unknown initialize version gets our newest 2025 one; an unknown header version is 400", async () => {
  const init = await send(rpc("initialize", { protocolVersion: "1999-01-01" }));
  assert.equal(init.json.result.protocolVersion, "2025-11-25");
  const bad = await send(rpc("tools/list"), { "mcp-protocol-version": "1999-01-01" });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, -32022);
  assert.ok(bad.json.error.data.supported.includes(V));
});

test("a tool call answers with text and structured content; a refusal is isError", async () => {
  fakeWeb();
  const ok = await send(rpc("tools/call", { name: "search_sites", arguments: { text: "pizza" } }));
  assert.equal(ok.json.result.isError, false);
  assert.equal(ok.json.result.structuredContent.sites[0].name, "Pizza Place");
  assert.deepEqual(JSON.parse(ok.json.result.content[0].text), ok.json.result.structuredContent);
  const no = await send(rpc("tools/call", { name: "check_site", arguments: { site: "https://10.0.0.1" } }));
  assert.equal(no.json.result.isError, true);
  assert.equal(no.json.result.structuredContent.reason, "invalid_site");
  const unknown = await send(rpc("tools/call", { name: "nope", arguments: {} }));
  assert.equal(unknown.json.error.code, -32602);
});

test("a current client discovers and calls with matching headers", async () => {
  fakeWeb();
  const d = await modern("server/discover");
  assert.equal(d.status, 200);
  const r = d.json.result;
  assert.equal(r.resultType, "complete");
  assert.deepEqual(r.supportedVersions, [V, "2025-11-25", "2025-06-18"]);
  assert.ok(Number.isInteger(r.ttlMs) && r.cacheScope === "public");
  assert.equal(r._meta["io.modelcontextprotocol/serverInfo"].name, "w3gent");
  const list = (await modern("tools/list")).json.result;
  assert.equal(list.resultType, "complete");
  assert.equal(list.cacheScope, "public");
  const call = (await modern("tools/call", { name: "search_sites", arguments: {} })).json.result;
  assert.equal(call.resultType, "complete");
  assert.equal(call.isError, false);
  const encoded = await modern("tools/call", { name: "search_sites", arguments: {} }, { "mcp-name": `=?base64?${btoa("search_sites")}?=` });
  assert.equal(encoded.status, 200);
});

test("current-version mistakes get the specified codes", async () => {
  const code = async (r) => [(await r).status, (await r).json.error.code];
  assert.deepEqual(await code(send(rpc("tools/list", { _meta: meta() }), { "mcp-protocol-version": V })), [400, -32020]);
  assert.deepEqual(await code(modern("tools/list", {}, { "mcp-method": "tools/call" })), [400, -32020]);
  assert.deepEqual(await code(modern("tools/call", { name: "search_sites" }, { "mcp-name": "check_site" })), [400, -32020]);
  assert.deepEqual(await code(modern("tools/list", {}, { "mcp-protocol-version": "2025-11-25" })), [400, -32020]);
  assert.deepEqual(await code(send(rpc("tools/list"), { "mcp-protocol-version": V, "mcp-method": "tools/list" })), [400, -32602]);
  assert.deepEqual(await code(send(rpc("tools/list", { _meta: meta("2030-01-01") }), { "mcp-protocol-version": "2030-01-01", "mcp-method": "tools/list" })), [400, -32022]);
  assert.deepEqual(await code(modern("initialize")), [404, -32601]);
  assert.deepEqual(await code(modern("resources/list")), [404, -32601]);
});

test("transport refusals: methods, origins, bodies, batches and size", async () => {
  for (const method of ["GET", "DELETE", "PUT"]) {
    const r = await send(undefined, {}, method);
    assert.equal(r.status, 405, method);
    assert.equal(r.headers.get("allow"), "POST, OPTIONS");
  }
  const pre = await send(undefined, { origin: "https://agent.example" }, "OPTIONS");
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), "*");
  assert.match(pre.headers.get("access-control-allow-headers"), /mcp-protocol-version/i);
  assert.equal((await send(rpc("ping"), { origin: "https://agent.example" })).headers.get("access-control-allow-origin"), "*");
  for (const origin of ["null", "file://x", "https://a.example/path", "nonsense"]) assert.equal((await send(rpc("ping"), { origin })).status, 403, origin);
  assert.deepEqual([(await send("{no")).status, (await send("{no")).json.error.code], [400, -32700]);
  for (const body of [[rpc("ping")], { id: 1 }, { jsonrpc: "2.0", id: {}, method: "ping" }, 5]) {
    const r = await send(body);
    assert.deepEqual([r.status, r.json.error.code], [400, -32600], JSON.stringify(body));
  }
  assert.equal((await send(rpc("ping", { pad: "x".repeat(17000) }))).status, 413);
  assert.equal((await send(rpc("resources/list"))).json.error.code, -32601);
});

test("a tool that breaks answers an error, not details", async () => {
  const e = env();
  e.DB = { prepare: () => { throw Error("secret detail"); } };
  const r = await send(rpc("tools/call", { name: "search_sites", arguments: {} }), {}, "POST", e);
  assert.equal(r.json.error.code, -32603);
  assert.equal(JSON.stringify(r.json).includes("secret"), false);
});
