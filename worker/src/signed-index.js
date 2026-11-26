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

const clip = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

// Verified packages of sites in W3GENT's public listing, in package_url order. The version grows
// when the entries change or the index is within 7 days of expiry; otherwise the same version
// keeps the same issued_at, so the same version always has the same content.
export async function buildIndexContent(db, now) {
  const rows = (
    await db
      .prepare("SELECT p.* FROM package_checks p WHERE p.workspace_id='' AND p.status='verified' AND EXISTS (SELECT 1 FROM listings l WHERE l.origin=p.origin AND l.status='listed') ORDER BY p.package_url")
      .all()
  ).results;
  const entries = rows.map((r) => {
    const s = JSON.parse(r.summary_json || "{}");
    return {
      package_id: clip(s.packageId, 200),
      name: clip(s.name, 200),
      version: clip(s.version, 50),
      description: clip(s.description, 300),
      publisher: { id: clip(s.publisher?.id, 128), name: clip(s.publisher?.name, 200) },
      package_url: r.package_url,
      digest: r.digest,
      archive_sha256: r.archive_sha256,
      signer_fingerprint: r.signer_fingerprint,
      homepage: r.origin,
    };
  });
  const hash = hex(await crypto.subtle.digest("SHA-256", enc.encode(jcs(entries))));
  const nowMs = Date.parse(now);
  let meta = await db.prepare("SELECT * FROM index_meta WHERE id='agents'").first();
  if (!meta || meta.content_hash !== hash || nowMs >= Date.parse(meta.issued_at) + 23 * DAY) {
    const version = (meta?.version ?? 0) + 1;
    await db.prepare("INSERT INTO index_meta(id, version, content_hash, issued_at) VALUES('agents',?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version, content_hash=excluded.content_hash, issued_at=excluded.issued_at").bind(version, hash, now).run();
    meta = { version, content_hash: hash, issued_at: now };
  }
  return {
    index_id: "app.w3gent.index",
    version: `1.${meta.version}`,
    title: "W3GENT open index",
    description: "Verified agent packages of sites in W3GENT's public listing. Metadata, never authority: open and verify each package yourself.",
    publisher: { name: "W3GENT" },
    issued_at: meta.issued_at,
    expires_at: new Date(Date.parse(meta.issued_at) + 30 * DAY).toISOString(),
    entries,
  };
}
