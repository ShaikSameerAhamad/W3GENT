// Plan 7 final review: watches started from another site's window.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { recheckWatchDeclarations } from "../src/watch-run.js";
import { env, S1, callWorker } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, feed, BASE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const clone = (v) => JSON.parse(JSON.stringify(v));
const start = (over = {}) => ({ provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 300, requestedBy: "https://mendwell-agentic.vercel.app", ...over });

async function fresh() {
  const s = { decl: VOLT_DECL, feed: feed(0) };
  serve(s);
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return { e, s };
}

test("the daily recheck withdraws a watch started elsewhere when the provider stops declaring it", async () => {
  const { e, s } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  assert.equal(w.siteId, null);
  s.decl = clone(VOLT_DECL);
  delete s.decl.capabilities[0].watch;
  assert.equal(await recheckWatchDeclarations(e.DB, e, new Date().toISOString()), 1);
  const after = (await call(e, "GET", `/watches/${w.id}`)).json.watch;
  assert.equal(after.status, "withdrawn");
});

test("the daily recheck keeps a watch started elsewhere while the provider still declares it", async () => {
  const { e } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  assert.equal(await recheckWatchDeclarations(e.DB, e, new Date().toISOString()), 0);
  assert.equal((await call(e, "GET", `/watches/${w.id}`)).json.watch.status, "active");
});

test("starting a paused watch again resumes it, and the answer has the watch's own cadence", async () => {
  const { e } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start({ cadence: 900 }) })).json.watch;
  await call(e, "POST", `/watches/${w.id}/pause`);
  const again = await call(e, "POST", "/watches/external", { body: start({ cadence: 60 }) });
  assert.equal(again.json.existing, true);
  assert.equal(again.json.resumed, true);
  assert.equal(again.json.watch.id, w.id);
  assert.equal(again.json.watch.status, "active");
  assert.equal(again.json.watch.cadence, 900);
});

test("a withdrawn watch doesn't block starting the same watch again", async () => {
  const { e } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  await e.DB.prepare("UPDATE watches SET status='withdrawn' WHERE id=?").bind(w.id).run();
  const again = await call(e, "POST", "/watches/external", { body: start() });
  assert.equal(again.status, 200, again.text);
  assert.equal(again.json.existing, undefined);
  assert.notEqual(again.json.watch.id, w.id);
  assert.equal(again.json.watch.status, "active");
});

test("reading the provider's capabilities links its watches started elsewhere", async () => {
  const { e } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  assert.equal(w.siteId, null);
  const { site, caps } = await siteWithCapabilities(e);
  const after = (await call(e, "GET", `/watches/${w.id}`)).json.watch;
  assert.equal(after.siteId, site.id);
  assert.equal(after.capabilityId, caps.get_part_availability.id);
});
