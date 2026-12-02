// O2 Task 12: Drift Guard in the browser — the provider's files compared with the fingerprints the
// watch saved when it started.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { driftCheck } from "../src/lib/agentic/drift.js";
import { sha256Hex } from "../src/lib/agentic/inspect.js";
import { buildSnapshot } from "../src/lib/agentic/snapshot.js";

const fx = (f) => readFileSync(new URL("./fixtures/voltparts/" + f, import.meta.url), "utf8");
const MANIFEST = fx("agent-manifest.json");
const NETWORK = fx("parts_supply.network.json");
const BASE = "https://voltparts-agentic.vercel.app";
const DECL = JSON.stringify({ version: "w3gent.capabilities/v1", provider: { name: "VoltParts", origin: BASE } });
const runtime = { parseHocon: JSON.parse, AgentNetwork: class {}, validateNetwork: () => ({ errors: [] }) };
const ask = async () => true;

function web({ manifest = MANIFEST, network = NETWORK, decl = DECL, down = false } = {}) {
  return async (url) => {
    if (down) throw new TypeError("offline");
    const u = String(url);
    if (u === BASE + "/agent-manifest.json") return new Response(manifest, { status: 200 });
    if (u === BASE + "/parts_supply.network.json") return new Response(network, { status: 200 });
    if (u === BASE + "/.well-known/w3gent.json") return decl === null ? new Response("no", { status: 404 }) : new Response(decl, { status: 200 });
    return new Response("no", { status: 404 });
  };
}
async function saved(over = {}) {
  return {
    networkUrl: BASE + "/parts_supply",
    manifestHash: await sha256Hex(MANIFEST),
    networkHash: await sha256Hex(NETWORK),
    declarationHash: await sha256Hex(DECL),
    snapshot: buildSnapshot(JSON.parse(MANIFEST), JSON.parse(NETWORK), "parts_supply"),
    savedAt: "2026-12-01T00:00:00.000Z",
    ...over,
  };
}
const watch = (drift) => ({ id: "wat_aaaaaaaaaaaa", provider: { name: "VoltParts", origin: BASE }, drift });

test("no drift saved is none", async () => {
  assert.deepEqual(await driftCheck(watch(null), { ask, fetchImpl: web(), runtime }), { status: "none" });
});

test("same hashes are same", async () => {
  const r = await driftCheck(watch(await saved()), { ask, fetchImpl: web(), runtime });
  assert.deepEqual(r, { status: "same", declarationHash: await sha256Hex(DECL) });
});

test("a changed network lists the snapshot's changes", async () => {
  const net = JSON.parse(NETWORK);
  net.tools.push({ name: "returns_desk", function: { description: "Handles returns." }, instructions: "x" });
  const r = await driftCheck(watch(await saved()), { ask, fetchImpl: web({ network: JSON.stringify(net) }), runtime });
  assert.equal(r.status, "changed");
  assert.ok(r.lines.includes("Added agent returns_desk"), r.lines.join(" | "));
  // A text-only change the snapshot doesn't explain still says which file changed.
  const cosmetic = await driftCheck(watch(await saved()), { ask, fetchImpl: web({ manifest: JSON.stringify(JSON.parse(MANIFEST)) }), runtime });
  assert.deepEqual(cosmetic.lines, ["Changed its agent manifest"]);
  const noSnapshot = await driftCheck(watch(await saved({ snapshot: null })), { ask, fetchImpl: web({ network: JSON.stringify(net) }), runtime });
  assert.deepEqual(noSnapshot.lines, ["Changed its network file"]);
});

test("a changed declaration adds its line", async () => {
  const r = await driftCheck(watch(await saved()), { ask, fetchImpl: web({ decl: DECL.replace("VoltParts", "VoltParts Pro") }), runtime });
  assert.deepEqual(r.lines, ["Changed its W3GENT declaration"]);
  assert.equal(r.declarationHash, await sha256Hex(DECL.replace("VoltParts", "VoltParts Pro")));
  const gone = await driftCheck(watch(await saved()), { ask, fetchImpl: web({ decl: null }), runtime });
  assert.deepEqual(gone.lines, ["Changed its W3GENT declaration"]);
  assert.equal(gone.declarationHash, null);
});

test("unreadable files are unavailable", async () => {
  assert.deepEqual(await driftCheck(watch(await saved()), { ask, fetchImpl: web({ down: true }), runtime }), { status: "unavailable" });
  assert.deepEqual(await driftCheck(watch(await saved()), { ask: async () => false, fetchImpl: web(), runtime }), { status: "unavailable" });
});

// O2 final review: a runtime that fails to load never leaves the alert silently stuck.
test("a runtime that can't load is unavailable, not a stall", async () => {
  const r = await driftCheck(watch(await saved()), { ask, fetchImpl: web(), loadRuntime: async () => Promise.reject(new Error("no runtime")) });
  assert.deepEqual(r, { status: "unavailable" });
});
