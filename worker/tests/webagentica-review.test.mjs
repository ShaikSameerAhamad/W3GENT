// Plan 7b final review: the signed index under concurrency and bad entries, summary CPU, listed
// rows on transient failures, honest fetch reasons, and the activity chain at scale.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { jcs } from "../src/jcs.js";
import { buildIndexContent } from "../src/signed-index.js";
import { verifyPackage, summarise } from "../src/agent-pkg.js";
import { checkListedPackages, checkPackageUrl } from "../src/packages.js";
import { recordActivity, verifyChain } from "../src/activity.js";
import { env, S1, callWorker } from "./helpers.mjs";
import worker from "../src/index.js";
import { buildPackage, defaultFiles } from "./pkg-helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const enc = new TextEncoder();
const NOW = "2026-11-26T10:00:00.000Z";

async function listedRow(e, origin, summary, { url = origin + "/agent.pkg", status = "verified" } = {}) {
  await e.DB.prepare("INSERT OR IGNORE INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?)")
    .bind("lst_" + Math.random().toString(16).slice(2, 14), origin, "net", origin + "/net", origin, "S", "d", "ws_x", "listed", NOW, NOW, "[]", NOW).run();
  await e.DB.prepare("INSERT INTO package_checks(id, workspace_id, origin, package_url, status, reason, summary_json, digest, archive_sha256, signer_fingerprint, checked_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .bind("pkc_" + Math.random().toString(16).slice(2, 14), "", origin, url, status, null, JSON.stringify({ packageId: "org.example.shop", name: "Shop", version: "1.0.0", description: "Finds parts.", publisher: { id: "ex", name: "Example" }, ...summary }), "d".repeat(64), "a".repeat(64), "sha256:" + "f".repeat(64), NOW).run();
}

test("two requests that see a change at the same moment publish one version with one issued_at and one content", async () => {
  const e = env();
  await listedRow(e, "https://alpha.example", {});
  const first = await buildIndexContent(e.DB, NOW);
  await listedRow(e, "https://beta.example", { packageId: "org.example.beta" });
  const [a, b] = await Promise.all([buildIndexContent(e.DB, "2026-11-26T11:00:00.000Z"), buildIndexContent(e.DB, "2026-11-26T11:00:00.500Z")]);
  assert.equal(a.version, "1.2");
  assert.equal(jcs(a), jcs(b), "the same version, the same bytes");
  assert.notEqual(first.version, a.version);
  // A later request still serves exactly what was published.
  assert.equal(jcs(await buildIndexContent(e.DB, "2026-11-26T12:00:00.000Z")), jcs(a));
});

test("an entry a WebAgentica reader would refuse is left out, and duplicates are dropped", async () => {
  const e = env();
  await listedRow(e, "https://good.example", { packageId: "org.example.good" });
  await listedRow(e, "https://lines.example", { packageId: "org.example.lines", description: "line1\nline2" });
  await listedRow(e, "https://semver.example", { packageId: "org.example.semver", version: "not-semver" });
  await listedRow(e, "https://pubid.example", { packageId: "org.example.pubid", publisher: { id: 7, name: "X" } });
  await listedRow(e, "https://copy.example", { packageId: "org.example.good" }, { url: "https://copy.example/agent.pkg" });
  await listedRow(e, "https://port.example", { packageId: "org.example.port" }, { url: "https://port.example:8443/agent.pkg" });
  const c = await buildIndexContent(e.DB, NOW);
  assert.equal(c.entries.length, 1, "only one copy of org.example.good, and nothing else");
  const ids = c.entries.map((x) => `${x.package_id}@${x.version}`);
  assert.equal(new Set(ids).size, ids.length, "no duplicate package_id@version");
  assert.deepEqual(c.entries.map((x) => x.package_id).sort(), ["org.example.good"]);
  const control = new RegExp("[" + String.fromCharCode(0) + "-" + String.fromCharCode(0x1f) + String.fromCharCode(0x7f) + "-" + String.fromCharCode(0x9f) + String.fromCharCode(0x2028) + String.fromCharCode(0x2029) + "]");
  for (const x of c.entries) for (const v of [x.name, x.description, x.publisher.name]) assert.doesNotMatch(v, control);
});

test("names and descriptions are cut by code points, never splitting a character", async () => {
  const e = env();
  await listedRow(e, "https://emoji.example", { description: "😀".repeat(400) });
  const [x] = (await buildIndexContent(e.DB, NOW)).entries;
  assert.equal([...x.description].length, 300);
  assert.doesNotMatch(x.description, /[\ud800-\udbff]$/);
});

test("a tool contract over 64 KiB is not parsed, and many tools on one big file stay cheap", async () => {
  const big = { spec_version: "0.1", id: "t", side_effects: "write", domains: ["x.example"], pad: "x".repeat(1400 * 1024) };
  const files = defaultFiles({ manifest: { tools: Array.from({ length: 50 }, (_, i) => ({ id: "t" + i, path: "tools/big.tool.json" })) }, extraFiles: { "tools/big.tool.json": big } });
  const r = await verifyPackage(await buildPackage({ files }));
  assert.equal(r.status, "verified");
  assert.ok(r.summary.tools.every((t) => t.sideEffects === null && t.domains.length === 0), "the oversize contract is ignored");
  const m = new Map([["MANIFEST.agent", enc.encode(JSON.stringify({ tools: [{ id: "a", path: "x.json" }], policy: "x.json" }))], ["x.json", enc.encode(JSON.stringify({ side_effects: "read", domains: ["d"] }))]]);
  assert.equal(summarise(m).tools[0].sideEffects, "read");
});

test("a listed site keeps its rows when a check can't run now, and loses them on a definite answer", async () => {
  const e = env();
  const pkg = await buildPackage();
  let mode = "ok";
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (mode === "page503" && u.endsWith("/")) return new Response("down", { status: 503 });
    if (mode === "nolinks" && u.endsWith("/")) return new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } });
    if (u === "https://alpha.example/") return new Response('<link rel="agent-package" href="/agent.pkg">', { status: 200, headers: { "content-type": "text/html" } });
    if (mode === "pkgtimeout" && u.endsWith(".pkg")) throw new TypeError("network down");
    if (u === "https://alpha.example/agent.pkg") return new Response(pkg, { status: 200 });
    return new Response("no", { status: 404 });
  };
  const count = async () => Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM package_checks WHERE workspace_id='' AND status='verified'").first()).n);
  await checkListedPackages(e.DB, "https://alpha.example", NOW, e);
  assert.equal(await count(), 1);
  mode = "page503";
  await checkListedPackages(e.DB, "https://alpha.example", NOW, e);
  assert.equal(await count(), 1, "a page that can't be read now keeps the rows");
  mode = "pkgtimeout";
  await checkListedPackages(e.DB, "https://alpha.example", NOW, e);
  assert.equal(await count(), 1, "a package that can't be fetched now keeps the rows");
  mode = "nolinks";
  await checkListedPackages(e.DB, "https://alpha.example", NOW, e);
  assert.equal(await count(), 0, "a page that links no package is a definite answer");
});

test("a listed site with several links checks only its first package", async () => {
  const e = env();
  const pkg = await buildPackage();
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u === "https://alpha.example/") return new Response('<link rel="agent-package" href="/a.agent.pkg"><link rel="agent-package" href="/b.agent.pkg">', { status: 200, headers: { "content-type": "text/html" } });
    return new Response(pkg, { status: 200 });
  };
  await checkListedPackages(e.DB, "https://alpha.example", NOW, e);
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM package_checks WHERE workspace_id=''").first()).n), 1);
});

test("a listed check reports a subrequest limit so the recheck can stop", async () => {
  const e = env();
  globalThis.fetch = async () => {
    throw new Error("Too many subrequests.");
  };
  const r = await checkListedPackages(e.DB, "https://alpha.example", NOW, e);
  assert.equal(r.stop, true);
});

test("fetch failures say what happened: 5xx and 429 are unavailable, a redirect or other HTTP error is not a bad zip", async () => {
  const e = env();
  const reply = (status, headers = {}) => async () => new Response("x", { status, headers });
  globalThis.fetch = reply(503);
  assert.deepEqual(await checkPackageUrl("https://a.example/agent.pkg", e), { status: "unavailable", reason: "http_error" });
  globalThis.fetch = reply(429);
  assert.equal((await checkPackageUrl("https://a.example/agent.pkg", e)).status, "unavailable");
  globalThis.fetch = reply(302, { location: "https://cdn.example/agent.pkg" });
  assert.deepEqual(await checkPackageUrl("https://a.example/agent.pkg", e), { status: "invalid", reason: "package_redirects" });
  globalThis.fetch = reply(403);
  assert.deepEqual(await checkPackageUrl("https://a.example/agent.pkg", e), { status: "invalid", reason: "package_http_error" });
});

test("the chain has an index for its lookup, and verify checks only the newest records it's asked to", async () => {
  const e = env();
  const idx = await e.DB.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='activity' AND sql LIKE '%workspace_id%id%'").all();
  assert.ok(idx.results.some((r) => r.name === "activity_chain"), "activity_chain index");
  const ws = (await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 })).json.workspaceId;
  for (let i = 0; i < 5; i++) await recordActivity(e.DB, ws, "test.n", { i }, NOW);
  const all = await verifyChain(e.DB, ws);
  assert.equal(all.intact, true);
  assert.equal(all.checked, 6);
  const some = await verifyChain(e.DB, ws, { limit: 3 });
  assert.equal(some.intact, true);
  assert.equal(some.checked, 3);
  assert.equal(some.count, 6);
  assert.equal(some.head, all.head);
});
