// Small Web Crypto helpers. Work in Workers and in Node (globalThis.crypto).
const enc = new TextEncoder();

async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(value))));
}

function hex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function base64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

// Compares two strings in constant time by comparing their SHA-256 digests.
export async function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data))));
}

// A receipt's public check token (design 7.15): derived from its proof, so there is no new secret,
// and never the proof itself.
export async function receiptCheckToken(proof) {
  return hex(await sha256("w3gent-receipt-check-v1:" + proof)).slice(0, 32);
}

export async function hashId(secret, value) {
  return hex(await sha256(`${secret}:${value}`));
}
