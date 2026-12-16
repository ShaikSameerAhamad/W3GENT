import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exampleToken, exampleSite } from "../src/lib/app/example.js";

const FIX = JSON.parse(readFileSync(new URL("./fixtures/public-dashboard.json", import.meta.url), "utf8"));
const T = "A".repeat(43);

test("the example token is a 43-character dashboard token or nothing", () => {
  assert.equal(exampleToken({ NEXT_PUBLIC_EXAMPLE_DASHBOARD: T }), T);
  assert.equal(exampleToken({ NEXT_PUBLIC_EXAMPLE_DASHBOARD: " " + T }), null);
  assert.equal(exampleToken({ NEXT_PUBLIC_EXAMPLE_DASHBOARD: "A".repeat(42) }), null);
  assert.equal(exampleToken({ NEXT_PUBLIC_EXAMPLE_DASHBOARD: "A".repeat(42) + "!" }), null);
  assert.equal(exampleToken({}), null);
});

test("a public dashboard becomes the read-only example", () => {
  const ex = exampleSite({ status: "ok", data: FIX });
  assert.equal(ex.name, "VoltParts");
  assert.equal(ex.origin, "https://voltparts-agentic.vercel.app");
  assert.equal(ex.health, "healthy");
  assert.equal(ex.listed, true);
  assert.equal(ex.analytics.alerts.receipts, 4);
  const failing = structuredClone(FIX);
  failing.health.checks[0].status = "failed";
  assert.equal(exampleSite({ status: "ok", data: failing }).health, "failing");
});

test("no example when the dashboard is off, paused or unreachable", () => {
  for (const status of ["not_found", "paused", "unavailable"]) assert.equal(exampleSite({ status }), null, status);
  assert.equal(exampleSite(null), null);
  assert.equal(exampleSite({ status: "ok", data: { ok: false, reason: "not_found" } }), null);
});

test("exampleFor asks the Worker only when a token is configured", async () => {
  const { exampleFor } = await import("../src/lib/app/example.js");
  let calls = 0;
  const fetcher = async (t) => (calls++, t === T ? { status: "ok", data: FIX } : { status: "not_found" });
  assert.equal(await exampleFor({}, fetcher), null);
  assert.equal(calls, 0);
  assert.equal((await exampleFor({ NEXT_PUBLIC_EXAMPLE_DASHBOARD: T }, fetcher)).name, "VoltParts");
  assert.equal(await exampleFor({ NEXT_PUBLIC_EXAMPLE_DASHBOARD: "B".repeat(43) }, fetcher), null, "a dashboard turned off");
});
