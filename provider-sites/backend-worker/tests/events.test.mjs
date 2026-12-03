// Differentiator 3: Mendwell hears that a watch it started on W3GENT fired.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { callWorker, voltEnv, mendEnv } from "./helpers.mjs";

const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const other = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const RAW = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64");
const REF = "cbr_" + "r".repeat(43);
const canon = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])));
const event = (over = {}) => ({ type: "w3gent.watch.matched", id: "wev_0123456789ab", ref: REF, sentAt: new Date().toISOString(), provider: "https://voltparts-agentic.vercel.app", actionName: "get_part_availability", item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, observed: 3, followupAction: "reserve_part", ...over });
const sign = async (body, key = pair.privateKey) => Buffer.from(await crypto.subtle.sign({ name: "Ed25519" }, key, new TextEncoder().encode(canon(body)))).toString("base64");
const env = () => mendEnv({ W3GENT_EVENTS_KEY: RAW });
const send = async (e, body, signature) => callWorker(worker, e, "POST", "/api/w3gent/events", { body, headers: { "w3gent-signature": signature ?? (await sign(body)) } });
const list = async (e, ref = REF) => (await callWorker(worker, e, "GET", "/api/w3gent/events?ref=" + ref)).json;

test("a signed event is stored once, and a replay changes nothing", async () => {
  const e = env();
  const body = event();
  assert.equal((await send(e, body)).status, 204);
  assert.equal((await send(e, body)).status, 204);
  const r = await list(e);
  assert.deepEqual(r.events, [{ id: body.id, provider: body.provider, item: body.item, field: "stock", observed: 3, followupAction: "reserve_part", sentAt: body.sentAt }]);
});

test("altered, unsigned, other-key, old or malformed events are refused", async () => {
  const e = env();
  const body = event();
  assert.equal((await send(e, { ...body, observed: 999 }, await sign(body))).status, 401);
  assert.equal((await send(e, body, "")).status, 401);
  assert.equal((await send(e, body, await sign(body, other.privateKey))).status, 401);
  assert.equal((await send(e, event({ sentAt: new Date(Date.now() - 25 * 3600000).toISOString() }))).status, 400);
  assert.equal((await send(e, event({ ref: "nope" }))).status, 400);
  assert.equal((await send(e, event({ type: "other" }))).status, 400);
  assert.deepEqual((await list(e)).events, []);
  assert.equal((await send(mendEnv(), body)).status, 503);
});

test("only Mendwell receives, an unknown ref is empty, and week-old rows are dropped", async () => {
  assert.equal((await send(voltEnv({ W3GENT_EVENTS_KEY: RAW }), event())).status, 404);
  const e = env();
  await send(e, event());
  assert.deepEqual((await list(e, "cbr_" + "z".repeat(43))).events, []);
  assert.deepEqual((await list(e, "x")).events, []);
  await e.DB.prepare("UPDATE w3gent_events SET received_at=?").bind(new Date(Date.now() - 8 * 86400000).toISOString()).run();
  await send(e, event({ id: "wev_ffffffffffff" }));
  assert.deepEqual((await list(e)).events.map((x) => x.id), ["wev_ffffffffffff"]);
});
