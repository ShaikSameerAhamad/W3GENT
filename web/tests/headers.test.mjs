import { test } from "node:test";
import assert from "node:assert/strict";
import { staticHeaders, buildCsp, PROVIDER_ORIGINS, isPublicAgentPath } from "../src/server/security-headers.js";

function headersFor(path) {
  const out = {};
  for (const rule of staticHeaders()) {
    // Next's sources: "(.*)" and ":path*" are wildcards; every other "." is literal.
    const pattern = rule.source.replace(/\(\.\*\)|:path\*/g, "\u0000").replace(/\./g, "\\.").replace(/\u0000/g, ".*");
    const re = new RegExp("^" + pattern + "$");
    if (re.test(path)) for (const h of rule.headers) out[h.key.toLowerCase()] = h.value;
  }
  return out;
}

test("CORS only on public agent files", () => {
  assert.equal(headersFor("/agent-manifest.json")["access-control-allow-origin"], "*");
  assert.equal(headersFor("/w3gent.network.json")["access-control-allow-origin"], "*");
  assert.equal(headersFor("/links.json")["access-control-allow-origin"], "*");
  assert.equal(headersFor("/.well-known/nsdeploy.json")["access-control-allow-origin"], "*");
  assert.equal(headersFor("/app")["access-control-allow-origin"], undefined);
  assert.equal(headersFor("/app")["x-content-type-options"], "nosniff");
  assert.ok(isPublicAgentPath("/agent-manifest.json"));
  assert.ok(!isPublicAgentPath("/app"));
});

test("CSP has no unsafe-inline scripts and denies framing", () => {
  const csp = buildCsp("abc", { scope: "app" });
  assert.ok(csp.includes("'nonce-abc'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
  assert.match(csp, /script-src[^;]*'wasm-unsafe-eval'/);
});

test("the 3D loaders may fetch blob: and data: textures", () => {
  const connect = buildCsp("abc", { scope: "app" }).split(";").map((d) => d.trim()).find((d) => d.startsWith("connect-src "));
  assert.ok(connect.split(" ").includes("blob:"), "GLTFLoader fetches embedded textures as blob: URLs");
  assert.ok(connect.split(" ").includes("data:"));
});

test("providers allowed for frames and fetch", () => {
  const csp = buildCsp("abc", { scope: "app" });
  const directive = (name) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " "));
  for (const origin of PROVIDER_ORIGINS) {
    assert.ok(directive("frame-src").includes(origin), "frame-src " + origin);
    assert.ok(directive("connect-src").includes(origin), "connect-src " + origin);
  }
});

const connectOf = (csp) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("connect-src ")).split(" ");

test("W3GENT can read any https agentic site the user approves", () => {
  assert.ok(connectOf(buildCsp("abc", { scope: "app" })).includes("https:"));
});

test("loopback http is allowed only on a local host", () => {
  const prod = connectOf(buildCsp("abc", { scope: "app" }));
  assert.ok(!prod.some((s) => s.startsWith("http://")), "production CSP must not allow plain http");
  const local = connectOf(buildCsp("abc", { scope: "app", localHost: true }));
  for (const s of ["http://127.0.0.1:*", "http://localhost:*"]) assert.ok(local.includes(s), s);
});

test("the middleware knows a local host", async () => {
  const { isLocalHost } = await import("../src/server/security-headers.js");
  assert.equal(isLocalHost("localhost:3100"), true);
  assert.equal(isLocalHost("127.0.0.1:3000"), true);
  assert.equal(isLocalHost("w3gent.vercel.app"), false);
  assert.equal(isLocalHost("localhost.evil.example"), false);
});

const frameOf = (csp) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("frame-src ")).split(" ");

test("partner bridge pages of any approved https site may load in a frame", () => {
  assert.ok(frameOf(buildCsp("abc", { scope: "app" })).includes("https:"));
  assert.ok(!frameOf(buildCsp("abc", { scope: "app" })).some((s) => s.startsWith("http://")));
  assert.ok(frameOf(buildCsp("abc", { scope: "app", localHost: true })).includes("http://127.0.0.1:*"));
});

test("the bridge allows its own styles and service worker and still frames nothing", () => {
  const csp = headersFor("/bridge/action-bridge.html")["content-security-policy"];
  assert.match(csp, /style-src 'self'/);
  assert.match(csp, /worker-src 'self'/);
  assert.match(csp, /frame-src 'none'/);
  assert.match(csp, /connect-src 'self'(;|$)/);
  assert.equal(/frame-ancestors/.test(csp), false, "other sites must be able to frame the bridge");
});
