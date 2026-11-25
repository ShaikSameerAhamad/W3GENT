// Test-only Web Push helpers built on node:crypto, independent of the Worker's WebCrypto code:
// decrypting an RFC 8291 aes128gcm message with the receiver's keys, and making receiver keys.
import crypto from "node:crypto";

export const b64u = {
  enc: (buf) => Buffer.from(buf).toString("base64url"),
  dec: (s) => Buffer.from(s, "base64url"),
};

const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

// Receiver side of RFC 8291 §3.4 / RFC 8188, written from the RFC text.
export function decryptAes128gcm(message, { uaPrivate, uaPublic, authSecret }) {
  const salt = message.subarray(0, 16);
  const idlen = message[20];
  const asPublic = message.subarray(21, 21 + idlen);
  const ciphertext = message.subarray(21 + idlen);
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(uaPrivate);
  const shared = ecdh.computeSecret(asPublic);
  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const tag = ciphertext.subarray(ciphertext.length - 16);
  const body = ciphertext.subarray(0, ciphertext.length - 16);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(tag);
  const padded = Buffer.concat([d.update(body), d.final()]);
  let end = padded.length - 1;
  while (end >= 0 && padded[end] === 0) end--;
  if (padded[end] !== 2) throw new Error("not a last-record delimiter");
  return padded.subarray(0, end);
}

export function receiverKeys() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const authSecret = crypto.randomBytes(16);
  return { uaPrivate: ecdh.getPrivateKey(), uaPublic: ecdh.getPublicKey(), authSecret, sub: { p256dh: b64u.enc(ecdh.getPublicKey()), auth: b64u.enc(authSecret) } };
}

// A VAPID key pair as the Worker's secrets hold it: the private JWK and the raw public key.
export async function vapidKeys() {
  const kp = await crypto.webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.webcrypto.subtle.exportKey("jwk", kp.privateKey);
  const raw = Buffer.from(await crypto.webcrypto.subtle.exportKey("raw", kp.publicKey));
  return { privateJwk: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y }), publicKey: b64u.enc(raw), cryptoPublic: kp.publicKey };
}

export async function pushEnv(over = {}) {
  const v = await vapidKeys();
  return { VAPID_PRIVATE_JWK: v.privateJwk, VAPID_PUBLIC_KEY: v.publicKey, PUSH_STORE_KEY: "test-push-store-key-0123456789", vapid: v, ...over };
}
