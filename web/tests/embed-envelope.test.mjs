import { test } from "node:test";
import assert from "node:assert/strict";
import { PROTOCOL, acceptHello, guessHost, post } from "../src/lib/agentic/embed-envelope.js";

const parent = { name: "parent" };
const NONCE = "abcdefghijklmnop";
const hello = (over = {}) => ({ source: parent, origin: "https://host.test", data: { protocol: PROTOCOL, type: "hello", nonce: NONCE }, ...over });

test("the protocol is versioned", () => assert.equal(PROTOCOL, "w3gent.embed/v1"));

test("hello is accepted only from the parent, an allowed origin and a valid nonce", () => {
  assert.equal(acceptHello(hello(), { parent, allowed: ["https://host.test"] }), "https://host.test");
  assert.equal(acceptHello(hello(), { parent, allowed: "*" }), "https://host.test");
  assert.equal(acceptHello(hello({ source: {} }), { parent, allowed: "*" }), null);
  assert.equal(acceptHello(hello(), { parent, allowed: ["https://other.test"] }), null);
  assert.equal(acceptHello(hello({ origin: "null" }), { parent, allowed: "*" }), null);
  assert.equal(acceptHello(hello({ origin: "http://plain.test" }), { parent, allowed: "*" }), null, "* means https hosts");
  assert.equal(acceptHello(hello({ data: { protocol: PROTOCOL, type: "hello", nonce: "short" } }), { parent, allowed: "*" }), null);
  assert.equal(acceptHello(hello({ data: { protocol: PROTOCOL, type: "hello", nonce: "bad nonce with spaces!!" } }), { parent, allowed: "*" }), null);
  assert.equal(acceptHello(hello({ data: { protocol: "other/v1", type: "hello", nonce: NONCE } }), { parent, allowed: "*" }), null);
  assert.equal(acceptHello(hello({ data: { protocol: PROTOCOL, type: "resize", nonce: NONCE } }), { parent, allowed: "*" }), null);
  assert.equal(acceptHello(hello({ origin: "http://127.0.0.1:8803" }), { parent, allowed: ["http://127.0.0.1:8803"] }), "http://127.0.0.1:8803", "an exact allowed loopback host");
});

test("guessHost uses ancestorOrigins only when allowed", () => {
  assert.equal(guessHost({ ancestorOrigins: ["https://host.test"] }, ["https://host.test"]), "https://host.test");
  assert.equal(guessHost({ ancestorOrigins: ["https://host.test"] }, "*"), "https://host.test");
  assert.equal(guessHost({ ancestorOrigins: ["https://host.test"] }, ["https://other.test"]), null);
  assert.equal(guessHost({ ancestorOrigins: [] }, "*"), null);
  assert.equal(guessHost({}, "*"), null);
  assert.equal(guessHost({ ancestorOrigins: { 0: "https://host.test", length: 1 } }, "*"), "https://host.test", "a DOMStringList works too");
});

test("post sends only the envelope, to one origin", () => {
  const sent = [];
  const target = { postMessage: (msg, origin) => sent.push({ msg, origin }) };
  post(target, "https://host.test", "status", NONCE, { status: "confirmed", reference: "SECRET-REF" });
  assert.deepEqual(sent, [{ msg: { protocol: PROTOCOL, type: "status", nonce: NONCE, status: "confirmed" }, origin: "https://host.test" }]);
  post(target, "https://host.test", "resize", NONCE, { height: 99999 });
  assert.equal(sent[1].msg.height, 2000);
  post(target, "https://host.test", "status", NONCE, { status: "made-up" });
  assert.equal(sent.length, 2, "unknown statuses are not sent");
});

test('in local mode "*" also accepts loopback http hosts', () => {
  const loop = hello({ origin: "http://127.0.0.1:8803" });
  assert.equal(acceptHello(loop, { parent, allowed: "*" }), null);
  assert.equal(acceptHello(loop, { parent, allowed: "*", allowLoopback: true }), "http://127.0.0.1:8803");
  assert.equal(acceptHello(hello({ origin: "http://evil.test" }), { parent, allowed: "*", allowLoopback: true }), null);
  assert.equal(guessHost({ ancestorOrigins: ["http://localhost:8803"] }, "*", { allowLoopback: true }), "http://localhost:8803");
});
