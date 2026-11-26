import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { encryptPayload, vapidAuthorization, allowedEndpoint, sendPush } from "../src/webpush.js";
import { b64u, decryptAes128gcm, receiverKeys, vapidKeys } from "./push-helpers.mjs";

// RFC 8291, Appendix A.
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  authSecret: "BTBZMqHH6r4Tts7J_aSIgg",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  message: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

test("the RFC 8291 example decrypts with node:crypto (checks the vector and the test helper)", () => {
  const out = decryptAes128gcm(b64u.dec(RFC.message), { uaPrivate: b64u.dec(RFC.uaPrivate), uaPublic: b64u.dec(RFC.uaPublic), authSecret: b64u.dec(RFC.authSecret) });
  assert.equal(out.toString("utf8"), RFC.plaintext);
});

test("encryptPayload reproduces the RFC 8291 Appendix A example", async () => {
  const pub = b64u.dec(RFC.asPublic);
  const jwk = { kty: "EC", crv: "P-256", d: RFC.asPrivate, x: b64u.enc(pub.subarray(1, 33)), y: b64u.enc(pub.subarray(33, 65)) };
  const privateKey = await crypto.webcrypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = await crypto.webcrypto.subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, true, []);
  const out = await encryptPayload(new TextEncoder().encode(RFC.plaintext), { p256dh: RFC.uaPublic, auth: RFC.authSecret }, { salt: b64u.dec(RFC.salt), ephemeralKeyPair: { privateKey, publicKey } });
  assert.equal(b64u.enc(out), RFC.message);
});

test("a round trip decrypts with the receiver's private key, with a fresh salt and key each time", async () => {
  const r = receiverKeys();
  const a = await encryptPayload(new TextEncoder().encode('{"title":"t"}'), r.sub);
  const b = await encryptPayload(new TextEncoder().encode('{"title":"t"}'), r.sub);
  assert.equal(decryptAes128gcm(Buffer.from(a), r).toString(), '{"title":"t"}');
  assert.notEqual(b64u.enc(a.subarray(0, 16)), b64u.enc(b.subarray(0, 16)), "fresh salt");
  assert.notEqual(b64u.enc(a.subarray(21, 86)), b64u.enc(b.subarray(21, 86)), "fresh ephemeral key");
  assert.equal(new DataView(a.buffer, a.byteOffset).getUint32(16), 4096, "record size");
});

test("the VAPID JWT is ES256, aud is the endpoint origin, exp ≤ 24 h, sub is https://w3gent.vercel.app, and it verifies with the public key", async () => {
  const v = await vapidKeys();
  const now = Math.floor(Date.now() / 1000);
  const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", { publicKey: v.publicKey, privateJwk: v.privateJwk, subject: "https://w3gent.vercel.app" });
  const m = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.ok(m, header);
  assert.equal(m[2], v.publicKey);
  const [h, p, s] = m[1].split(".");
  assert.deepEqual(JSON.parse(b64u.dec(h)), { typ: "JWT", alg: "ES256" });
  const claims = JSON.parse(b64u.dec(p));
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "https://w3gent.vercel.app");
  assert.ok(claims.exp > now && claims.exp <= now + 86400);
  const ok = await crypto.webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, v.cryptoPublic, b64u.dec(s), new TextEncoder().encode(h + "." + p));
  assert.equal(ok, true);
});

test("endpoints: only the push services are allowed; private, loopback without the flag, http, credentials and unknown hosts are refused", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x", "https://web.push.apple.com/QK", "https://api.push.apple.com/x", "https://eu.push.services.mozilla.com/x"]) {
    assert.equal(allowedEndpoint(ok), true, ok);
  }
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.test/x", "https://fcm.googleapis.com.evil.test/x", "https://user:pw@fcm.googleapis.com/x", "https://10.0.0.1/x", "http://127.0.0.1:8805/push/1", "https://fcm.googleapis.com:8443/x", "notaurl", "https://notify.windows.com.evil/x"]) {
    assert.equal(allowedEndpoint(bad), false, bad);
  }
  assert.equal(allowedEndpoint("http://127.0.0.1:8805/push/1", { allowLoopback: true }), true);
  assert.equal(allowedEndpoint("http://10.0.0.1/push/1", { allowLoopback: true }), false);
});

test("sendPush sends the headers, and 404/410 mark the subscription gone", async () => {
  const r = receiverKeys();
  const v = await vapidKeys();
  const env = { VAPID_PUBLIC_KEY: v.publicKey, VAPID_PRIVATE_JWK: v.privateJwk };
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push({ url: String(url), init }), new Response("", { status: 201 }));
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", ...r.sub };
  const res = await sendPush(sub, { title: "T", body: "B", url: "/app/watches", tag: "x" }, env, { fetchImpl });
  assert.deepEqual(res, { ok: true, status: 201, gone: false });
  const h = calls[0].init.headers;
  assert.equal(calls[0].init.method, "POST");
  assert.equal(h["content-encoding"], "aes128gcm");
  assert.equal(h.ttl, "3600");
  assert.equal(h.urgency, "high");
  assert.match(h.authorization, /^vapid t=.+, k=.+$/);
  assert.equal(calls[0].init.redirect, "manual");
  assert.deepEqual(JSON.parse(decryptAes128gcm(Buffer.from(calls[0].init.body), r).toString()), { title: "T", body: "B", url: "/app/watches", tag: "x" });
  for (const status of [404, 410]) {
    const gone = await sendPush(sub, { title: "T" }, env, { fetchImpl: async () => new Response("", { status }) });
    assert.deepEqual(gone, { ok: false, status, gone: true });
  }
  const down = await sendPush(sub, { title: "T" }, env, { fetchImpl: async () => { throw new TypeError("network"); } });
  assert.deepEqual(down, { ok: false, status: 0, gone: false });
});
