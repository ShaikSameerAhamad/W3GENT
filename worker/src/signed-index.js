// W3GENT's open index of verified WebAgentica packages, as a WebAgentica signed agent index
// (design §7.14; WebAgentica spec/extensions/agent-index-v0.md and signed-document-v0.md). The
// entries are metadata, never authority: a browser verifies each package itself when it opens it.
import { jcs } from "./jcs.js";

const enc = new TextEncoder();
const DAY = 86400000;
const FORMAT = "org.webagents:signed-document-v0";
const CONTENT_TYPE = "org.webagents:agent-index-v0";
const DOMAIN = "WebAgents signed document v0";
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const fromB64url = (s) => fromB64(s.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((s.length + 3) % 4));
const transcript = (type, content) => new Uint8Array([...enc.encode(DOMAIN), 0, ...enc.encode(type), 0, ...enc.encode(jcs(content))]);

export const keyFingerprint = async (raw) => "sha256:" + hex(await crypto.subtle.digest("SHA-256", raw));

// The Worker secret INDEX_SIGNING_JWK: an Ed25519 private key as a JWK (its public half is `x`).
export async function importSigningKey(jwkText) {
  const jwk = typeof jwkText === "string" ? JSON.parse(jwkText) : jwkText;
  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["sign"]);
  return { privateKey, raw: fromB64url(jwk.x) };
}

export async function signIndex(content, key) {
  const value = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key.privateKey, transcript(CONTENT_TYPE, content)));
  return { format: FORMAT, content_type: CONTENT_TYPE, content, signature: { algorithm: "ed25519", key_fingerprint: await keyFingerprint(key.raw), value: b64(value) } };
}

export async function verifyIndex(envelope, raw) {
  try {
    if (envelope?.format !== FORMAT || envelope.content_type !== CONTENT_TYPE || envelope.signature?.algorithm !== "ed25519") return false;
    if (envelope.signature.key_fingerprint !== (await keyFingerprint(raw))) return false;
    const pub = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, pub, fromB64(envelope.signature.value), transcript(envelope.content_type, envelope.content));
  } catch {
    return false;
  }
}

// SubjectPublicKeyInfo PEM of a raw Ed25519 key, for pinning in a WebAgentica browser.
export function publicKeyPem(raw) {
  const der = new Uint8Array([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00, ...raw]);
  const body = b64(der).match(/.{1,64}/g).join("\n");
  return `-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----\n`;
}

// Agent-index-v0's rules for an entry's texts: one line (no control, line or paragraph separator
// characters), lengths in code points. clip never splits a character.
const CONTROL = new RegExp("[\u0000-\u001f\u007f-\u009f\u2028\u2029]");
const clip = (v, n) => (typeof v === "string" ? [...v].slice(0, n).join("") : "");
const ID = /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const httpsUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && (u.port === "" || u.port === "443") && !u.username && !u.password;
  } catch {
    return false;
  }
};

// One entry as agent-index-v0 allows it, or null to leave it out (a single bad entry would make a
// WebAgentica reader refuse the whole index).
function entryOf(r) {
  let s;
  try {
    s = JSON.parse(r.summary_json || "{}");
  } catch {
    return null;
  }
  const e = {
    package_id: clip(s.packageId, 128),
    name: clip(s.name, 200),
    version: clip(s.version, 64),
    description: clip(s.description, 300),
    publisher: { id: clip(s.publisher?.id, 128), name: clip(s.publisher?.name, 200) },
    package_url: r.package_url,
    digest: r.digest,
    archive_sha256: r.archive_sha256,
    signer_fingerprint: r.signer_fingerprint,
    homepage: r.origin,
  };
  if (!ID.test(e.package_id) || !SEMVER.test(e.version) || !ID.test(e.publisher.id)) return null;
  if (!e.name || !e.publisher.name || [e.name, e.description, e.publisher.name].some((t) => CONTROL.test(t))) return null;
  if (!httpsUrl(e.package_url) || !httpsUrl(e.homepage)) return null;
  if (!/^[0-9a-f]{64}$/.test(e.digest || "") || !/^[0-9a-f]{64}$/.test(e.archive_sha256 || "") || !/^sha256:[0-9a-f]{64}$/.test(e.signer_fingerprint || "")) return null;
  return e;
}

const STATIC = {
  index_id: "app.w3gent.index",
  title: "W3GENT open index",
  description: "Verified agent packages of sites in W3GENT's public listing. Metadata, never authority: open and verify each package yourself.",
  publisher: { name: "W3GENT" },
};

// Verified packages of sites in W3GENT's public listing, in package_url order, each valid under
// agent-index-v0 and no package_url or package_id@version twice. The published content is stored:
// the version grows only when the content changes or the index is within 7 days of expiry, and a
// conditional update means two requests at the same moment publish one version with one content.
export async function buildIndexContent(db, now) {
  const rows = (
    await db
      .prepare("SELECT p.* FROM package_checks p WHERE p.workspace_id='' AND p.status='verified' AND EXISTS (SELECT 1 FROM listings l WHERE l.origin=p.origin AND l.status='listed') ORDER BY p.package_url")
      .all()
  ).results;
  const entries = [];
  const urls = new Set();
  const ids = new Set();
  for (const r of rows) {
    const e = entryOf(r);
    if (!e || urls.has(e.package_url) || ids.has(e.package_id + "@" + e.version)) continue;
    urls.add(e.package_url);
    ids.add(e.package_id + "@" + e.version);
    entries.push(e);
  }
  const hash = hex(await crypto.subtle.digest("SHA-256", enc.encode(jcs({ ...STATIC, entries }))));
  const nowMs = Date.parse(now);
  for (let attempt = 0; attempt < 3; attempt++) {
    const meta = await db.prepare("SELECT * FROM index_meta WHERE id='agents'").first();
    if (meta?.content_json && meta.content_hash === hash && nowMs < Date.parse(meta.issued_at) + 23 * DAY) return JSON.parse(meta.content_json);
    const version = (meta?.version ?? 0) + 1;
    const content = { ...STATIC, version: "1." + version, issued_at: now, expires_at: new Date(nowMs + 30 * DAY).toISOString(), entries };
    const text = jcs(content);
    const r = meta
      ? await db.prepare("UPDATE index_meta SET version=?, content_hash=?, issued_at=?, content_json=? WHERE id='agents' AND version=?").bind(version, hash, now, text, meta.version).run()
      : await db.prepare("INSERT OR IGNORE INTO index_meta(id, version, content_hash, issued_at, content_json) VALUES('agents',?,?,?,?)").bind(version, hash, now, text).run();
    if (r.meta.changes) return content;
    // Another request published first: serve what it published (the loop re-reads it).
  }
  const meta = await db.prepare("SELECT * FROM index_meta WHERE id='agents'").first();
  return JSON.parse(meta.content_json);
}
