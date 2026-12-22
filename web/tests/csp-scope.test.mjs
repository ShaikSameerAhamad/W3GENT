import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCsp, bridgeCsp, cspScope } from "../src/server/security-headers.js";

const directive = (csp, name) => (csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) || "").split(" ").slice(1);

test("the landing and report pages have no https: wildcard", () => {
  const page = buildCsp("abc", { scope: "page" });
  assert.deepEqual(directive(page, "connect-src"), ["'self'", "blob:", "data:"]);
  assert.deepEqual(directive(page, "frame-src"), ["'self'"]);
  assert.ok(page.includes("frame-ancestors 'none'"));
  assert.ok(page.includes("'nonce-abc'"));
  assert.ok(!buildCsp("abc", { scope: "page", localHost: true }).includes("http://127.0.0.1"));
});

test("/app keeps https:", () => {
  assert.ok(directive(buildCsp("abc", { scope: "app" }), "connect-src").includes("https:"));
  assert.ok(directive(buildCsp("abc", { scope: "app" }), "frame-src").includes("https:"));
});

test("the bridge allows no frames and only self connections", () => {
  assert.deepEqual(directive(bridgeCsp(), "connect-src"), ["'self'"]);
  assert.deepEqual(directive(bridgeCsp(), "frame-src"), ["'none'"]);
  assert.ok(!bridgeCsp().includes("frame-ancestors"), "other sites still frame the bridge");
});

test("the middleware picks the scope by path", () => {
  assert.equal(cspScope("/app"), "app");
  assert.equal(cspScope("/app/sites/site_1"), "app");
  assert.equal(cspScope("/"), "app");
  assert.equal(cspScope("/about"), "page");
  assert.equal(cspScope("/apple"), "page");
  assert.equal(cspScope("/report/abc"), "page");
});

// Plan 5 minor, folded into Plan 6 Task 5: a caller that forgets the scope gets the strict one.
test("buildCsp without a scope is the page scope", () => {
  assert.equal(buildCsp("abc"), buildCsp("abc", { scope: "page" }));
  assert.ok(!directive(buildCsp("abc"), "connect-src").includes("https:"));
});

test("the service worker is served fresh, at the root scope", async () => {
  const { staticHeaders } = await import("../src/server/security-headers.js");
  const rule = staticHeaders().find((r) => r.source === "/sw.js");
  assert.ok(rule, "a /sw.js rule");
  const h = Object.fromEntries(rule.headers.map((x) => [x.key.toLowerCase(), x.value]));
  assert.equal(h["cache-control"], "no-cache");
  assert.equal(h["service-worker-allowed"], "/");
});
