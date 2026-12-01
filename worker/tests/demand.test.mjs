// O2 Task 1 (D1 Task 1): who's waiting. Anonymous counts of distinct workspaces watching a verified
// owner's declared items, with a floor of 3, a demand key for the owner's own admin, and its public route.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { demandFor, DEMAND_MIN_GROUP } from "../src/demand.js";
import { env, callWorker, S1, S2, KEY } from "./helpers.mjs";
import { serve, addSite, verify, seedWatch, call, BASE } from "./owner-helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const today = () => new Date().toISOString();
const OLD = "2026-11-20T10:00:00.000Z";
const seedMany = (e, k, opts) => {
  const ids = [];
  for (let i = 0; i < k; i++) ids.push(seedWatch(e, { ws: `ws_${opts.prefix ?? "x"}${i}`, ...opts }));
  return ids;
};
const pub = (e, origin, key, headers = {}) => callWorker(worker, e, "GET", "/public/demand?origin=" + encodeURIComponent(origin), { headers: { ...(key ? { authorization: "Bearer " + key } : {}), ...headers } });

async function owner(e, state = {}) {
  serve(state);
  const site = await addSite(e);
  await verify(e, state, site);
  return { site, state };
}

test("counts are distinct workspaces, only active watches, sorted by watching then item", async () => {
  const e = env();
  seedMany(e, 3, { prefix: "a", item: "CHR-2" });
  seedMany(e, 4, { prefix: "b", item: "BAT-1" });
  seedWatch(e, { ws: "ws_b0", item: "BAT-1", op: "gte", value: 2 }); // same workspace twice
  seedMany(e, 5, { prefix: "p", item: "BAT-1", status: "paused" });
  seedMany(e, 3, { prefix: "c", item: "ABC-9" });
  const d = await demandFor(e.DB, BASE, today());
  assert.equal(d.ok, true);
  assert.equal(d.minGroup, DEMAND_MIN_GROUP);
  assert.equal(DEMAND_MIN_GROUP, 3);
  assert.deepEqual(
    d.items.map((i) => [i.item, i.watching]),
    [
      ["BAT-1", 4],
      ["ABC-9", 3],
      ["CHR-2", 3],
    ],
  );
  assert.equal(d.items[0].actionName, "get_part_availability");
  assert.equal(d.hiddenItems, 0);
});

test("an item under 3 workspaces is not named and counts in hiddenItems", async () => {
  const e = env();
  seedWatch(e, { ws: "ws_1", item: "SECRET-1" });
  seedMany(e, 2, { prefix: "q", item: "SECRET-2" });
  const d = await demandFor(e.DB, BASE, today());
  assert.deepEqual(d.items, []);
  assert.equal(d.hiddenItems, 2);
  assert.ok(!JSON.stringify(d).includes("SECRET"));
});

test("joinedToday counts workspaces whose first active watch on the item is from today's UTC day, null under 3", async () => {
  const e = env();
  seedMany(e, 3, { prefix: "t", item: "BAT-1", createdAt: today() });
  seedMany(e, 2, { prefix: "o", item: "BAT-1", createdAt: OLD });
  seedWatch(e, { ws: "ws_o0", item: "BAT-1", op: "lt", value: 9, createdAt: today() }); // first watch was old
  seedMany(e, 3, { prefix: "u", item: "CHR-2", createdAt: OLD });
  seedMany(e, 2, { prefix: "v", item: "CHR-2", createdAt: today() });
  const d = await demandFor(e.DB, BASE, today());
  const bat = d.items.find((i) => i.item === "BAT-1");
  const chr = d.items.find((i) => i.item === "CHR-2");
  assert.equal(bat.watching, 5);
  assert.equal(bat.joinedToday, 3);
  assert.equal(chr.joinedToday, null);
});

test("condition groups under 3 fold into otherConditions, which is null under 3; at most 10 conditions", async () => {
  const e = env();
  seedMany(e, 3, { prefix: "g", item: "BAT-1", op: "gt", value: 0 });
  seedMany(e, 2, { prefix: "h", item: "BAT-1", op: "gte", value: 5 });
  const d1 = await demandFor(e.DB, BASE, today());
  assert.deepEqual(d1.items[0].conditions, [{ field: "stock", op: "gt", value: 0, watching: 3 }]);
  assert.equal(d1.items[0].otherConditions, null);
  seedWatch(e, { ws: "ws_h9", item: "BAT-1", op: "lte", value: 1 });
  const d2 = await demandFor(e.DB, BASE, today());
  assert.equal(d2.items[0].otherConditions, 3);
  const e2 = env();
  for (let c = 0; c < 12; c++) seedMany(e2, 3, { prefix: `c${c}_`, item: "BAT-1", value: c });
  const d3 = await demandFor(e2.DB, BASE, today());
  assert.equal(d3.items[0].conditions.length, 10);
});

test("startedFrom groups by requested_by host, W3GENT-started as w3gent.vercel.app, under 3 folded away", async () => {
  const e = env();
  seedMany(e, 3, { prefix: "w", item: "BAT-1" });
  seedMany(e, 4, { prefix: "m", item: "BAT-1", requestedBy: "https://mendwell-agentic.vercel.app" });
  seedMany(e, 2, { prefix: "z", item: "BAT-1", requestedBy: "https://tiny.example" });
  const d = await demandFor(e.DB, BASE, today());
  assert.deepEqual(d.items[0].startedFrom, [
    { host: "mendwell-agentic.vercel.app", watching: 4 },
    { host: "w3gent.vercel.app", watching: 3 },
  ]);
});

test("the owner route needs a verified site and a base equal to its origin", async () => {
  const e = env();
  const state = {};
  serve(state);
  const site = await addSite(e);
  const r = await call(e, "GET", `/sites/${site.id}/demand`);
  assert.equal(r.status, 403);
  assert.equal(r.json.reason, "not_verified");
  await verify(e, state, site);
  seedMany(e, 3, { prefix: "r", item: "BAT-1" });
  const ok = await call(e, "GET", `/sites/${site.id}/demand`);
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.json.items[0].watching, 3);
  assert.equal(ok.json.keyCreatedAt, null);
  // A site on a sub-path of its origin.
  const e2 = env();
  const st2 = {};
  serve(st2);
  const sub = await addSite(e2, S1, BASE + "/project/parts_supply");
  st2.extra = { [BASE + "/project/.well-known/w3gent-verify.txt"]: () => new Response(st2.code ?? "", { status: st2.code ? 200 : 404 }) };
  const { code } = (await call(e2, "POST", `/sites/${sub.id}/verify`)).json.verification;
  st2.code = code;
  assert.equal((await call(e2, "POST", `/sites/${sub.id}/verify/check`)).json.verification.status, "verified");
  const root = await call(e2, "GET", `/sites/${sub.id}/demand`);
  assert.equal(root.status, 409);
  assert.equal(root.json.reason, "demand_needs_root");
});

test("a demand key is shown once, stored hashed, replaced by a new one, and revoked", async () => {
  const e = env();
  const { site } = await owner(e);
  const r = await call(e, "POST", `/sites/${site.id}/demand-key`);
  assert.equal(r.status, 200, r.text);
  assert.match(r.json.key, /^w3dk_[A-Za-z0-9_-]{43}$/);
  assert.equal(r.json.origin, BASE);
  assert.equal(r.json.endpoint, "https://w3gent.vercel.app/api/public/demand?origin=" + encodeURIComponent(BASE));
  const row = e.DB.raw.prepare("SELECT * FROM demand_keys").get();
  assert.notEqual(row.key_hash, r.json.key);
  assert.match(row.key_hash, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(e.DB.raw.prepare("SELECT * FROM activity").all()).includes(r.json.key));
  const shown = await call(e, "GET", `/sites/${site.id}/demand`);
  assert.equal(shown.json.keyCreatedAt, row.created_at);
  assert.ok(!shown.text.includes(r.json.key));
  const again = await call(e, "POST", `/sites/${site.id}/demand-key`);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM demand_keys").get().n, 1);
  assert.equal((await pub(e, BASE, r.json.key)).status, 401);
  assert.equal((await pub(e, BASE, again.json.key)).status, 200);
  assert.equal((await call(e, "DELETE", `/sites/${site.id}/demand-key`)).status, 200);
  assert.equal((await pub(e, BASE, again.json.key)).json.reason, "invalid_key");
  const kinds = e.DB.raw.prepare("SELECT kind FROM activity WHERE kind LIKE 'demand.%'").all().map((x) => x.kind);
  assert.deepEqual(kinds, ["demand.key_created", "demand.key_created", "demand.key_revoked"]);
});

test("the public route answers the same shape for the key's origin and refuses another origin with invalid_key", async () => {
  const e = env();
  const { site } = await owner(e);
  seedMany(e, 3, { prefix: "s", item: "BAT-1" });
  const { key } = (await call(e, "POST", `/sites/${site.id}/demand-key`)).json;
  const r = await pub(e, BASE, key);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const owned = (await call(e, "GET", `/sites/${site.id}/demand`)).json;
  const { keyCreatedAt, generatedAt: g1, ...ownerShape } = owned;
  const { generatedAt: g2, ...publicShape } = r.json;
  assert.deepEqual(publicShape, ownerShape);
  assert.ok(keyCreatedAt && g1 && g2);
  const other = await pub(e, "https://mendwell-agentic.vercel.app", key);
  assert.equal(other.status, 401);
  assert.equal(other.json.reason, "invalid_key");
  assert.equal((await pub(e, BASE, "w3dk_" + "x".repeat(43))).json.reason, "invalid_key");
  assert.equal((await pub(e, BASE, null)).status, 401);
  assert.equal((await pub(e, "not an origin", key)).json.reason, "invalid_origin");
  assert.equal((await callWorker(worker, e, "GET", "/public/demand?origin=" + encodeURIComponent(BASE), { auth: null, headers: { authorization: "Bearer " + key } })).status, 403);
  assert.ok(KEY);
});

test("a key stops working when the verification fails or its base changes", async () => {
  const e = env();
  const { site, state } = await owner(e);
  const { key } = (await call(e, "POST", `/sites/${site.id}/demand-key`)).json;
  assert.equal((await pub(e, BASE, key)).status, 200);
  state.code = "";
  await call(e, "POST", `/sites/${site.id}/verify/check`);
  assert.equal((await pub(e, BASE, key)).json.reason, "invalid_key");
  // Base change: the verification row no longer matches the site's base.
  const e2 = env();
  const o2 = await owner(e2);
  const k2 = (await call(e2, "POST", `/sites/${o2.site.id}/demand-key`)).json.key;
  e2.DB.raw.prepare("UPDATE site_verifications SET base=?").run(BASE + "/old");
  assert.equal((await pub(e2, BASE, k2)).json.reason, "invalid_key");
});

test("the public route is limited per IP before lookup and per key", async () => {
  const e = env({ IP_DEMAND_READS_DAY: "2", DEMAND_READS_DAY: "500" });
  const { site } = await owner(e);
  const { key } = (await call(e, "POST", `/sites/${site.id}/demand-key`)).json;
  const ip = { "x-client-ip": "203.0.113.9" };
  assert.equal((await pub(e, BASE, "w3dk_bad", ip)).status, 401);
  assert.equal((await pub(e, BASE, key, ip)).status, 200);
  assert.equal((await pub(e, BASE, key, ip)).json.reason, "rate_limited");
  const e2 = env({ DEMAND_READS_DAY: "1" });
  const o2 = await owner(e2);
  const k2 = (await call(e2, "POST", `/sites/${o2.site.id}/demand-key`)).json.key;
  assert.equal((await pub(e2, BASE, k2, { "x-client-ip": "198.51.100.1" })).status, 200);
  const over = await pub(e2, BASE, k2, { "x-client-ip": "198.51.100.2" });
  assert.equal(over.status, 429);
  assert.equal(over.json.reason, "rate_limited");
});

test("the answer never contains workspace ids, watch ids or created_at values", async () => {
  const e = env();
  const { site } = await owner(e);
  const ids = seedMany(e, 3, { prefix: "secretws", item: "BAT-1", createdAt: "2026-11-21T07:08:09.000Z" });
  const text = (await call(e, "GET", `/sites/${site.id}/demand`)).text;
  for (const id of ids) assert.ok(!text.includes(id));
  assert.ok(!text.includes("ws_secretws"));
  assert.ok(!text.includes("2026-11-21T07:08:09"));
});

test("removing the site or forgetting the workspace deletes its demand key", async () => {
  const e = env();
  const { site } = await owner(e);
  await call(e, "POST", `/sites/${site.id}/demand-key`);
  await call(e, "DELETE", `/sites/${site.id}`);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM demand_keys").get().n, 0);
  const o2 = await owner(e);
  await call(e, "POST", `/sites/${o2.site.id}/demand-key`);
  await call(e, "POST", "/workspace/forget");
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM demand_keys").get().n, 0);
  assert.ok(S2);
});

test("the migration applies on top of 0012 in the D1 stub", () => {
  const e = env();
  const tables = e.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name);
  for (const t of ["demand_keys", "call_totals", "site_callers", "site_events", "demand_marks", "hook_pauses", "product_stats", "product_samples", "ops_state", "ops_actions"]) assert.ok(tables.includes(t), t);
});
