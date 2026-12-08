// The waiting front door: its pure rules, its proxy routes and its pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { waitExamples, pickDemoItem, itemName, stage, matchExample, watchBlock } from "../src/lib/app/wait.js";
import { proxyApi, routeTimeout } from "../src/server/backend.js";

const SHOP = "https://voltparts-agentic.vercel.app";

test("the examples point at the two demo providers unless the build says otherwise", () => {
  const d = waitExamples({});
  assert.deepEqual(d.map((x) => [x.id, x.provider]), [["part", SHOP], ["slot", "https://mendwell-agentic.vercel.app"], ["screen", SHOP]]);
  assert.equal(waitExamples({ shop: "http://127.0.0.1:8802" })[0].provider, "http://127.0.0.1:8802");
  for (const x of d) assert.ok(x.title && x.field && x.op && Number.isFinite(x.value));
});

test("a demo wait takes a demo item that is out of stock, never a real one", () => {
  const items = [
    { key: "BAT-1", values: { stock: 0 } },
    { key: "DEMO-A-01", values: { stock: 3 } },
    { key: "DEMO-A-02", values: { stock: 0 } },
    { key: "DEMO-A-03", values: { stock: 0 } },
  ];
  assert.equal(pickDemoItem(items, "stock", () => 0).key, "DEMO-A-02");
  assert.equal(pickDemoItem(items, "stock", () => 0.99).key, "DEMO-A-03");
  assert.equal(pickDemoItem(items.slice(0, 2), "stock"), null);
  assert.equal(pickDemoItem([], "stock"), null);
});

test("people see names, not item codes, for the demo part", () => {
  assert.equal(itemName("DEMO-PXL7A-03"), "Pixel 7a battery");
  assert.equal(itemName("BAT-OP11-01"), "BAT-OP11-01");
});

test("the journey is waiting, then alert, then done or unknown", () => {
  assert.equal(stage([]), "waiting");
  assert.equal(stage([{ id: "e1", latestAttempt: null }]), "alert");
  assert.equal(stage([{ id: "e1", latestAttempt: { status: "cancelled" } }]), "alert");
  assert.equal(stage([{ id: "e1", latestAttempt: { status: "confirmed", providerReference: "R" } }]), "done");
  assert.equal(stage([{ id: "e1", latestAttempt: { status: "unknown" } }]), "unknown");
  // A later alert never takes back a finished journey.
  assert.equal(stage([{ id: "e2", latestAttempt: null }, { id: "e1", latestAttempt: { status: "confirmed" } }]), "done");
});

test("an example's words are used only for the very wait it describes", () => {
  const list = waitExamples({});
  const watch = (over) => ({ provider: { origin: SHOP }, field: "stock", op: "gt", value: 0, itemValue: "DEMO-PXL7A-01", ...over });
  assert.equal(matchExample(watch(), list)?.id, "part");
  for (const over of [{ field: "price" }, { value: 5 }, { op: "lt" }, { itemValue: "BAT-PXL7A-01" }]) assert.equal(matchExample(watch(over), list), null, JSON.stringify(over));
  const slot = { provider: { origin: list[1].provider }, field: "days_to_next_slot", op: "lte", value: 2, itemValue: "battery" };
  assert.equal(matchExample(slot, list)?.id, "slot");
  assert.equal(matchExample({ ...slot, itemValue: "screen" }, list), null);
});

test("the watch block comes from the provider's own declaration, for a read that has the field", () => {
  const watch = { feed_url: SHOP + "/f.json", item_key: "sku", safe_fields: [{ name: "stock", type: "integer" }] };
  const decl = { provider: { origin: SHOP }, capabilities: [{ action_name: "buy", effect: "irreversible", watch }, { action_name: "read", effect: "read", watch }] };
  assert.equal(watchBlock(decl, SHOP, "stock"), watch);
  assert.equal(watchBlock(decl, SHOP, "price"), null);
  assert.equal(watchBlock(decl, "https://other.example", "stock"), null);
  for (const bad of [null, {}, { provider: { origin: SHOP }, capabilities: "x" }]) assert.equal(watchBlock(bad, SHOP, "stock"), null);
});

test("the proxy passes the two new routes with the visitor's workspace, and only as POST", async () => {
  const env = { BACKEND_URL: "https://api.example", BACKEND_AUTH: "k" };
  const cookie = "w3g_ws=" + "A".repeat(43);
  for (const path of ["watches/wat_aaaaaaaaaaaa/demo-restock", "stats/step"]) {
    let sent;
    const req = new Request("https://w3gent.example/api/" + path, { method: "POST", headers: { cookie, origin: "https://w3gent.example" }, body: "{}" });
    const r = await proxyApi(req, path, { env, fetchImpl: async (url, init) => ((sent = { url: String(url), init }), new Response("{}")) });
    assert.equal(r.status, 200, path);
    assert.equal(sent.url, "https://api.example/" + path);
    assert.equal(sent.init.headers["x-workspace-secret"], "A".repeat(43));
    assert.equal((await proxyApi(new Request("https://w3gent.example/api/" + path, { headers: { cookie } }), path, { env })).status, 404);
  }
  assert.equal(routeTimeout("POST", "watches/wat_aaaaaaaaaaaa/demo-restock"), 25000);
});

test("the three pages exist, and the front door shows waiting to a new visitor", () => {
  for (const p of ["wait/page.tsx", "wait/new/page.tsx", "wait/[id]/page.tsx"]) assert.ok(existsSync(new URL("../src/app/app/" + p, import.meta.url)), p);
  assert.match(readFileSync(new URL("../src/app/app/page.tsx", import.meta.url), "utf8"), /WaitDoor/);
});
