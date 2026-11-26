// WebAgentica agent.pkg 0.1, read and verified (design §7.14), from WebAgentica's published spec
// (github.com/projnanda/webagentica, spec/agent-pkg-v0.md §2, §3, §5, §7, §8). Nothing here runs
// a package: it checks the archive, every member's hash, the canonical integrity statement and the
// Ed25519 publisher signature, then summarises what the package says about itself.
import { jcs } from "./jcs.js";

export const MAX_ARCHIVE = 4 * 1024 * 1024;
const MAX_MEMBER = 2 * 1024 * 1024;
const MAX_MEMBERS = 258; // 256 payload files + integrity.json + signatures/publisher.json
const ENVELOPE = ["integrity.json", "signatures/publisher.json"];
const SIGN_DOMAIN = "Agent Package v0.1 publisher signature";
const COMPONENT = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const MAX_TEXT = 300;
const MAX_LIST = 50;

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b) => hex(await crypto.subtle.digest("SHA-256", b));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const fail = (reason) => ({ ok: false, reason });

function safePath(name) {
  if (!name || name.length > 240 || /[^\x20-\x7e]/.test(name) || name.includes("\\")) return false;
  const parts = name.split("/");
  if (parts.some((p) => !COMPONENT.test(p) || p.endsWith(".") || p === "." || p === "..")) return false;
  return true;
}

// The members of a stored ZIP, refusing what the spec refuses: compression, extra fields,
// comments, directory or link entries, data descriptors, gaps, prefixes and anything past the end.
export function readStoredZip(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 22) return fail("package_not_zip");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  if (dv.getUint32(eocd, true) !== 0x06054b50) return fail("package_not_zip");
  if (dv.getUint16(eocd + 20, true) !== 0) return fail("package_entry_unsupported");
  const count = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  if (dv.getUint16(eocd + 4, true) || dv.getUint16(eocd + 6, true) || dv.getUint16(eocd + 8, true) !== count) return fail("package_entry_unsupported");
  if (count === 0 || count > MAX_MEMBERS) return fail(count ? "package_too_large" : "package_not_zip");
  if (cdOffset + cdSize !== eocd) return fail("package_not_zip");
  const files = new Map();
  const lower = new Set();
  const dirs = new Set();
  const spans = [];
  let at = cdOffset;
  for (let i = 0; i < count; i++) {
    if (at + 46 > eocd || dv.getUint32(at, true) !== 0x02014b50) return fail("package_not_zip");
    const flags = dv.getUint16(at + 8, true);
    const method = dv.getUint16(at + 10, true);
    const csize = dv.getUint32(at + 20, true);
    const size = dv.getUint32(at + 24, true);
    const nameLen = dv.getUint16(at + 28, true);
    const extraLen = dv.getUint16(at + 30, true);
    const commentLen = dv.getUint16(at + 32, true);
    const external = dv.getUint32(at + 38, true);
    const local = dv.getUint32(at + 42, true);
    if (at + 46 + nameLen > eocd) return fail("package_not_zip");
    const nameBytes = bytes.subarray(at + 46, at + 46 + nameLen);
    let name;
    try {
      name = dec.decode(nameBytes);
    } catch {
      return fail("package_path_unsafe");
    }
    if (method !== 0 || flags & 0x0009 || extraLen || commentLen || dv.getUint16(at + 34, true)) return fail("package_entry_unsupported");
    const mode = external >>> 16;
    const type = mode & 0o170000;
    if (name.endsWith("/") || (type && type !== 0o100000) || mode & 0o111) return fail("package_entry_unsupported");
    if (!safePath(name)) return fail("package_path_unsafe");
    if (csize !== size || size > bytes.length) return fail("package_not_zip");
    if (local + 30 > cdOffset || dv.getUint32(local, true) !== 0x04034b50) return fail("package_not_zip");
    const lNameLen = dv.getUint16(local + 26, true);
    const lExtraLen = dv.getUint16(local + 28, true);
    if (dv.getUint16(local + 8, true) !== 0 || lExtraLen || lNameLen !== nameLen || dv.getUint32(local + 18, true) !== size || dv.getUint32(local + 22, true) !== size) return fail("package_entry_unsupported");
    const start = local + 30 + lNameLen;
    const end = start + size;
    if (end > cdOffset) return fail("package_not_zip");
    if (size > MAX_MEMBER) return fail("package_too_large");
    const lname = bytes.subarray(local + 30, start);
    if (lname.length !== nameBytes.length || lname.some((b, j) => b !== nameBytes[j])) return fail("package_entry_unsupported");
    const key = name.toLowerCase();
    if (files.has(name) || lower.has(key)) return fail("package_path_unsafe");
    lower.add(key);
    const parts = key.split("/");
    for (let j = 1; j < parts.length; j++) dirs.add(parts.slice(0, j).join("/"));
    files.set(name, bytes.subarray(start, end));
    spans.push([local, end]);
    at += 46 + nameLen;
  }
  if (at !== eocd) return fail("package_not_zip");
  // No prefix, no gaps between members, nothing between the last member and the directory.
  spans.sort((a, b) => a[0] - b[0]);
  let next = 0;
  for (const [s, e] of spans) {
    if (s !== next) return fail("package_not_zip");
    next = e;
  }
  if (next !== cdOffset) return fail("package_not_zip");
  for (const d of dirs) if (lower.has(d)) return fail("package_path_unsafe");
  return { ok: true, files };
}

const text = (v) => (typeof v === "string" ? (v.length > MAX_TEXT ? v.slice(0, MAX_TEXT) : v) : null);
function capped(list, map, truncated, key) {
  if (!Array.isArray(list)) return [];
  if (list.length > MAX_LIST) truncated[key] = true;
  return list.slice(0, MAX_LIST).map(map);
}
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX_LIST).map(text) : []);

// A member as JSON, parsed at most once per summary (memo), and only when it's small enough: a
// tool or policy contract over 64 KiB is ignored, so one archive can't cost a Worker's CPU budget.
export const CONTRACT_MAX = 64 * 1024;
function json(files, name, memo, max = Infinity) {
  if (memo?.has(name)) return memo.get(name);
  const b = typeof name === "string" ? files.get(name) : null;
  const out = !b || b.length > max ? null : parse(b);
  memo?.set(name, out);
  return out;
}
function parse(b) {
  try {
    return JSON.parse(dec.decode(b));
  } catch {
    return null;
  }
}

// What the package says about itself, as data. Paths come from the manifest and must be members.
export function summarise(files) {
  const memo = new Map();
  const m = json(files, "MANIFEST.agent") ?? {};
  const policy = json(files, m.policy, memo, CONTRACT_MAX) ?? {};
  const truncated = {};
  const tools = capped(
    m.tools,
    (t) => {
      const c = isObj(t) ? json(files, t.path, memo, CONTRACT_MAX) ?? {} : {};
      return { id: text(t?.id), sideEffects: text(c.side_effects), approvalRequired: c.approval_required === true, domains: strings(c.domains) };
    },
    truncated,
    "tools",
  );
  const b = isObj(policy.budget) ? policy.budget : null;
  const num = (v) => (Number.isFinite(v) ? v : null);
  return {
    specVersion: text(m.spec_version),
    packageId: text(m.package_id),
    name: text(m.name),
    version: text(m.version),
    description: text(m.description),
    publisher: { id: text(m.publisher?.id), name: text(m.publisher?.name) },
    entrypoint: text(m.entrypoint),
    capabilities: strings(m.capabilities),
    permissions: capped(policy.permissions, (p) => ({ id: text(p?.id), kind: text(p?.kind), required: p?.required === true, resources: strings(p?.resources) }), truncated, "permissions"),
    tools,
    budget: b ? { hardTokens: num(b.hard_tokens), maxRemoteCalls: num(b.max_remote_calls), maxParallelWorkers: num(b.max_parallel_workers) } : null,
    modelTasks: capped(m.model_requirements?.tasks, (t) => ({ id: text(t?.id), capabilities: strings(t?.capabilities), contextWindow: num(t?.context_window) }), truncated, "modelTasks"),
    truncated,
  };
}

const b64bytes = (s) => {
  try {
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};

// verified | unsigned | invalid (with a reason). Fails closed on any version it doesn't know.
export async function verifyPackage(bytes) {
  if (!(bytes instanceof Uint8Array)) return { status: "invalid", reason: "package_not_zip" };
  if (bytes.length > MAX_ARCHIVE) return { status: "invalid", reason: "package_too_large" };
  const archiveSha256 = await sha256(bytes);
  const bad = (reason) => ({ status: "invalid", reason, archiveSha256 });
  const zip = readStoredZip(bytes);
  if (!zip.ok) return bad(zip.reason);
  const { files } = zip;
  const integrityBytes = files.get("integrity.json");
  const manifest = json(files, "MANIFEST.agent");
  if (!integrityBytes || !isObj(manifest)) return bad("package_manifest_invalid");
  let integrity;
  try {
    integrity = JSON.parse(dec.decode(integrityBytes));
  } catch {
    return bad("package_integrity_not_canonical");
  }
  if (!isObj(integrity) || !isObj(integrity.files)) return bad("package_integrity_mismatch");
  if (integrity.format !== "agent.pkg-integrity-v0.1" || manifest.spec_version !== "0.1") return bad("package_version_unsupported");
  let canonical;
  try {
    canonical = jcs(integrity);
  } catch {
    return bad("package_integrity_not_canonical");
  }
  if (canonical !== dec.decode(integrityBytes)) return bad("package_integrity_not_canonical");
  const payload = [...files.keys()].filter((n) => !ENVELOPE.includes(n));
  const listed = Object.keys(integrity.files);
  if (listed.length !== payload.length || payload.some((n) => typeof integrity.files[n] !== "string")) return bad("package_integrity_mismatch");
  for (const n of payload) if ((await sha256(files.get(n))) !== integrity.files[n]) return bad("package_integrity_mismatch");
  if (typeof manifest.package_id !== "string" || typeof manifest.name !== "string" || typeof manifest.version !== "string" || !isObj(manifest.publisher) || typeof manifest.entrypoint !== "string") return bad("package_manifest_invalid");
  const digest = await sha256(enc.encode(canonical));
  const summary = summarise(files);
  const sigBytes = files.get("signatures/publisher.json");
  if (!sigBytes) return { status: "unsigned", digest, archiveSha256, summary };
  const sig = json(files, "signatures/publisher.json");
  const KEYS = ["algorithm", "digest", "format", "key_fingerprint", "public_key", "signature"];
  if (!isObj(sig) || Object.keys(sig).sort().join() !== KEYS.join()) return bad("package_signature_invalid");
  if (sig.format !== "agent.pkg-signature-v0.1" || sig.algorithm !== "Ed25519") return bad("package_version_unsupported");
  const pub = b64bytes(sig.public_key);
  const value = b64bytes(sig.signature);
  if (!pub || pub.length !== 32 || !value || value.length !== 64) return bad("package_signature_invalid");
  const fingerprint = "sha256:" + (await sha256(pub));
  if (sig.key_fingerprint !== fingerprint) return bad("package_fingerprint_mismatch");
  if (sig.digest !== digest) return bad("package_signature_invalid");
  const message = new Uint8Array([...enc.encode(SIGN_DOMAIN), 0, ...enc.encode(canonical)]);
  let valid = false;
  try {
    const key = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]);
    valid = await crypto.subtle.verify({ name: "Ed25519" }, key, value, message);
  } catch {
    valid = false;
  }
  if (!valid) return bad("package_signature_invalid");
  return { status: "verified", digest, archiveSha256, signerFingerprint: fingerprint, summary };
}
