// O2 (found by the O2 browser tests): a page's first visits ensure the workspace once. Two
// concurrent first ensures each got a new cookie, and the later one could replace the cookie of the
// workspace just made, so the next read was refused ("W3GENT needs a first-party cookie").
import { test } from "node:test";
import assert from "node:assert/strict";
import { createEnsure } from "../src/lib/app/ensure.js";

function server() {
  let cookie = null;
  const calls = [];
  const fetchImpl = async () => {
    calls.push(cookie);
    await new Promise((r) => setTimeout(r, 5));
    if (!cookie) {
      cookie = "c" + calls.length;
      return new Response(JSON.stringify({ ok: true, pending: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: true, workspaceId: "ws_" + cookie }), { status: 200 });
  };
  return { fetchImpl, calls };
}

test("concurrent ensures share one chain: one cookie, one workspace", async () => {
  const s = server();
  const ensure = createEnsure(s.fetchImpl);
  const [a, b, c] = await Promise.all([ensure(), ensure(), ensure()]);
  assert.equal(s.calls.length, 2, "one pending call, then one that creates");
  for (const r of [a, b, c]) assert.deepEqual(r, { status: 200, body: { ok: true, workspaceId: "ws_c1" } });
});

test("a later ensure, after the first chain ended, runs again", async () => {
  const s = server();
  const ensure = createEnsure(s.fetchImpl);
  await ensure();
  const again = await ensure();
  assert.equal(again.body.workspaceId, "ws_c1");
  assert.equal(s.calls.length, 3);
});

test("a network failure answers status 0 and doesn't stick", async () => {
  let fail = true;
  const ensure = createEnsure(async () => {
    if (fail) throw new TypeError("offline");
    return new Response(JSON.stringify({ ok: true, workspaceId: "ws_x" }), { status: 200 });
  });
  assert.deepEqual(await ensure(), { status: 0, body: null });
  fail = false;
  assert.equal((await ensure()).body.workspaceId, "ws_x");
});
