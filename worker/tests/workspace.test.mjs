import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { hashSecret } from "../src/workspace.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

test("rejects calls without the backend key", async () => {
  const r = await callWorker(worker, env(), "GET", "/workspace/state", { auth: null, secret: S1 });
  assert.equal(r.status, 403);
});

test("rejects a missing or malformed workspace secret", async () => {
  const e = env();
  const missing = await callWorker(worker, e, "GET", "/workspace/state");
  assert.equal(missing.status, 401);
  assert.equal(missing.json.reason, "workspace_cookie_missing");
  const short = await callWorker(worker, e, "GET", "/workspace/state", { secret: "short" });
  assert.equal(short.status, 401);
});

test("ensure creates once and is idempotent", async () => {
  const e = env();
  const a = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const b = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  assert.equal(a.json.created, true);
  assert.equal(b.json.created, false);
  assert.match(a.json.workspaceId, /^ws_[0-9a-f]{16}$/);
  assert.equal(a.json.workspaceId, b.json.workspaceId);
});

test("concurrent ensures with one secret make one row", async () => {
  const e = env();
  const all = await Promise.all(Array.from({ length: 5 }, () => callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 })));
  const count = e.DB.raw.prepare("SELECT COUNT(*) AS n FROM workspaces").get().n;
  assert.equal(Number(count), 1);
  assert.equal(new Set(all.map((r) => r.json.workspaceId)).size, 1);
});

test("two secrets are isolated", async () => {
  const e = env();
  const one = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const two = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  assert.notEqual(one.json.workspaceId, two.json.workspaceId);
  const state = await callWorker(worker, e, "GET", "/workspace/state", { secret: S2 });
  assert.equal(state.json.workspace.id, two.json.workspaceId);
});

test("stores only the hash", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const rows = e.DB.raw.prepare("SELECT * FROM workspaces").all();
  assert.ok(!JSON.stringify(rows).includes(S1));
  assert.equal(rows[0].secret_hash, await hashSecret(S1));
});

test("forget deletes the workspace and its activity", async () => {
  const e = env();
  const one = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const r = await callWorker(worker, e, "POST", "/workspace/forget", { secret: S1 });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM workspaces").get().n), 0);
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM activity WHERE workspace_id=?").get(one.json.workspaceId).n), 0);
  const after = await callWorker(worker, e, "GET", "/workspace/state", { secret: S1 });
  assert.equal(after.status, 401);
});

test("new workspaces per IP per day are limited, existing ones still resolve", async () => {
  const e = env({ WS_NEW_IP_DAY: "2" });
  const ip = { "x-client-ip": "203.0.113.9" };
  const s = (n) => String(n).padStart(43, "x");
  assert.equal((await callWorker(worker, e, "POST", "/workspace/ensure", { secret: s(1), headers: ip })).status, 200);
  assert.equal((await callWorker(worker, e, "POST", "/workspace/ensure", { secret: s(2), headers: ip })).status, 200);
  const third = await callWorker(worker, e, "POST", "/workspace/ensure", { secret: s(3), headers: ip });
  assert.equal(third.status, 429);
  assert.equal(third.json.reason, "workspace_limit");
  assert.equal((await callWorker(worker, e, "POST", "/workspace/ensure", { secret: s(1), headers: ip })).status, 200, "an existing workspace is never refused");
  assert.equal((await callWorker(worker, e, "POST", "/workspace/ensure", { secret: s(4), headers: { "x-client-ip": "198.51.100.1" } })).status, 200, "another IP is unaffected");
});
