// The waiting front door: no demo restock (the shop's own admin changes stock), and counting how
// far people get (daily totals only).
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

const SHOP = "https://voltparts-agentic.vercel.app";
const WAT = "wat_aaaaaaaaaaaa";
const call = (e, path, { secret = S1, body = {}, method = "POST" } = {}) => callWorker(worker, e, method, path, { secret, body: method === "GET" ? undefined : body });

async function withWatch(e, { origin = SHOP, item = "BAT-PXL7A-01", status = "active" } = {}) {
  await call(e, "/workspace/ensure");
  await call(e, "/workspace/ensure", { secret: S2 });
  const ws = await e.DB.prepare("SELECT id FROM workspaces ORDER BY rowid LIMIT 1").first();
  await e.DB.prepare("INSERT INTO watches(id,workspace_id,site_id,capability_id,origin,provider_name,action_name,feed_url,item_key,item_value,field,op,value,cadence,status,last_match,due_at,created_at,failures) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)")
    .bind(WAT, ws.id, "", "", origin, "VoltParts", "get_part_availability", origin + "/api/public/availability.json", "sku", item, "stock", "gt", 0, 60, status, 0, "2099-01-01T00:00:00.000Z", "2026-12-04T00:00:00.000Z")
    .run();
}
const shop = (reply = { ok: true }, status = 200) => {
  const log = [];
  globalThis.fetch = async (url, init) => (log.push({ url: String(url), init }), new Response(JSON.stringify(reply), { status }));
  return log;
};
const lastMatch = async (e) => Number((await e.DB.prepare("SELECT last_match FROM watches WHERE id=?").bind(WAT).first()).last_match);
const due = async (e) => (await e.DB.prepare("SELECT due_at FROM watches WHERE id=?").bind(WAT).first()).due_at;

test("there is no demo restock: the shop's own admin is the only way stock changes", async () => {
  const e = env({ DEMO_RESTOCK_KEY: "k-demo" });
  await withWatch(e);
  const log = shop();
  assert.equal((await call(e, `/watches/${WAT}/demo-restock`)).status, 404);
  assert.equal(log.length, 0);
});

test("steps are counted as daily totals, only the known ones", async () => {
  const e = env();
  await call(e, "/workspace/ensure");
  for (const step of ["door", "pick", "alert", "confirm", "door", "start"]) assert.equal((await call(e, "/stats/step", { body: { step } })).status, 200, step);
  assert.equal((await call(e, "/stats/step", { body: { step: "anything" } })).status, 400);
  const rows = (await e.DB.prepare("SELECT metric, value FROM product_stats WHERE metric LIKE 'wait_%' ORDER BY metric").all()).results;
  assert.deepEqual(rows.map((r) => [r.metric, Number(r.value)]), [["wait_alert", 1], ["wait_confirm", 1], ["wait_door", 2], ["wait_pick", 1], ["wait_start", 1]]);
});

test("a step counts against the workspace's day", async () => {
  const e = env({ WS_STEPS_DAY: "2" });
  await call(e, "/workspace/ensure");
  await call(e, "/stats/step", { body: { step: "door" } });
  await call(e, "/stats/step", { body: { step: "door" } });
  assert.equal((await call(e, "/stats/step", { body: { step: "door" } })).status, 429);
});

test("a confirmed reservation ends the front door's own wait; a cancel or another item does not", async () => {
  for (const [item, status, expected] of [["BAT-PXL7A-01", "confirmed", "paused"], ["BAT-PXL7A-01", "cancelled", "active"], ["BAT-OP11-01", "confirmed", "active"]]) {
    const e = env();
    await withWatch(e, { item });
    await e.DB.prepare("UPDATE watches SET followup_action='reserve_part' WHERE id=?").bind(WAT).run();
    const ws = (await e.DB.prepare("SELECT workspace_id FROM watches WHERE id=?").bind(WAT).first()).workspace_id;
    await e.DB.prepare("INSERT INTO watch_events(id,watch_id,workspace_id,dedupe_key,observed,created_at) VALUES('wev_bbbbbbbbbbbb',?,?,'k',3,'2026-12-04T00:00:00.000Z')").bind(WAT, ws).run();
    const r = await call(e, "/action-attempts", { body: { watchEventId: "wev_bbbbbbbbbbbb", status } });
    assert.equal(r.status, 200, r.text);
    assert.equal((await e.DB.prepare("SELECT status FROM watches WHERE id=?").bind(WAT).first()).status, expected, item + " " + status);
  }
});
