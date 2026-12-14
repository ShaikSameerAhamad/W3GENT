// The sample webhook receiver for W3GENT Events: it checks W3GENT's Standard Webhooks signature,
// answers the challenge, keeps deliveries for its page, and subscribes with its own API key.
import { test } from "node:test";
import assert from "node:assert/strict";
import receiver from "../examples/events-webhook-receiver/src/index.js";
import { standardSignature } from "../worker/src/events-webhooks.js";

const SECRET = "whsec_" + Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
const ORIGIN = "https://hook.example";
const NAME = "w3gent.voltparts-agentic.vercel.app.get_part_availability";

function kv() {
  const m = new Map();
  return { m, put: async (k, v) => void m.set(k, v), get: async (k) => m.get(k) ?? null, list: async ({ prefix }) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })) }) };
}
const env = (over = {}) => ({ WEBHOOK_SECRET: SECRET, W3GENT_API_KEY: "w3k_test", EVENT_NAME: NAME, W3GENT_MCP: "https://w3gent.example/mcp", HOOKS: kv(), ...over });
async function signed(e, body, { id = "msg_1", ts = Math.floor(Date.now() / 1000), secret = SECRET } = {}) {
  const text = JSON.stringify(body);
  const headers = { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": String(ts), "webhook-signature": await standardSignature(secret, id, ts, text) };
  return receiver.fetch(new Request(ORIGIN + "/hook", { method: "POST", headers, body: text }), e);
}
const change = { eventId: "fev_1", name: NAME, timestamp: "2026-12-14T08:00:00.000Z", data: { kind: "item.changed", item: "BAT-PXL7A-01", fields: { stock: 5 }, previous: { stock: 0 } }, cursor: "c" };

test("answers W3GENT's signed challenge with the same value", async () => {
  const r = await signed(env(), { type: "verification", challenge: "abc123" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { challenge: "abc123" });
});

test("keeps a signed change and shows it on its page", async () => {
  const e = env();
  assert.equal((await signed(e, change)).status, 204);
  const page = await (await receiver.fetch(new Request(ORIGIN + "/"), e)).text();
  assert.match(page, /BAT-PXL7A-01/);
  assert.match(page, /0 → 5|0 &rarr; 5/);
  assert.match(page, /signature checked/);
});

test("refuses a wrong secret, an old timestamp or a missing signature, and keeps nothing", async () => {
  const e = env();
  const other = "whsec_" + Buffer.from("ffffffffffffffffffffffffffffffff").toString("base64");
  assert.equal((await signed(e, change, { secret: other })).status, 401);
  assert.equal((await signed(e, change, { ts: Math.floor(Date.now() / 1000) - 600 })).status, 401);
  assert.equal((await receiver.fetch(new Request(ORIGIN + "/hook", { method: "POST", body: JSON.stringify(change) }), e)).status, 401);
  assert.equal(e.HOOKS.m.size, 0);
});

test("the same delivery sent twice is kept once", async () => {
  const e = env();
  await signed(e, change, { id: "fev_1" });
  await signed(e, change, { id: "fev_1" });
  assert.equal(e.HOOKS.m.size, 1);
});

test("subscribe asks W3GENT with its own key, its own address and secret, and never shows them", async () => {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => (sent.push({ url: String(url), init }), new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { ok: true, id: "sub_aaaaaaaaaaaa", renewBefore: "2027-01-13T00:00:00.000Z" } } })));
  try {
    const r = await receiver.fetch(new Request(ORIGIN + "/subscribe", { method: "POST" }), env());
    const text = await r.text();
    assert.equal(r.status, 200);
    assert.match(text, /sub_aaaaaaaaaaaa/);
    assert.equal(text.includes("w3k_test") || text.includes(SECRET), false);
    assert.equal(sent[0].url, "https://w3gent.example/mcp");
    assert.equal(sent[0].init.headers.authorization, "Bearer w3k_test");
    const body = JSON.parse(sent[0].init.body);
    assert.equal(body.params.name, "subscribe_webhook");
    assert.deepEqual(body.params.arguments, { name: NAME, url: ORIGIN + "/hook", secret: SECRET });
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal((await receiver.fetch(new Request(ORIGIN + "/subscribe"), env())).status, 405);
});

test("subscribe gives W3GENT the public address when one is set (a pass-through in front of the receiver)", async () => {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => (sent.push(JSON.parse(init.body)), new Response(JSON.stringify({ result: { structuredContent: { ok: true } } })));
  try {
    await receiver.fetch(new Request(ORIGIN + "/subscribe", { method: "POST" }), env({ HOOK_URL: "https://hooks.example/api/hook" }));
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(sent[0].params.arguments.url, "https://hooks.example/api/hook");
});

test("the Vercel pass-through forwards W3GENT's signed request untouched and returns the receiver's answer", async () => {
  const { default: pass } = await import("../examples/events-webhook-receiver/vercel/api/hook.js");
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => (seen.push({ url: String(url), init }), new Response('{"challenge":"x"}', { status: 200, headers: { "content-type": "application/json" } }));
  try {
    process.env.RECEIVER_URL = "https://receiver.example/hook";
    const headers = { "content-type": "application/json", "webhook-id": "a", "webhook-timestamp": "1", "webhook-signature": "v1,zz" };
    const r = await pass(new Request("https://hooks.example/api/hook", { method: "POST", headers, body: '{"type":"verification","challenge":"x"}' }));
    assert.equal(r.status, 200);
    assert.equal(await r.text(), '{"challenge":"x"}');
    assert.equal(seen[0].url, "https://receiver.example/hook");
    assert.equal(seen[0].init.body, '{"type":"verification","challenge":"x"}');
    for (const h of ["webhook-id", "webhook-timestamp", "webhook-signature"]) assert.equal(seen[0].init.headers[h], headers[h]);
    assert.equal((await pass(new Request("https://hooks.example/api/hook"))).status, 405);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.RECEIVER_URL;
  }
});
