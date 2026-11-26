// Plan 7b Task 5: W3GENT's open index of verified packages, as a WebAgentica signed agent index.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { jcs } from "../src/jcs.js";
import { signIndex, verifyIndex, buildIndexContent, keyFingerprint, importSigningKey } from "../src/signed-index.js";
import { checkListedPackages } from "../src/packages.js";
import { resetDiscoveryMemo, DIRECTORY_URL } from "../src/discovery.js";
import { env, callWorker } from "./helpers.mjs";
import { buildPackage } from "./pkg-helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  resetDiscoveryMemo();
});
const enc = new TextEncoder();
const DAY = 86400000;

async function signingEnv(over = {}) {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { e: env({ INDEX_SIGNING_JWK: JSON.stringify(jwk), ...over }), raw };
}
async function listed(e, origin, { packageStatus = "verified", listingStatus = "listed", url = origin + "/agent.pkg", name = "Shop Agent" } = {}) {
  const now = "2026-11-26T10:00:00.000Z";
  await e.DB.prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?)")
    .bind("lst_" + Math.random().toString(16).slice(2, 14), origin, "net", origin + "/net", origin, "Shop", "d", "ws_x", listingStatus, now, now, "[]", now).run();
  await e.DB.prepare("INSERT INTO package_checks(id, workspace_id, origin, package_url, status, reason, summary_json, digest, archive_sha256, signer_fingerprint, checked_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .bind("pkc_" + Math.random().toString(16).slice(2, 14), "", origin, url, packageStatus, null, JSON.stringify({ packageId: "org.example." + new URL(origin).hostname.split(".")[0], name, version: "1.0.0", description: "Finds parts.", publisher: { id: "ex", name: "Example" } }), "d".repeat(64), "a".repeat(64), "sha256:" + "f".repeat(64), now).run();
}

test("the envelope verifies with WebAgentica's transcript and the published key, and not as another content type", async () => {
  const { e, raw } = await signingEnv();
  const key = await importSigningKey(e.INDEX_SIGNING_JWK);
  const content = { index_id: "app.w3gent.index", version: "1.1", title: "W3GENT open index", publisher: { name: "W3GENT" }, issued_at: "2026-11-26T00:00:00Z", expires_at: "2026-12-26T00:00:00Z", entries: [] };
  const env1 = await signIndex(content, key);
  assert.equal(env1.format, "org.webagents:signed-document-v0");
  assert.equal(env1.content_type, "org.webagents:agent-index-v0");
  assert.equal(env1.signature.algorithm, "ed25519");
  assert.equal(env1.signature.key_fingerprint, await keyFingerprint(raw));
  // An independent check with the published transcript.
  const msg = new Uint8Array([...enc.encode("WebAgents signed document v0"), 0, ...enc.encode("org.webagents:agent-index-v0"), 0, ...enc.encode(jcs(content))]);
  const pub = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
  assert.equal(await crypto.subtle.verify({ name: "Ed25519" }, pub, Uint8Array.from(atob(env1.signature.value), (c) => c.charCodeAt(0)), msg), true);
  assert.equal(await verifyIndex(env1, raw), true);
  assert.equal(await verifyIndex({ ...env1, content_type: "org.webagents:policy-bundle-v0" }, raw), false);
  assert.equal(await verifyIndex({ ...env1, content: { ...content, title: "Other" } }, raw), false);
});

test("entries are only verified packages of publicly listed sites, in package_url order", async () => {
  const { e } = await signingEnv();
  await listed(e, "https://zeta.example", { name: "Zeta" });
  await listed(e, "https://alpha.example", { name: "Alpha" });
  await listed(e, "https://hidden.example", { listingStatus: "hidden" });
  await listed(e, "https://unsigned.example", { packageStatus: "unsigned" });
  const c = await buildIndexContent(e.DB, new Date("2026-11-26T12:00:00Z").toISOString());
  assert.deepEqual(c.entries.map((x) => x.package_url), ["https://alpha.example/agent.pkg", "https://zeta.example/agent.pkg"]);
  const x = c.entries[0];
  assert.deepEqual(Object.keys(x).sort(), ["archive_sha256", "description", "digest", "homepage", "name", "package_id", "package_url", "publisher", "signer_fingerprint", "version"]);
  assert.equal(x.homepage, "https://alpha.example");
  assert.deepEqual(x.publisher, { id: "ex", name: "Example" });
  assert.equal(c.index_id, "app.w3gent.index");
  assert.equal(c.title, "W3GENT open index");
});

test("the same entries keep the same version and issued_at; a change grows the version", async () => {
  const { e } = await signingEnv();
  await listed(e, "https://alpha.example");
  const t0 = Date.parse("2026-11-26T12:00:00Z");
  const a = await buildIndexContent(e.DB, new Date(t0).toISOString());
  const b = await buildIndexContent(e.DB, new Date(t0 + 3600000).toISOString());
  assert.equal(a.version, "1.1");
  assert.equal(b.version, a.version);
  assert.equal(b.issued_at, a.issued_at);
  assert.equal(jcs(a), jcs(b));
  await listed(e, "https://beta.example");
  const c = await buildIndexContent(e.DB, new Date(t0 + 7200000).toISOString());
  assert.equal(c.version, "1.2");
  assert.notEqual(c.issued_at, a.issued_at);
  assert.equal(Date.parse(c.expires_at) - Date.parse(c.issued_at), 30 * DAY);
});

test("the version grows within 7 days of expiry", async () => {
  const { e } = await signingEnv();
  const t0 = Date.parse("2026-11-26T12:00:00Z");
  const a = await buildIndexContent(e.DB, new Date(t0).toISOString());
  assert.equal((await buildIndexContent(e.DB, new Date(t0 + 22 * DAY).toISOString())).version, a.version);
  const late = await buildIndexContent(e.DB, new Date(t0 + 24 * DAY).toISOString());
  assert.equal(late.version, "1.2");
});

test("the public route serves a signed index and its key; with no key set it answers 503 index_unavailable", async () => {
  const { e, raw } = await signingEnv();
  const r = await callWorker(worker, e, "GET", "/index/agents");
  assert.equal(r.status, 200, r.text);
  assert.equal(await verifyIndex(r.json, raw), true);
  const k = await callWorker(worker, e, "GET", "/index/agents/key");
  assert.equal(k.status, 200);
  assert.match(k.text, /^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+-----END PUBLIC KEY-----\n$/);
  assert.match(k.headers.get("x-key-fingerprint") || "", /^sha256:[0-9a-f]{64}$/);
  const none = await callWorker(worker, env(), "GET", "/index/agents");
  assert.equal(none.status, 503);
  assert.equal(none.json.reason, "index_unavailable");
});

test("a listed site's packages are checked as public rows", async () => {
  const pkg = await buildPackage();
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u === "https://alpha.example/") return new Response('<link rel="agent-package" href="/agent.pkg">', { status: 200, headers: { "content-type": "text/html" } });
    if (u === "https://alpha.example/agent.pkg") return new Response(pkg, { status: 200 });
    return new Response("no", { status: 404 });
  };
  const { e } = await signingEnv();
  await checkListedPackages(e.DB, "https://alpha.example", "2026-11-26T10:00:00.000Z", e);
  const rows = (await e.DB.prepare("SELECT * FROM package_checks WHERE workspace_id=''").all()).results;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "verified");
  // Checking again replaces the site's public rows rather than adding to them.
  await checkListedPackages(e.DB, "https://alpha.example", "2026-11-27T10:00:00.000Z", e);
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM package_checks WHERE workspace_id=''").first()).n, 1);
});

test("index.json marks guessed network URLs", async () => {
  globalThis.fetch = async (url) => {
    if (String(url) === DIRECTORY_URL) return new Response("| URL | Name | Description | Team | Agent |\n|---|---|---|---|---|\n| https://other.example/ | Other | A site | - | [network](https://other.example/helper.network.json) |", { status: 200 });
    return new Response("no", { status: 404 });
  };
  const r = await callWorker(worker, env(), "GET", "/index");
  const entry = r.json.entries.find((x) => x.url === "https://other.example");
  assert.equal(entry.networkUrlGuessed, true);
});
