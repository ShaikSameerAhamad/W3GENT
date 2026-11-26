// Plan 7b Task 4: W3GENT's activity is a hash-linked audit trail.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { recordActivity, verifyChain } from "../src/activity.js";
import { jcs } from "../src/jcs.js";
import { env, S1, callWorker } from "./helpers.mjs";

const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function fresh() {
  const e = env();
  const r = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return { e, ws: r.json.workspaceId };
}
const rows = (e, ws) => e.DB.prepare("SELECT * FROM activity WHERE workspace_id=? ORDER BY id").bind(ws).all().then((r) => r.results);

test("each new record links to the one before and the chain verifies", async () => {
  const { e, ws } = await fresh();
  await recordActivity(e.DB, ws, "test.one", { a: 1 }, "2026-11-26T10:00:00.000Z");
  await recordActivity(e.DB, ws, "test.two", { b: "x" }, "2026-11-26T10:00:01.000Z");
  const all = await rows(e, ws);
  const [first, , third] = all;
  assert.equal(first.prev_hash, null);
  assert.equal(third.prev_hash, all[1].hash);
  const expect = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jcs({ workspace: ws, kind: "test.two", detail: { b: "x" }, at: "2026-11-26T10:00:01.000Z", prev: all[1].hash }))));
  assert.equal(third.hash, expect);
  const v = await verifyChain(e.DB, ws);
  assert.equal(v.intact, true);
  assert.equal(v.count, 3, "workspace.created, then the two");
  assert.equal(v.head, "sha256:" + third.hash);
  const r = await call(e, "GET", "/activity/verify");
  assert.equal(r.status, 200, r.text);
  assert.deepEqual({ intact: r.json.intact, count: r.json.count, head: r.json.head }, { intact: true, count: 3, head: "sha256:" + third.hash });
});

test("changing an earlier record's detail breaks the chain at that record", async () => {
  const { e, ws } = await fresh();
  await recordActivity(e.DB, ws, "test.one", { a: 1 }, "2026-11-26T10:00:00.000Z");
  await recordActivity(e.DB, ws, "test.two", { a: 2 }, "2026-11-26T10:00:01.000Z");
  const target = (await rows(e, ws))[1];
  await e.DB.prepare("UPDATE activity SET detail=? WHERE id=?").bind(JSON.stringify({ a: 99 }), target.id).run();
  const v = await verifyChain(e.DB, ws);
  assert.equal(v.intact, false);
  assert.equal(v.brokenAt, target.id);
});

test("records from before the chain are left as they are and the chain starts after them", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const ws = (await e.DB.prepare("SELECT id FROM workspaces").first()).id;
  await e.DB.prepare("DELETE FROM activity WHERE workspace_id=?").bind(ws).run();
  await e.DB.prepare("INSERT INTO activity(workspace_id, kind, detail, at) VALUES(?,?,?,?)").bind(ws, "old.record", "{}", "2026-11-01T00:00:00.000Z").run();
  await recordActivity(e.DB, ws, "test.new", {}, "2026-11-26T10:00:00.000Z");
  const all = await rows(e, ws);
  assert.equal(all[0].hash, null);
  assert.equal(all[1].prev_hash, null);
  const v = await verifyChain(e.DB, ws);
  assert.equal(v.intact, true);
  assert.equal(v.count, 1);
  assert.equal(v.startedAt, "2026-11-26T10:00:00.000Z");
});

test("two records written at the same moment are both kept and the chain verifies", async () => {
  const { e, ws } = await fresh();
  const at = "2026-11-26T10:00:00.000Z";
  await Promise.all([recordActivity(e.DB, ws, "test.a", { n: 1 }, at), recordActivity(e.DB, ws, "test.b", { n: 2 }, at), recordActivity(e.DB, ws, "test.c", { n: 3 }, at)]);
  const all = await rows(e, ws);
  assert.equal(all.length, 4);
  assert.equal(new Set(all.map((r) => r.prev_hash)).size, 4, "each links to a different record");
  assert.equal((await verifyChain(e.DB, ws)).intact, true);
});

test("the export holds the chain and forgetting the workspace deletes it", async () => {
  const { e, ws } = await fresh();
  await recordActivity(e.DB, ws, "test.one", { a: 1 }, "2026-11-26T10:00:00.000Z");
  const x = await call(e, "GET", "/activity/export");
  assert.equal(x.status, 200);
  assert.equal(x.json.records.length, 2);
  assert.ok(x.json.records.every((r) => /^[0-9a-f]{64}$/.test(r.hash)));
  assert.equal(x.json.records[1].prev_hash, x.json.records[0].hash);
  await call(e, "POST", "/workspace/forget");
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM activity WHERE workspace_id=?").bind(ws).first()).n), 0);
});
