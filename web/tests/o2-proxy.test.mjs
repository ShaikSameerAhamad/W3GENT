// O2: the proxy allows the owner analytics and watcher routes, and nothing near them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, routeTimeout, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const SECRET = "Q".repeat(43);
const SITE = "site_0123456789ab";
const cookie = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN };
const req = (method, path, headers = {}) => new Request(ORIGIN + "/api/" + path, { method, headers, body: ["POST", "PATCH"].includes(method) ? "{}" : undefined });
function recorder() {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response("{}", { status: 200 });
  };
  f.calls = calls;
  return f;
}
const status = async (m, p, headers, fetchImpl = recorder()) => (await proxyApi(req(m, p, headers), p, { env: ENV, fetchImpl })).status;

export async function expectWorkspaceRoutes(routes) {
  for (const [m, p] of routes) {
    assert.equal(await status(m, p, { origin: ORIGIN }), 401, m + " " + p);
    assert.equal(await status(m, p, cookie), 200, m + " " + p);
  }
}
export async function expectRefused(routes) {
  for (const [m, p] of routes) assert.equal(await status(m, p, cookie), 404, m + " " + p);
}

test("who's waiting routes need the workspace", async () => {
  await expectWorkspaceRoutes([
    ["GET", `sites/${SITE}/demand`],
    ["POST", `sites/${SITE}/demand-key`],
    ["DELETE", `sites/${SITE}/demand-key`],
  ]);
  await expectRefused([
    ["POST", `sites/${SITE}/demand`],
    ["GET", `sites/${SITE}/demand-key`],
    ["GET", "sites/site_x/demand"],
  ]);
});

test("the public demand route needs no cookie and is the only route that forwards authorization", async () => {
  const f = recorder();
  const r = await proxyApi(req("GET", "public/demand", { authorization: "Bearer w3dk_" + "a".repeat(43), cookie: `${WORKSPACE_COOKIE}=${SECRET}` }), "public/demand", { env: ENV, fetchImpl: f });
  assert.equal(r.status, 200);
  const h = f.calls[0].init.headers;
  assert.equal(h.authorization, "Bearer w3dk_" + "a".repeat(43));
  assert.equal(h["x-workspace-secret"], undefined);
  const g = recorder();
  await proxyApi(req("GET", `sites/${SITE}/demand`, { authorization: "Bearer x", ...cookie }), `sites/${SITE}/demand`, { env: ENV, fetchImpl: g });
  assert.equal(g.calls[0].init.headers.authorization, undefined);
  assert.equal(routeTimeout("GET", "public/demand"), 8000);
});

test("receipts routes need the workspace; checks are slow routes", async () => {
  await expectWorkspaceRoutes([
    ["GET", "receipts"],
    ["POST", "receipts/check"],
    ["POST", "receipts/att_0123456789ab/check"],
    ["GET", "receipts/export"],
  ]);
  await expectRefused([
    ["DELETE", "receipts/att_0123456789ab"],
    ["POST", "receipts/att_x/check"],
    ["GET", "receipts/att_0123456789ab/check"],
  ]);
  assert.equal(routeTimeout("POST", "receipts/check"), 25000);
  assert.equal(routeTimeout("POST", "receipts/att_0123456789ab/check"), 25000);
});

test("the analytics route needs the workspace and passes its days through", async () => {
  await expectWorkspaceRoutes([["GET", `sites/${SITE}/analytics`]]);
  await expectRefused([["POST", `sites/${SITE}/analytics`], ["GET", "sites/site_x/analytics"]]);
  const f = recorder();
  await proxyApi(new Request(ORIGIN + `/api/sites/${SITE}/analytics?days=30`, { headers: cookie }), `sites/${SITE}/analytics`, { env: ENV, fetchImpl: f });
  assert.equal(f.calls[0].url, `https://backend.test/sites/${SITE}/analytics?days=30`);
});

test("inbox routes need the workspace", async () => {
  await expectWorkspaceRoutes([
    ["GET", "inbox"],
    ["POST", "inbox/dismiss"],
    ["POST", "inbox/seen"],
  ]);
  await expectRefused([["POST", "inbox"], ["GET", "inbox/dismiss"], ["GET", "inbox/seen"]]);
});

// SaaS refine: an owner picks their listing's category.
test("the listing category route needs the workspace", async () => {
  await expectWorkspaceRoutes([["PUT", `sites/${SITE}/list/category`]]);
  await expectRefused([["POST", `sites/${SITE}/list/category`], ["PUT", "sites/site_x/list/category"]]);
});

// Plan 1 M4: a workspace already deleted elsewhere answers 401; the cookie still goes.
test("forgetting an already-deleted workspace clears the cookie", async () => {
  const gone = async () => new Response(JSON.stringify({ ok: false, reason: "workspace_cookie_missing" }), { status: 401 });
  const r = await proxyApi(req("POST", "workspace/forget", cookie), "workspace/forget", { env: ENV, fetchImpl: gone });
  assert.equal(r.status, 401);
  assert.match(r.headers.get("set-cookie") ?? "", /^w3g_ws=; .*Max-Age=0/);
});

test("owner alerts per site are a PATCH with the workspace", async () => {
  await expectWorkspaceRoutes([["PATCH", `sites/${SITE}/owner-alerts`]]);
  await expectRefused([["POST", `sites/${SITE}/owner-alerts`], ["PATCH", "sites/site_x/owner-alerts"]]);
});

// Refine Task 15 (found in e2e): an allowlisted PUT is useless unless the route handler exports PUT.
test("the API route handler answers every method the allowlist names", async () => {
  const { readFileSync } = await import("node:fs");
  const route = readFileSync(new URL("../src/app/api/[...route]/route.ts", import.meta.url), "utf8");
  const backend = readFileSync(new URL("../src/server/backend.js", import.meta.url), "utf8");
  for (const m of new Set([...backend.matchAll(/method: "([A-Z]+)"/g)].map((x) => x[1]))) assert.match(route, new RegExp(`export const ${m} = handle;`), m);
});
