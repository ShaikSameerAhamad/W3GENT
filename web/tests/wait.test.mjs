// The waiting front door: its pure rules, its proxy routes and its pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import * as wait from "../src/lib/app/wait.js";
const { waitExamples, itemName, stage, matchExample, watchBlock } = wait;
import { proxyApi, routeTimeout } from "../src/server/backend.js";

const SHOP = "https://voltparts-agentic.vercel.app";

test("the examples point at the two demo providers unless the build says otherwise", () => {
  const d = waitExamples({});
  assert.deepEqual(d.map((x) => [x.id, x.provider]), [["part", SHOP], ["slot", "https://mendwell-agentic.vercel.app"], ["screen", SHOP]]);
  assert.equal(waitExamples({ shop: "http://127.0.0.1:8802" })[0].provider, "http://127.0.0.1:8802");
  for (const x of d) assert.ok(x.title && x.field && x.op && Number.isFinite(x.value));
});

test("the part wait is the real sold-out Zorvane 7A battery, never a practice part", () => {
  const part = waitExamples({}).find((x) => x.id === "part");
  assert.equal(part.item, "BAT-PXL7A-01");
  assert.equal(part.demoItem, undefined);
  assert.equal(wait.pickDemoItem, undefined);
  assert.equal(wait.isDemoItem, undefined);
});

test("people see names, not item codes, for the parts the front door waits on", () => {
  assert.equal(itemName("BAT-PXL7A-01"), "Zorvane 7A battery");
  assert.equal(itemName("SCR-PXL7A-01"), "Zorvane 7A screen");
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
  const watch = (over) => ({ provider: { origin: SHOP }, field: "stock", op: "gt", value: 0, itemValue: "BAT-PXL7A-01", ...over });
  assert.equal(matchExample(watch(), list)?.id, "part");
  for (const over of [{ field: "price" }, { value: 5 }, { op: "lt" }, { itemValue: "DEMO-PXL7A-01" }]) assert.equal(matchExample(watch(over), list), null, JSON.stringify(over));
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

test("the proxy passes the step route with the visitor's workspace, only as POST, and has no restock route", async () => {
  const env = { BACKEND_URL: "https://api.example", BACKEND_AUTH: "k" };
  const cookie = "w3g_ws=" + "A".repeat(43);
  for (const path of ["stats/step"]) {
    let sent;
    const req = new Request("https://w3gent.example/api/" + path, { method: "POST", headers: { cookie, origin: "https://w3gent.example" }, body: "{}" });
    const r = await proxyApi(req, path, { env, fetchImpl: async (url, init) => ((sent = { url: String(url), init }), new Response("{}")) });
    assert.equal(r.status, 200, path);
    assert.equal(sent.url, "https://api.example/" + path);
    assert.equal(sent.init.headers["x-workspace-secret"], "A".repeat(43));
    assert.equal((await proxyApi(new Request("https://w3gent.example/api/" + path, { headers: { cookie } }), path, { env })).status, 404);
  }
  // No demo restock route: the shop's own admin is the only way its stock changes.
  const restock = "watches/wat_aaaaaaaaaaaa/demo-restock";
  assert.equal((await proxyApi(new Request("https://w3gent.example/api/" + restock, { method: "POST", headers: { cookie, origin: "https://w3gent.example" }, body: "{}" }), restock, { env, fetchImpl: async () => new Response("{}") })).status, 404);
});

test("the four Waits pages exist, and the Dashboard offers waiting to a new visitor", () => {
  for (const p of ["waits/page.tsx", "waits/new/page.tsx", "waits/[id]/page.tsx", "waits/[id]/alert/[eid]/page.tsx"]) assert.ok(existsSync(new URL("../src/app/(shell)/app/" + p, import.meta.url)), p);
  assert.match(readFileSync(new URL("../src/app/(shell)/page.tsx", import.meta.url), "utf8"), /<Dashboard \/>/);
  assert.match(readFileSync(new URL("../src/components/dashboard/EmptyDashboard.tsx", import.meta.url), "utf8"), /`\/app\/waits\/new\?pick=\$\{PART\.id\}`/);
});

// Final review: the two-site wait builder is the part + slot pair, so Compare may link to it only for those two sites.
test("pairWaitHref links only when the compared sites are the pair's two providers, in either order", () => {
  const ex = wait.waitExamples({ shop: "https://shop.example", repair: "https://repair.example" });
  assert.equal(wait.pairWaitHref(["https://shop.example", "https://repair.example"], ex), "/app/waits/new?pair=1");
  assert.equal(wait.pairWaitHref(["https://repair.example", "https://shop.example"], ex), "/app/waits/new?pair=1");
  assert.equal(wait.pairWaitHref(["https://shop.example", "https://other.example"], ex), null);
  assert.equal(wait.pairWaitHref(["https://a.example", "https://b.example"], ex), null);
  assert.equal(wait.pairWaitHref(["https://shop.example"], ex), null);
});
