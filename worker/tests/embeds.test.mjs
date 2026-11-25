import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, BASE, BRIDGE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const TEST_PAGE = "https://w3gent-embed-test.vercel.app";
const W3GENT = "https://w3gent.vercel.app";
const ARGS = { sku: "BAT-PXL7A-01", quantity: 1 };
const view = (e, token, headers = {}) => callWorker(worker, e, "GET", `/embeds/${token}`, { headers });
const event = (e, token, kind, ip = "203.0.113.5") => callWorker(worker, e, "POST", `/embeds/${token}/events`, { body: { kind }, headers: { "x-client-ip": ip } });
const clone = (v) => JSON.parse(JSON.stringify(v));

async function shared(state, action, embedOrigins, envOver = {}) {
  serve(state);
  const e = env(envOver);
  const { caps } = await siteWithCapabilities(e);
  const r = await call(e, "POST", `/capabilities/${caps[action].id}/shares`, { body: { embedOrigins, args: ARGS } });
  assert.equal(r.status, 200, r.text);
  return { e, share: r.json.share };
}
const counts = async (e) => (await call(e, "GET", "/shares")).json.shares[0].counts;

test("an active read share returns the live view and counts opened", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "get_part_availability", "*");
  const before = state.requests;
  const r = await view(e, share.token);
  assert.equal(r.status, 200, r.text);
  assert.equal(state.requests, before + 1, "the declaration is re-read on every view");
  const v = r.json.embed;
  assert.equal(v.status, "active");
  assert.deepEqual(v.provider, { name: "VoltParts", origin: BASE, networkUrl: BASE + "/parts_supply" });
  assert.equal(v.capability.actionName, "get_part_availability");
  assert.equal(v.capability.effect, "read");
  assert.equal(v.capability.bridgeUrl, BRIDGE);
  assert.equal(v.capability.inputSchema.type, "object");
  assert.deepEqual(v.args, ARGS);
  assert.equal(v.frameAncestors, "*");
  assert.equal(v.reuseBasis, "declared");
  await view(e, share.token);
  assert.equal((await counts(e)).opened, 2);
});

test("the provider removing reuse makes the next view withdrawn, with no capability", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "get_part_availability", "*");
  const d = clone(VOLT_DECL);
  d.capabilities[0].reuse = "none";
  state.decl = d;
  const v = (await view(e, share.token)).json.embed;
  assert.equal(v.status, "withdrawn");
  assert.equal(v.capability, undefined);
  assert.equal(v.args, undefined);
  assert.equal(v.frameAncestors, "*", "the message still shows where the share was made for");
  // Leaving the action out of a published declaration withdraws it too.
  state.decl = { ...clone(VOLT_DECL), capabilities: [clone(VOLT_DECL.capabilities[1])] };
  assert.equal((await view(e, share.token)).json.embed.status, "withdrawn");
});

test("a declaration timeout makes the view unavailable", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "get_part_availability", "*");
  state.decl = "timeout";
  const v = (await view(e, share.token)).json.embed;
  assert.equal(v.status, "unavailable");
  assert.equal(v.capability, undefined);
  state.decl = 503;
  assert.equal((await view(e, share.token)).json.embed.status, "unavailable");
  state.decl = "{broken";
  assert.equal((await view(e, share.token)).json.embed.status, "withdrawn", "an invalid file means off, not a retry");
});

test("frameAncestors is the intersection of the share's and the provider's current origins", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "reserve_part", [TEST_PAGE, W3GENT]);
  assert.deepEqual((await view(e, share.token)).json.embed.frameAncestors, [TEST_PAGE, W3GENT]);
  const d = clone(VOLT_DECL);
  d.capabilities[1].embed_origins = [W3GENT];
  state.decl = d;
  const v = (await view(e, share.token)).json.embed;
  assert.equal(v.status, "active");
  assert.deepEqual(v.frameAncestors, [W3GENT]);
});

test("paused and revoked views carry no capability", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "get_part_availability", ["https://host.test"]);
  await call(e, "POST", `/shares/${share.id}/pause`);
  const p = (await view(e, share.token)).json.embed;
  assert.equal(p.status, "paused");
  assert.equal(p.capability, undefined);
  assert.deepEqual(p.frameAncestors, ["https://host.test"]);
  await call(e, "POST", `/shares/${share.id}/revoke`);
  const r = (await view(e, share.token)).json.embed;
  assert.equal(r.status, "revoked");
  assert.equal(r.capability, undefined);
  assert.equal(r.args, undefined);
});

test("the view holds no workspace data or token", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "get_part_availability", "*");
  const r = await view(e, share.token);
  const keys = [];
  const walk = (v, inSchema) => {
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
      if (!inSchema) keys.push(k);
      walk(x, inSchema || k === "inputSchema" || k === "args");
    }
  };
  walk(r.json, false);
  for (const k of keys) assert.ok(!/workspace|secret|owner|token|^id$|code/i.test(k), "key " + k);
  assert.ok(!r.text.includes(share.token));
  assert.ok(!r.text.includes(share.id));
});

test("events count only on active shares and are limited per IP", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "reserve_part", [TEST_PAGE], { EMBED_EVENTS_IP_DAY: "3" });
  for (const k of ["write_opened", "confirmed", "cancelled"]) assert.equal((await event(e, share.token, k)).status, 200);
  assert.equal((await event(e, share.token, "unknown")).status, 429);
  assert.equal((await event(e, share.token, "unknown", "198.51.100.9")).status, 200, "another viewer has their own budget");
  assert.deepEqual(await counts(e), { opened: 0, writeOpened: 1, confirmed: 1, cancelled: 1, unknown: 1 });
  assert.equal((await event(e, share.token, "opened", "198.51.100.10")).status, 400, "opened is counted by the server only");
  assert.equal((await event(e, share.token, "deleted", "198.51.100.10")).json.reason, "invalid_event");
  await call(e, "POST", `/shares/${share.id}/revoke`);
  await event(e, share.token, "confirmed", "198.51.100.11");
  assert.equal((await counts(e)).confirmed, 1, "a revoked share counts nothing");
});

test("an unknown token is 404 share_not_found; loads are limited per token", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "get_part_availability", "*", { EMBED_LOADS_TOKEN_DAY: "1" });
  const r = await view(e, "Z".repeat(43));
  assert.equal(r.status, 404);
  assert.equal(r.json.reason, "share_not_found");
  assert.equal((await view(e, "short")).status, 404);
  assert.equal((await event(e, "Z".repeat(43), "confirmed")).status, 404);
  assert.equal((await view(e, share.token)).status, 200);
  assert.equal((await view(e, share.token)).status, 429);
  assert.equal((await callWorker(worker, e, "GET", `/embeds/${share.token}`, { auth: null })).status, 403, "only W3GENT's own proxy may ask");
  void S1;
});

test("final review: a write share is withdrawn when its declaration says read, disappears or names another network", async () => {
  const state = { decl: VOLT_DECL };
  const { e, share } = await shared(state, "reserve_part", [TEST_PAGE]);
  const d = clone(VOLT_DECL);
  d.capabilities[1].reuse = "read";
  state.decl = d;
  assert.equal((await view(e, share.token)).json.embed.status, "withdrawn");
  state.decl = null;
  assert.equal((await view(e, share.token)).json.embed.status, "withdrawn");
  state.decl = { ...clone(VOLT_DECL), provider: { ...VOLT_DECL.provider, network_url: BASE + "/other" } };
  assert.equal((await view(e, share.token)).json.embed.status, "withdrawn");
  state.decl = VOLT_DECL;
  assert.equal((await view(e, share.token)).json.embed.status, "active");
});
