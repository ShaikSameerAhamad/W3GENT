// Plan 6 final review: each finding's test, written to fail first.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { runWatches, recheckWatchDeclarations } from "../src/watch-run.js";
import { env, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, feed } from "./reuse-helpers.mjs";
import { pushEnv, receiverKeys } from "./push-helpers.mjs";

afterEach(restoreFetch);
const T0 = Date.parse("2026-11-20T10:00:00.000Z");
const at = (m) => new Date(T0 + m * 60000).toISOString();

async function workspaceWithWatch(e, secret, endpoint, { value = 0 } = {}) {
  const { caps } = await siteWithCapabilities(e, { secret });
  const w = (await call(e, "POST", "/watches", { secret, body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gte", value: value + 1, cadence: 60 } })).json.watch;
  await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(0), w.id).run();
  if (endpoint) assert.equal((await call(e, "POST", "/push/subscriptions", { secret, body: { endpoint, keys: receiverKeys().sub } })).status, 200);
  return w;
}

test("a key that isn't a point on the curve is refused when subscribing", async () => {
  serve({ decl: VOLT_DECL, feed: feed(0) });
  const e = env(await pushEnv());
  await call(e, "POST", "/workspace/ensure");
  const notAPoint = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 0)]).toString("base64url");
  const r = await call(e, "POST", "/push/subscriptions", { body: { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: notAPoint, auth: receiverKeys().sub.auth } } });
  assert.equal(r.status, 400);
  assert.equal(r.json.reason, "invalid_subscription");
});

test("a subscription the push service refuses for good (400/401/403/413) is deleted", async () => {
  for (const status of [400, 401, 403, 413]) {
    const s = { decl: VOLT_DECL, feed: feed(0, 4), pushStatus: status };
    serve(s);
    const e = env(await pushEnv());
    await workspaceWithWatch(e, S1, "https://fcm.googleapis.com/fcm/send/a");
    s.feed = feed(3, 7);
    await runWatches(e.DB, e, at(0));
    assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first()).n), 0, String(status));
  }
});

test("one workspace's failing pushes don't hold back another workspace's alerts", async () => {
  const s = { decl: VOLT_DECL, feed: feed(0, 4), pushStatus: (u) => (u.endsWith("/bad") ? 500 : 201) };
  serve(s);
  const e = env(await pushEnv({ PUSH_PER_RUN: "3" }));
  // Workspace 1 has three watches on the same item, all failing to push.
  const { caps } = await siteWithCapabilities(e, { secret: S1 });
  for (const v of [1, 2, 3]) {
    const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gte", value: v, cadence: 60 } })).json.watch;
    await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(0), w.id).run();
  }
  await call(e, "POST", "/push/subscriptions", { body: { endpoint: "https://fcm.googleapis.com/fcm/send/bad", keys: receiverKeys().sub } });
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  // Workspace 2's alert comes a minute later and must still go out on the next run.
  await workspaceWithWatch(e, S2, "https://fcm.googleapis.com/fcm/send/good", { value: 3 });
  s.feed = feed(5, 8);
  await e.DB.prepare("UPDATE watches SET due_at=?").bind(at(1)).run();
  s.pushes = [];
  await runWatches(e.DB, e, at(1));
  assert.ok(s.pushes.some((p) => p.url.endsWith("/good")), "workspace 2's alert was sent despite workspace 1's failures");
});

test("overlapping runs send a queued alert once", async () => {
  const s = { decl: VOLT_DECL, feed: feed(0, 4) };
  serve(s);
  const e = env(await pushEnv({ PUSH_PER_RUN: "0" }));
  await workspaceWithWatch(e, S1, "https://fcm.googleapis.com/fcm/send/a");
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  s.pushes = [];
  const both = { ...e, PUSH_PER_RUN: "3" };
  await Promise.all([runWatches(e.DB, both, at(1)), runWatches(e.DB, both, at(1))]);
  assert.equal(s.pushes.length, 1);
});

test("a feed is parsed once for many watches", async () => {
  const s = { decl: VOLT_DECL, feed: feed(0, 4) };
  serve(s);
  const e = env(await pushEnv());
  const { caps } = await siteWithCapabilities(e);
  for (const v of [1, 2, 3, 4, 5]) {
    const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gte", value: v, cadence: 60 } })).json.watch;
    await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(0), w.id).run();
  }
  const realParse = JSON.parse;
  let parses = 0;
  JSON.parse = (text, ...rest) => {
    if (typeof text === "string" && text.includes('"BAT-PXL7A-01"') && text.includes('"items"')) parses++;
    return realParse(text, ...rest);
  };
  try {
    const r = await runWatches(e.DB, e, at(0));
    assert.equal(r.checked, 5);
  } finally {
    JSON.parse = realParse;
  }
  assert.equal(parses, 1);
});

test("the daily recheck rotates through every watched origin", async () => {
  serve({ decl: VOLT_DECL, feed: feed(0) });
  const e = env(await pushEnv());
  await call(e, "POST", "/workspace/ensure");
  const ws = (await call(e, "GET", "/workspace/state")).json.workspace.id;
  const seen = {};
  globalThis.fetch = async (url) => {
    const o = new URL(String(url)).origin;
    seen[o] = (seen[o] || 0) + 1;
    return new Response("unavailable", { status: 503 });
  };
  for (let i = 0; i < 8; i++) {
    const origin = `https://s${i}.test`;
    await e.DB.prepare("INSERT INTO sites(id, workspace_id, network_url, origin, network_name, source, status, manifest_hash, network_hash, snapshot, fetched_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .bind(`site_${String(i).padStart(12, "0")}`, ws, origin + "/n", origin, "n", "url", "declared", "a".repeat(64), "b".repeat(64), "{}", at(0))
      .run();
    await e.DB.prepare("INSERT INTO watches(id, workspace_id, site_id, capability_id, origin, provider_name, action_name, feed_url, item_key, item_value, field, op, value, cadence, status, due_at, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(`wat_${String(i).padStart(12, "0")}`, ws, `site_${String(i).padStart(12, "0")}`, "cap_x", origin, "P", "a", origin + "/f.json", "sku", "x", "stock", "gt", 0, 60, "active", at(0), at(i))
      .run();
  }
  for (let day = 0; day < 3; day++) await recheckWatchDeclarations(e.DB, e, at(1440 * day), { limit: 3 });
  assert.equal(Object.keys(seen).length, 8, "every origin was read within three days");
  assert.ok(Object.values(seen).every((n) => n <= 2));
});

test("an attempt can't follow a confirmed or unknown one for the same alert, and the watch shows the latest", async () => {
  const s = { decl: VOLT_DECL, feed: feed(0, 4) };
  serve(s);
  const e = env(await pushEnv());
  const w = await workspaceWithWatch(e, S1, null);
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  const eid = (await e.DB.prepare("SELECT id FROM watch_events").first()).id;
  const post = (status) => call(e, "POST", "/action-attempts", { body: { watchEventId: eid, status } });
  assert.equal((await post("cancelled")).status, 200, "a cancel leaves the way open");
  assert.equal((await post("unknown")).status, 200);
  const again = await post("confirmed");
  assert.equal(again.status, 409);
  assert.equal(again.json.reason, "already_attempted");
  const ev = (await call(e, "GET", `/watches/${w.id}`)).json.events[0];
  assert.deepEqual(ev.latestAttempt, { status: "unknown", providerReference: null });
});
