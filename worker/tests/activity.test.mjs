import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { sanitizeDetail, recordActivity } from "../src/activity.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

test("ensure records workspace.created once", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const r = await callWorker(worker, e, "GET", "/activity", { secret: S1 });
  assert.equal(r.status, 200);
  assert.equal(r.json.items.filter((x) => x.kind === "workspace.created").length, 1);
  assert.equal(r.json.items.length, 1);
});

test("sanitizeDetail removes secrets and truncates", () => {
  const out = sanitizeDetail({ apiKey: "x", token: "y", email: "a@b.c", note: "z".repeat(300), nested: { a: 1 } });
  assert.deepEqual(Object.keys(out), ["note"]);
  assert.equal(out.note.length, 200);
  assert.ok(out.note.endsWith("…"));
});

test("activity is per workspace", async () => {
  const e = env();
  const one = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  await recordActivity(e.DB, one.json.workspaceId, "test.only_s1", { note: "hi" }, new Date().toISOString());
  const two = await callWorker(worker, e, "GET", "/activity", { secret: S2 });
  assert.ok(!two.json.items.some((x) => x.kind === "test.only_s1"));
  const mine = await callWorker(worker, e, "GET", "/activity", { secret: S1 });
  assert.ok(mine.json.items.some((x) => x.kind === "test.only_s1"));
});

test("limit is clamped", async () => {
  const e = env();
  const one = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const now = Date.now();
  for (let i = 0; i < 120; i++) await recordActivity(e.DB, one.json.workspaceId, "test.bulk", {}, new Date(now + i).toISOString());
  const big = await callWorker(worker, e, "GET", "/activity?limit=500", { secret: S1 });
  assert.equal(big.json.items.length, 100);
  const bad = await callWorker(worker, e, "GET", "/activity?limit=abc", { secret: S1 });
  assert.equal(bad.json.items.length, 50);
});
