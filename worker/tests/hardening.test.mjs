// 3 Dec hardening: a shared report shows the files its test ran against, and two confirmations
// landing together make one watch.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, S1, callWorker } from "./helpers.mjs";
import { serve, restoreFetch, call, VOLT_DECL, feed, BASE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const NET = BASE + "/parts_supply";
const snap = (frontMan) => ({ name: "parts_supply", frontMan, agents: [], edges: [] });

async function fresh() {
  serve({ decl: VOLT_DECL, feed: feed(0) });
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return e;
}
const importSite = (e, frontMan, hash) => call(e, "POST", "/sites", { body: { networkUrl: NET, source: "url", manifestHash: hash.repeat(64), networkHash: hash.repeat(64), snapshot: snap(frontMan) } });

test("a shared report keeps the files its test ran against after the site changes", async () => {
  const e = await fresh();
  const site = (await importSite(e, "old_agent", "a")).json.site;
  const t = (await call(e, "POST", `/sites/${site.id}/tests`, { body: { outcome: "passed", startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), steps: [] } })).json.test;
  const token = (await call(e, "POST", `/tests/${t.id}/share`, { body: {} })).json.token;
  await importSite(e, "new_agent", "b");
  const report = async () => (await callWorker(worker, e, "GET", "/reports/" + token)).json.report;
  assert.equal((await report()).snapshot.frontMan, "old_agent");
  // A test from before snapshots were kept shows no files rather than today's.
  e.DB.raw.prepare("UPDATE tests SET snapshot=NULL").run();
  assert.equal((await report()).snapshot, null);
});

test("two confirmations landing together make one watch", async () => {
  const e = await fresh();
  const body = { provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 300, requestedBy: "https://mendwell-agentic.vercel.app" };
  const first = await call(e, "POST", "/watches/external", { body });
  // The second window looked before the first had written: its first look finds nothing.
  const prepare = e.DB.prepare.bind(e.DB);
  let missed = false;
  e.DB.prepare = (sql) => (!missed && sql.startsWith("SELECT * FROM watches WHERE workspace_id=? AND origin=?") ? ((missed = true), prepare(sql.replace("ORDER BY", "AND 1=0 ORDER BY"))) : prepare(sql));
  const second = await call(e, "POST", "/watches/external", { body });
  assert.equal(second.status, 200, second.text);
  assert.equal(second.json.existing, true);
  assert.equal(second.json.watch.id, first.json.watch.id);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM watches").get().n, 1);
});
