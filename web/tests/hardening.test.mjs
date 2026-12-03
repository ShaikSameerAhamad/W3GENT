// 3 Dec hardening: every page request gets the security headers, prefetch-marked ones included.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("no request header can skip the middleware", () => {
  const source = readFileSync(new URL("../src/middleware.ts", import.meta.url), "utf8");
  assert.ok(!/\bmissing\s*:|\bhas\s*:|next-router-prefetch/.test(source.slice(source.indexOf("export const config"))));
});
