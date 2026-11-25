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
  assert.equal(cspScope("/"), "page");
  assert.equal(cspScope("/apple"), "page");
  assert.equal(cspScope("/report/abc"), "page");
});
