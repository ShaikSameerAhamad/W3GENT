// Test-only builder of WebAgentica agent.pkg 0.1 archives (stored ZIP, integrity.json, Ed25519
// publisher signature), written from the published spec so no WebAgentica bytes are committed.
// Used by the Worker tests and the browser tests' fixture site.
import { jcs } from "../src/jcs.js";

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b) => hex(await crypto.subtle.digest("SHA-256", b));
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data) => {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

// entries: [{ name, data: Uint8Array, method?, extra?: Uint8Array, mode? }]; opts.comment adds a ZIP comment.
export function zipStored(entries, { comment = "" } = {}) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const extra = e.extra ?? new Uint8Array(0);
    const data = e.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, e.method ?? 0, true);
    local.setUint16(12, 0x21, true); // 1980-01-01
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, extra.length, true);
    parts.push(new Uint8Array(local.buffer), name, extra, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, (3 << 8) | 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(10, e.method ?? 0, true);
    cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint16(30, extra.length, true);
    cd.setUint32(38, ((e.mode ?? 0o100644) << 16) >>> 0, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name, extra);
    offset += 30 + name.length + extra.length + data.length;
  }
  const cdBytes = central.reduce((n, p) => n + p.length, 0);
  const c = enc.encode(comment);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, entries.length, true);
  eocd.setUint16(10, entries.length, true);
  eocd.setUint32(12, cdBytes, true);
  eocd.setUint32(16, offset, true);
  eocd.setUint16(20, c.length, true);
  const all = [...parts, ...central, new Uint8Array(eocd.buffer), c];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function makeKey() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { ...pair, raw, fingerprint: "sha256:" + (await sha256(raw)) };
}

export function defaultFiles(over = {}) {
  return {
    "MANIFEST.agent": {
      spec_version: "0.1",
      package_id: "org.example.shop",
      name: "Example Shop Agent",
      version: "1.0.0",
      description: "Finds parts and quotes them.",
      publisher: { id: "example", name: "Example Shop" },
      created_at: "2026-11-01T00:00:00Z",
      runtime: { api: "agentpkg-runtime-v0", minimum_version: "0.2.0" },
      capabilities: ["part-search", "quote"],
      entrypoint: "workflow.v0",
      graph: "graph.json",
      policy: "policy/policy.json",
      skills: [{ id: "search", version: "1.0.0", path: "skills/search/SKILL.md" }],
      tools: [{ id: "search-parts", path: "tools/search-parts.tool.json" }],
      schemas: [],
      model_requirements: { tasks: [{ id: "answer", capabilities: ["structured_output"], context_window: 8000, preferred_tier: "small" }], routing: "host", fallback_policy: "deny", extensions: {} },
      evals: [],
      attestations: [],
      dependencies: [],
      update: { channel: "stable", locator: null },
      extensions: {},
      ...over.manifest,
    },
    "graph.json": { spec_version: "0.1", nodes: [] },
    "policy/policy.json": {
      spec_version: "0.1",
      permissions: [
        { id: "network.shop", kind: "network", description: "Search the shop", required: true, resources: ["shop.example"] },
        { id: "wallet.payment", kind: "personal.read", description: "Pay", required: false, resources: ["wallet.payment_method"] },
      ],
      budget: { estimated_tokens: 1000, hard_tokens: 20000, max_remote_calls: 4, max_calls_per_tool: { "search-parts": 2 }, max_parallel_workers: 2, estimated_cost_usd: null, approval_threshold_tokens: null },
      ...over.policy,
    },
    "tools/search-parts.tool.json": { spec_version: "0.1", id: "search-parts", version: "1.0.0", description: "Search parts", execution: "remote", side_effects: "read", approval_required: false, domains: ["shop.example"], ...over.tool },
    "skills/search/SKILL.md": "# Search\nFind the part.\n",
    ...(over.extraFiles ?? {}),
  };
}

const bytesOf = (v) => (v instanceof Uint8Array ? v : enc.encode(typeof v === "string" ? v : jcs(v)));

// Builds a package. opts: files, sign (default true), key, tamper(name→bytes after hashing),
// integrity (replace the statement), integrityBytes (exact bytes), signatureOver (digest to sign),
// publisher (override fields of publisher.json), entryOpts (name→{method, extra, mode}), comment.
export async function buildPackage(opts = {}) {
  const files = opts.files ?? defaultFiles();
  const payload = Object.fromEntries(Object.entries(files).map(([n, v]) => [n, bytesOf(v)]));
  const hashes = {};
  for (const [n, b] of Object.entries(payload)) hashes[n] = await sha256(b);
  const integrity = opts.integrity ?? { format: "agent.pkg-integrity-v0.1", files: hashes };
  const integrityBytes = opts.integrityBytes ?? enc.encode(jcs(integrity));
  const digest = await sha256(enc.encode(jcs(integrity)));
  const members = { ...payload, "integrity.json": integrityBytes };
  if (opts.sign !== false) {
    const key = opts.key ?? (await makeKey());
    const signed = opts.signatureOver ?? jcs(integrity);
    const msg = new Uint8Array([...enc.encode("Agent Package v0.1 publisher signature"), 0, ...enc.encode(signed)]);
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key.privateKey, msg));
    const publisher = { format: "agent.pkg-signature-v0.1", algorithm: "Ed25519", key_fingerprint: key.fingerprint, public_key: b64(key.raw), signature: b64(sig), digest, ...opts.publisher };
    members["signatures/publisher.json"] = enc.encode(jcs(publisher));
  }
  for (const [n, b] of Object.entries(opts.tamper ?? {})) members[n] = bytesOf(b);
  const names = Object.keys(members).sort();
  return zipStored(
    names.map((name) => ({ name, data: members[name], ...(opts.entryOpts?.[name] ?? {}) })),
    { comment: opts.comment },
  );
}
