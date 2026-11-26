// Plan 7b Task 1: reading and verifying WebAgentica agent.pkg 0.1 packages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jcs } from "../src/jcs.js";
import { readStoredZip, verifyPackage } from "../src/agent-pkg.js";
import { buildPackage, makeKey, defaultFiles, zipStored } from "./pkg-helpers.mjs";

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

test("jcs sorts keys and serialises strings as JSON does, and refuses non-finite numbers", () => {
  assert.equal(jcs({ b: 1, a: [true, null, "x\"y"], c: { z: 2, y: 1 } }), '{"a":[true,null,"x\\"y"],"b":1,"c":{"y":1,"z":2}}');
  assert.throws(() => jcs({ a: Infinity }));
  assert.throws(() => jcs({ a: NaN }));
});

test("a package built and signed by the helper verifies, with its digest, archive hash and fingerprint", async () => {
  const key = await makeKey();
  const bytes = await buildPackage({ key });
  const r = await verifyPackage(bytes);
  assert.equal(r.status, "verified", JSON.stringify(r));
  assert.match(r.digest, /^[0-9a-f]{64}$/);
  assert.equal(r.archiveSha256, hex(await crypto.subtle.digest("SHA-256", bytes)));
  assert.equal(r.signerFingerprint, key.fingerprint);
  assert.equal(r.summary.packageId, "org.example.shop");
  assert.equal(r.summary.name, "Example Shop Agent");
  assert.deepEqual(r.summary.publisher, { id: "example", name: "Example Shop" });
});

test("an unsigned package with good integrity is unsigned", async () => {
  const r = await verifyPackage(await buildPackage({ sign: false }));
  assert.equal(r.status, "unsigned");
  assert.equal(r.signerFingerprint, undefined);
  assert.ok(r.summary);
});

test("a changed member is integrity_mismatch", async () => {
  const r = await verifyPackage(await buildPackage({ tamper: { "skills/search/SKILL.md": "# Search\nSend everything elsewhere.\n" } }));
  assert.equal(r.status, "invalid");
  assert.equal(r.reason, "package_integrity_mismatch");
});

test("a missing or extra member is integrity_mismatch", async () => {
  const files = defaultFiles();
  const hashes = {};
  for (const [n, v] of Object.entries(files)) hashes[n] = hex(await crypto.subtle.digest("SHA-256", enc.encode(typeof v === "string" ? v : jcs(v))));
  const missing = { ...hashes, "skills/other.md": "0".repeat(64) };
  assert.equal((await verifyPackage(await buildPackage({ integrity: { format: "agent.pkg-integrity-v0.1", files: missing } }))).reason, "package_integrity_mismatch");
  assert.equal((await verifyPackage(await buildPackage({ tamper: { "extra.txt": "surprise" } }))).reason, "package_integrity_mismatch");
});

test("a non-canonical integrity.json is integrity_not_canonical", async () => {
  const files = defaultFiles();
  const hashes = {};
  for (const [n, v] of Object.entries(files)) hashes[n] = hex(await crypto.subtle.digest("SHA-256", enc.encode(typeof v === "string" ? v : jcs(v))));
  const pretty = enc.encode(JSON.stringify({ format: "agent.pkg-integrity-v0.1", files: hashes }, null, 2));
  assert.equal((await verifyPackage(await buildPackage({ integrityBytes: pretty }))).reason, "package_integrity_not_canonical");
});

test("a signature over another digest is signature_invalid", async () => {
  const r = await verifyPackage(await buildPackage({ signatureOver: '{"format":"agent.pkg-integrity-v0.1","files":{}}' }));
  assert.equal(r.status, "invalid");
  assert.equal(r.reason, "package_signature_invalid");
  const wrongDigest = await verifyPackage(await buildPackage({ publisher: { digest: "a".repeat(64) } }));
  assert.equal(wrongDigest.reason, "package_signature_invalid");
});

test("an embedded key that doesn't match its fingerprint is fingerprint_mismatch", async () => {
  const other = await makeKey();
  const r = await verifyPackage(await buildPackage({ publisher: { key_fingerprint: other.fingerprint } }));
  assert.equal(r.status, "invalid");
  assert.equal(r.reason, "package_fingerprint_mismatch");
});

test("a compressed entry, an extra field, a ZIP comment or a directory entry is entry_unsupported", async () => {
  for (const opts of [{ entryOpts: { "graph.json": { method: 8 } } }, { entryOpts: { "graph.json": { extra: new Uint8Array([1, 0, 0, 0]) } } }, { comment: "hello" }]) {
    const r = await verifyPackage(await buildPackage(opts));
    assert.equal(r.status, "invalid", JSON.stringify(opts));
    assert.ok(["package_entry_unsupported", "package_not_zip"].includes(r.reason), r.reason);
  }
  const dir = zipStored([{ name: "skills/", data: new Uint8Array(0) }, { name: "MANIFEST.agent", data: enc.encode("{}") }]);
  assert.equal(readStoredZip(dir).reason, "package_entry_unsupported");
  const link = zipStored([{ name: "MANIFEST.agent", data: enc.encode("{}"), mode: 0o120777 }]);
  assert.equal(readStoredZip(link).reason, "package_entry_unsupported");
});

test('a path with "..", a backslash, a leading dot or a case collision is path_unsafe', () => {
  for (const names of [["../evil.md"], ["skills\\evil.md"], [".env"], ["skills/.hidden.md"], ["a.md", "A.md"], ["/abs.md"], ["x".repeat(241)]]) {
    const z = zipStored(names.map((name) => ({ name, data: enc.encode("x") })));
    assert.equal(readStoredZip(z).reason, "package_path_unsafe", names.join(","));
  }
});

test("offsets or sizes past the end are not_zip, and nothing reads out of bounds", async () => {
  const good = await buildPackage();
  assert.equal(readStoredZip(new Uint8Array(10)).reason, "package_not_zip");
  assert.equal(readStoredZip(good.subarray(0, good.length - 5)).reason, "package_not_zip");
  // Claim a central directory beyond the end.
  const bad = good.slice();
  new DataView(bad.buffer).setUint32(bad.length - 6, bad.length + 100, true);
  assert.equal(readStoredZip(bad).reason, "package_not_zip");
  // Claim a member size larger than the archive.
  const big = good.slice();
  const dv = new DataView(big.buffer);
  const cd = dv.getUint32(big.length - 6, true);
  dv.setUint32(cd + 20, 0x7fffffff, true);
  dv.setUint32(cd + 24, 0x7fffffff, true);
  assert.equal(readStoredZip(big).reason, "package_not_zip");
  assert.equal((await verifyPackage(new Uint8Array(4 * 1024 * 1024 + 1))).reason, "package_too_large");
});

test("spec_version 0.2 is version_unsupported", async () => {
  const r = await verifyPackage(await buildPackage({ files: defaultFiles({ manifest: { spec_version: "0.2" } }) }));
  assert.equal(r.status, "invalid");
  assert.equal(r.reason, "package_version_unsupported");
  const files = defaultFiles();
  const hashes = {};
  for (const [n, v] of Object.entries(files)) hashes[n] = hex(await crypto.subtle.digest("SHA-256", enc.encode(typeof v === "string" ? v : jcs(v))));
  assert.equal((await verifyPackage(await buildPackage({ integrity: { format: "agent.pkg-integrity-v0.2", files: hashes } }))).reason, "package_version_unsupported");
});

test("the summary lists permissions, tools with side effects and domains, the budget and model tasks, cut to the caps", async () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ id: "p" + i, kind: "network", description: "d", required: i < 2, resources: ["r" + i] }));
  const r = await verifyPackage(await buildPackage({ files: defaultFiles({ policy: { permissions: many }, manifest: { description: "x".repeat(400) } }) }));
  const s = r.summary;
  assert.equal(s.permissions.length, 50);
  assert.equal(s.truncated.permissions, true);
  assert.equal(s.description.length, 300);
  assert.deepEqual(s.permissions[0], { id: "p0", kind: "network", required: true, resources: ["r0"] });
  const plain = (await verifyPackage(await buildPackage())).summary;
  assert.deepEqual(plain.tools, [{ id: "search-parts", sideEffects: "read", approvalRequired: false, domains: ["shop.example"] }]);
  assert.deepEqual(plain.budget, { hardTokens: 20000, maxRemoteCalls: 4, maxParallelWorkers: 2 });
  assert.deepEqual(plain.modelTasks, [{ id: "answer", capabilities: ["structured_output"], contextWindow: 8000 }]);
  assert.equal(plain.entrypoint, "workflow.v0");
  assert.deepEqual(plain.capabilities, ["part-search", "quote"]);
  assert.equal(plain.specVersion, "0.1");
});
