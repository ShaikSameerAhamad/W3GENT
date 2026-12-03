// A watch started from the <w3gent-watch> button claims no caller: no requestedBy, nothing told.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { env, callWorker, S1 } from "./helpers.mjs";
import worker from "../src/index.js";
import { serve, restoreFetch, call, VOLT_DECL, feed, BASE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const link = (over = {}) => ({ provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 300, ...over });
async function fresh() {
  serve({ decl: VOLT_DECL, feed: feed(0) });
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return e;
}

test("a draft and a start work without requestedBy, once", async () => {
  const e = await fresh();
  const d = await call(e, "POST", "/watches/external/draft", { body: link() });
  assert.equal(d.status, 200, d.text);
  assert.equal(d.json.draft.tell, null);
  assert.equal((await call(e, "GET", "/watches")).json.watches.length, 0);
  const made = await call(e, "POST", "/watches/external", { body: link() });
  assert.equal(made.status, 200, made.text);
  assert.equal(made.json.watch.requestedBy, null);
  const again = await call(e, "POST", "/watches/external", { body: link() });
  assert.equal(again.json.existing, true);
  assert.equal((await call(e, "GET", "/watches")).json.watches.length, 1);
});

test("without a caller nothing can be told, and an empty requestedBy is refused", async () => {
  const e = await fresh();
  assert.equal((await call(e, "POST", "/watches/external", { body: link({ tell: true }) })).status, 400);
  assert.equal((await call(e, "POST", "/watches/external", { body: link({ requestedBy: "" }) })).status, 400);
});
