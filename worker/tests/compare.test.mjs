import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1 } from "./helpers.mjs";

const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });

test("compare activity stores counts only and is limited", async () => {
  const e = env({ WS_COMPARE_RUNS_DAY: "1" });
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const ok = await call(e, "POST", "/activity/compare", { body: { sites: 3, passed: 2, question: "secret question text" } });
  assert.equal(ok.status, 200);
  const item = (await call(e, "GET", "/activity")).json.items.find((i) => i.kind === "compare.run");
  assert.deepEqual(item.detail, { sites: 3, passed: 2 });
  assert.ok(!JSON.stringify(e.DB.raw.prepare("SELECT * FROM activity").all()).includes("secret question"));
  const limited = await call(e, "POST", "/activity/compare", { body: { sites: 2, passed: 2 } });
  assert.equal(limited.status, 429);
  assert.equal(limited.json.reason, "rate_limited");
});

test("compare activity refuses counts outside 2 to 4", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  for (const b of [{ sites: 1, passed: 1 }, { sites: 5, passed: 0 }, { sites: 3, passed: 4 }, { sites: "x", passed: 0 }]) {
    assert.equal((await call(e, "POST", "/activity/compare", { body: b })).status, 400, JSON.stringify(b));
  }
});
