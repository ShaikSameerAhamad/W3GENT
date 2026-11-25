import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDeclaration, fetchDeclaration, reuseFor, frameAncestorsFor, REUSE, EFFECTS } from "../src/declaration.js";

const community = (p) => JSON.parse(readFileSync(new URL("../../community/" + p, import.meta.url), "utf8"));
const VOLT = community("examples/voltparts.w3gent.json");
const MEND = community("examples/mendwell.w3gent.json");
const clone = (v) => JSON.parse(JSON.stringify(v));
const withCap = (cap) => ({ ...clone(VOLT), capabilities: [cap] });
const refused = (decl, opts) => assert.equal(parseDeclaration(decl, opts).ok, false, JSON.stringify(decl.capabilities?.[0]));

test("both community examples parse", () => {
  for (const d of [VOLT, MEND]) {
    const r = parseDeclaration(d);
    assert.equal(r.ok, true, r.reason);
    assert.equal(r.declaration.provider.origin, d.provider.origin);
    assert.equal(r.declaration.provider.networkUrl, d.provider.network_url);
  }
  const r = parseDeclaration(VOLT);
  assert.equal(r.declaration.capabilities.get_part_availability.embedOrigins, "*");
  assert.deepEqual(r.declaration.capabilities.reserve_part.embedOrigins, ["https://w3gent-embed-test.vercel.app", "https://w3gent.vercel.app"]);
  assert.equal(r.declaration.capabilities.get_part_availability.watch.item_key, "sku");
});

test("the schema's enums and required lists match the parser's constants", () => {
  const schema = community("schemas/capabilities.v1.schema.json");
  const cap = schema.$defs.capability;
  assert.deepEqual(cap.properties.reuse.enum, REUSE);
  assert.deepEqual(cap.properties.effect.enum, EFFECTS);
  assert.deepEqual(REUSE, ["none", "read", "write"]);
  assert.deepEqual(EFFECTS, ["read", "write", "irreversible"]);
  assert.deepEqual(cap.required, ["action_name", "effect", "reuse"]);
  assert.equal(schema.properties.version.const, "w3gent.capabilities/v1");
});

test('"*" is refused for write reuse; write reuse on a read effect is refused; bad origins are refused; at most 20; loopback only when allowed', () => {
  refused(withCap({ action_name: "a", effect: "irreversible", reuse: "write", embed_origins: "*" }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "write" }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: ["https://x.test/path"] }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: ["javascript:alert(1)"] }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: ["http://example.com"] }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: Array.from({ length: 21 }, (_, i) => `https://h${i}.test`) }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "maybe" }));
  refused(withCap({ action_name: "Bad-Name", effect: "read", reuse: "read" }));
  refused({ ...clone(VOLT), version: "w3gent.capabilities/v2" });
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: ["http://127.0.0.1:8803"] }));
  assert.equal(parseDeclaration(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: ["http://127.0.0.1:8803"] }), { allowLoopback: true }).ok, true);
  const ok = parseDeclaration(withCap({ action_name: "a", effect: "read", reuse: "read" }));
  assert.deepEqual(ok.declaration.capabilities.a.embedOrigins, [], "an omitted list means []");
});

test("a watch block on a write action is refused; min_poll_interval_seconds below 60 is refused", () => {
  const watch = clone(VOLT.capabilities[0].watch);
  refused(withCap({ action_name: "a", effect: "irreversible", reuse: "write", embed_origins: ["https://x.test"], watch }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", watch: { ...watch, min_poll_interval_seconds: 30 } }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", watch: { ...watch, feed_url: "http://x.test/feed" } }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", watch: { ...watch, safe_fields: [{ name: "stock", type: "object" }] } }));
});

// A fake web: URL → Response or a function returning one / throwing.
function web(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = routes[String(url)];
    if (!r) return new Response("not found", { status: 404 });
    return typeof r === "function" ? r(init) : r.clone();
  };
  return { calls, fetchImpl };
}
const FILE = "https://voltparts-agentic.vercel.app/.well-known/w3gent.json";
const json = (v, status = 200) => new Response(typeof v === "string" ? v : JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

test("fetch outcomes", async () => {
  const origin = "https://voltparts-agentic.vercel.app";
  const declared = web({ [FILE]: json(VOLT) });
  const got = await fetchDeclaration(origin, { fetchImpl: declared.fetchImpl });
  assert.equal(got.status, "declared");
  assert.equal(declared.calls[0].url, FILE);
  assert.equal(declared.calls[0].init.headers.origin, "https://w3gent.vercel.app");
  assert.equal(declared.calls[0].init.credentials, undefined, "no cookies option is passed");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({}).fetchImpl })).status, "none");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json("gone", 410) }).fetchImpl })).status, "none");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json("{not json") }).fetchImpl })).status, "invalid");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json({ version: "nope" }) }).fetchImpl })).status, "invalid");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: new Response(null, { status: 302, headers: { location: "https://evil.test/" } }) }).fetchImpl })).status, "invalid");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json("no", 403) }).fetchImpl })).status, "invalid");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json("busy", 503) }).fetchImpl })).status, "unavailable");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json("slow down", 429) }).fetchImpl })).status, "unavailable");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: () => { throw new TypeError("network"); } }).fetchImpl })).status, "unavailable");
  const hang = (_init) => new Promise((_, reject) => _init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: hang }).fetchImpl, timeoutMs: 20 })).status, "unavailable");
  assert.equal((await fetchDeclaration(origin, { fetchImpl: web({ [FILE]: json("x".repeat(70000)) }).fetchImpl })).status, "invalid");
  assert.equal((await fetchDeclaration("http://127.0.0.1:8802", { fetchImpl: web({}).fetchImpl })).status, "invalid", "loopback needs the flag");
});

const NET = "https://voltparts-agentic.vercel.app/parts_supply";
const declared = { status: "declared", declaration: parseDeclaration(VOLT).declaration };

test("reuseFor applies every basis", () => {
  assert.deepEqual(reuseFor({ actionName: "get_part_availability", effect: "read" }, declared, NET), { reuse: "read", embedOrigins: "*", basis: "declared" });
  assert.deepEqual(reuseFor({ actionName: "reserve_part", effect: "irreversible" }, declared, NET), { reuse: "write", embedOrigins: ["https://w3gent-embed-test.vercel.app", "https://w3gent.vercel.app"], basis: "declared" });
  assert.deepEqual(reuseFor({ actionName: "reserve_part", effect: "read" }, declared, NET), { reuse: "none", embedOrigins: [], basis: "effect_mismatch" });
  assert.deepEqual(reuseFor({ actionName: "get_parts_catalog", effect: "read" }, declared, NET), { reuse: "none", embedOrigins: [], basis: "not_declared" });
  assert.deepEqual(reuseFor({ actionName: "get_parts_catalog", effect: "read" }, { status: "none" }, NET), { reuse: "read", embedOrigins: "*", basis: "default" });
  assert.deepEqual(reuseFor({ actionName: "reserve_part", effect: "irreversible" }, { status: "none" }, NET), { reuse: "none", embedOrigins: [], basis: "default" });
  assert.deepEqual(reuseFor({ actionName: "get_part_availability", effect: "read" }, { status: "invalid", reason: "x" }, NET), { reuse: "none", embedOrigins: [], basis: "declaration_invalid" });
  assert.deepEqual(reuseFor({ actionName: "get_part_availability", effect: "read" }, { status: "unavailable", reason: "timeout" }, NET), { reuse: "none", embedOrigins: [], basis: "declaration_unavailable" });
  assert.deepEqual(reuseFor({ actionName: "get_parts_catalog", effect: "read" }, declared, "https://voltparts-agentic.vercel.app/other"), { reuse: "read", embedOrigins: "*", basis: "other_network" });
  // A declared "write" on an action whose bridge effect and declared effect are both read can't exist
  // (the parser refuses it); a declared write action listed with a matching effect stays write.
  const readOnly = parseDeclaration(withCap({ action_name: "peek", effect: "read", reuse: "read", embed_origins: ["https://a.test"] }));
  assert.deepEqual(reuseFor({ actionName: "peek", effect: "read" }, { status: "declared", declaration: readOnly.declaration }, NET), { reuse: "read", embedOrigins: ["https://a.test"], basis: "declared" });
});

test('frameAncestorsFor intersects, and "*" yields the other side', () => {
  assert.equal(frameAncestorsFor("*", "*"), "*");
  assert.deepEqual(frameAncestorsFor("*", ["https://a.test"]), ["https://a.test"]);
  assert.deepEqual(frameAncestorsFor(["https://a.test", "https://b.test"], "*"), ["https://a.test", "https://b.test"]);
  assert.deepEqual(frameAncestorsFor(["https://a.test", "https://b.test"], ["https://b.test", "https://c.test"]), ["https://b.test"]);
  assert.deepEqual(frameAncestorsFor(["https://a.test"], []), []);
});

test("final review: reuse read on a write action never makes it reusable, and \"*\" needs a read effect", () => {
  refused(withCap({ action_name: "a", effect: "irreversible", reuse: "read", embed_origins: "*" }));
  refused(withCap({ action_name: "a", effect: "write", reuse: "read", embed_origins: "*" }));
  const d = parseDeclaration(withCap({ action_name: "buy", effect: "irreversible", reuse: "read", embed_origins: ["https://a.test"] }));
  assert.equal(d.ok, true);
  assert.deepEqual(reuseFor({ actionName: "buy", effect: "irreversible" }, { status: "declared", declaration: d.declaration }, NET), { reuse: "none", embedOrigins: [], basis: "declared" });
});

// Plan 6 Task 1: a watched feed stays on the provider's own origin; schema and parser agree.
test("a watch feed on another origin is refused", () => {
  const watch = { ...JSON.parse(JSON.stringify(VOLT.capabilities[0].watch)), feed_url: "https://elsewhere.test/feed.json" };
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", watch }));
  const ok = parseDeclaration(withCap({ action_name: "a", effect: "read", reuse: "read", watch: { ...watch, feed_url: VOLT.provider.origin + "/api/public/availability.json" } }));
  assert.equal(ok.ok, true);
});

test("a loopback feed only with allowLoopback", () => {
  const decl = { version: "w3gent.capabilities/v1", provider: { name: "Shop", origin: "http://127.0.0.1:8802", network_url: "http://127.0.0.1:8802/fixture_shop" }, capabilities: [{ action_name: "get_stock", effect: "read", reuse: "read", watch: { feed_url: "http://127.0.0.1:8802/api/stock.json", item_key: "sku", safe_fields: [{ name: "stock", type: "integer" }], min_poll_interval_seconds: 60 } }] };
  assert.equal(parseDeclaration(decl).ok, false);
  assert.equal(parseDeclaration(decl, { allowLoopback: true }).ok, true);
  const elsewhere = JSON.parse(JSON.stringify(decl));
  elsewhere.capabilities[0].watch.feed_url = "http://127.0.0.1:9999/api/stock.json";
  assert.equal(parseDeclaration(elsewhere, { allowLoopback: true }).ok, false, "another port is another origin");
});

test("the schema and parser agree on empty names and duplicate embed origins", () => {
  const schema = JSON.parse(readFileSync(new URL("../../community/schemas/capabilities.v1.schema.json", import.meta.url), "utf8"));
  const p = schema.$defs.capability.properties;
  assert.equal(p.name.minLength, 1);
  assert.equal(p.description.minLength, 1);
  assert.equal(p.embed_origins.oneOf[1].uniqueItems, true);
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", name: "" }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", description: "" }));
  refused(withCap({ action_name: "a", effect: "read", reuse: "read", embed_origins: ["https://a.test", "https://a.test"] }));
  const watchSchema = JSON.parse(readFileSync(new URL("../../community/schemas/watch-condition.v1.schema.json", import.meta.url), "utf8"));
  assert.deepEqual(watchSchema.properties.op.enum, ["gt", "gte", "equals", "lte", "lt"]);
  assert.deepEqual(watchSchema.required, ["field", "op", "value"]);
});
