// Web Push from the Worker, with WebCrypto only:
// - payload encryption: RFC 8291 (aes128gcm, RFC 8188), a fresh ephemeral ECDH key and salt each time;
// - VAPID: RFC 8292, an ES256 JWT for the push service's origin.
// Endpoints are capability URLs from browsers, so only the known push services may be called.
const subtle = crypto.subtle;
const enc = new TextEncoder();
const RS = 4096;

export const b64uDecode = (s) => {
  const bin = atob(String(s).replaceAll("-", "+").replaceAll("_", "/") + "===".slice((String(s).length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
export const b64uEncode = (bytes) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

async function hkdf(salt, ikm, info, length) {
  const key = await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

export async function encryptPayload(plaintext, { p256dh, auth }, { salt = crypto.getRandomValues(new Uint8Array(16)), ephemeralKeyPair } = {}) {
  const uaPublic = b64uDecode(p256dh);
  const authSecret = b64uDecode(auth);
  const kp = ephemeralKeyPair ?? (await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));
  const asPublic = new Uint8Array(await subtle.exportKey("raw", kp.publicKey));
  const uaKey = await subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: uaKey }, kp.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // One record: the plaintext, then the last-record delimiter 0x02 (no padding).
  const ciphertext = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(plaintext, Uint8Array.of(2))));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RS);
  header[20] = asPublic.length;
  return concat(header, asPublic, ciphertext);
}

export async function vapidAuthorization(endpoint, { publicKey, privateJwk, subject, expSeconds = 43200 }) {
  const jwk = typeof privateJwk === "string" ? JSON.parse(privateJwk) : privateJwk;
  const key = await subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: jwk.d, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o) => b64uEncode(enc.encode(JSON.stringify(o)));
  const unsigned = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + Math.min(expSeconds, 86400), sub: subject });
  const sig = await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64uEncode(sig)}, k=${publicKey}`;
}

const EXACT = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
const SUFFIXES = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

export function allowedEndpoint(raw, { allowLoopback = false } = {}) {
  let u;
  try {
    u = new URL(String(raw));
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  if (allowLoopback && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname)) return true;
  if (u.protocol !== "https:" || u.port) return false;
  return EXACT.has(u.hostname) || SUFFIXES.some((s) => u.hostname.endsWith(s) && u.hostname.length > s.length);
}

export const VAPID_SUBJECT = "https://w3gent.vercel.app";

// Answers that will never succeed for this subscription: drop it rather than retry.
const PERMANENT = new Set([400, 401, 403, 404, 410, 413]);

// sub = { endpoint, p256dh, auth }. Never throws. `gone` means the subscription can't work again.
export async function sendPush(sub, payload, env, { fetchImpl = fetch, timeoutMs = 5000, allowLoopback = false } = {}) {
  // Defence in depth: the stored endpoint is checked again before every send.
  if (!allowedEndpoint(sub.endpoint, { allowLoopback })) return { ok: false, status: 0, gone: true };
  let body;
  try {
    body = await encryptPayload(enc.encode(JSON.stringify(payload)), sub);
  } catch {
    return { ok: false, status: 0, gone: true };
  }
  try {
    const authorization = await vapidAuthorization(sub.endpoint, { publicKey: env.VAPID_PUBLIC_KEY, privateJwk: env.VAPID_PRIVATE_JWK, subject: VAPID_SUBJECT });
    const res = await fetchImpl(sub.endpoint, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "3600", urgency: "high", authorization },
      body,
    });
    return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: PERMANENT.has(res.status) };
  } catch {
    return { ok: false, status: 0, gone: false };
  }
}
