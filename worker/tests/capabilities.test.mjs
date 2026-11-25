import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { env, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, CATALOG, BRIDGE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);

test("a catalog is stored with the reuse its declaration allows", async () => {
  const e = env();
  serve({ decl: VOLT_DECL });
  const { r, caps } = await siteWithCapabilities(e);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.declaration, { status: "declared" });
  assert.match(caps.get_part_availability.id, /^cap_[0-9a-f]{12}$/);
  assert.equal(caps.get_part_availability.reuse, "read");
  assert.equal(caps.get_part_availability.embedOrigins, "*");
  assert.equal(caps.get_part_availability.basis, "declared");
  assert.equal(caps.get_part_availability.watch.item_key, "sku");
  assert.equal(caps.get_part_availability.providerName, "VoltParts Agent");
  assert.equal(caps.get_part_availability.bridgeUrl, BRIDGE);
  assert.equal(caps.get_part_availability.siteVerified, false);
  assert.equal(caps.get_part_availability.shares, 0);
  assert.equal(caps.reserve_part.reuse, "write");
  assert.equal(caps.get_parts_catalog.reuse, "none");
  assert.equal(caps.get_parts_catalog.basis, "not_declared");
  const list = (await call(e, "GET", "/capabilities")).json.capabilities;
  assert.equal(list.length, 3);
  const activity = (await call(e, "GET", "/activity")).json.items;
  assert.ok(activity.some((a) => a.kind === "capability.read"));
});

test("without a declaration, reads are reusable by default and writes aren't; a timeout makes everything off", async () => {
  const e = env();
  serve({ decl: null });
  const { r, caps } = await siteWithCapabilities(e);
  assert.deepEqual(r.json.declaration, { status: "none" });
  assert.equal(caps.get_parts_catalog.reuse, "read");
  assert.equal(caps.get_parts_catalog.basis, "default");
  assert.equal(caps.reserve_part.reuse, "none");
  const e2 = env();
  serve({ decl: "timeout" });
  const t = await siteWithCapabilities(e2);
  assert.equal(t.r.json.declaration.status, "unavailable");
  assert.ok(Object.values(t.caps).every((c) => c.reuse === "none" && c.basis === "declaration_unavailable"));
});

test("a bridge URL on another origin, a bad name or an oversized schema is invalid_capabilities", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { site } = await siteWithCapabilities(e);
  const post = (body) => call(e, "POST", `/sites/${site.id}/capabilities`, { body });
  const base = { bridgeUrl: BRIDGE, providerName: "VoltParts", catalog: CATALOG };
  for (const bad of [
    { ...base, bridgeUrl: "https://evil.test/bridge/action-bridge.html" },
    { ...base, catalog: [{ ...CATALOG[0], name: "Bad Name" }] },
    { ...base, catalog: [{ ...CATALOG[0], effect: "delete" }] },
    { ...base, catalog: [{ ...CATALOG[0], inputSchema: { type: "object", description: "x".repeat(9000) } }] },
    { ...base, catalog: Array.from({ length: 101 }, (_, i) => ({ ...CATALOG[0], name: "a" + i })) },
    { ...base, catalog: "nope" },
    { ...base, providerName: 7 },
  ]) {
    const r = await post(bad);
    assert.equal(r.status, 400, JSON.stringify(bad).slice(0, 120));
    assert.equal(r.json.reason, "invalid_capabilities");
  }
});

test("re-reading replaces the site's rows", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { site, caps } = await siteWithCapabilities(e);
  const r = await call(e, "POST", `/sites/${site.id}/capabilities`, { body: { bridgeUrl: BRIDGE, providerName: "VoltParts", catalog: [CATALOG[1]] } });
  assert.equal(r.json.capabilities.length, 1);
  assert.equal(r.json.capabilities[0].id, caps.get_part_availability.id, "a capability keeps its id across re-reads");
  assert.equal((await call(e, "GET", "/capabilities")).json.capabilities.length, 1);
});

test("another workspace can't read or write them", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { site } = await siteWithCapabilities(e);
  await call(e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(e, "GET", "/capabilities", { secret: S2 })).json.capabilities.length, 0);
  const r = await call(e, "POST", `/sites/${site.id}/capabilities`, { secret: S2, body: { bridgeUrl: BRIDGE, providerName: "x", catalog: CATALOG } });
  assert.equal(r.status, 404);
});

test("capability reads are limited per workspace per day", async () => {
  serve({ decl: VOLT_DECL });
  const e = env({ WS_CAPABILITY_READS_DAY: "1" });
  const { site } = await siteWithCapabilities(e);
  const r = await call(e, "POST", `/sites/${site.id}/capabilities`, { body: { bridgeUrl: BRIDGE, providerName: "x", catalog: CATALOG } });
  assert.equal(r.status, 429);
});
