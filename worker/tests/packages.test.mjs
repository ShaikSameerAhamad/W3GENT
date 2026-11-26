// Plan 7b Task 2: checking a site for WebAgentica packages.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { findPackageLinks } from "../src/packages.js";
import { env, S1, S2, callWorker } from "./helpers.mjs";
import { buildPackage } from "./pkg-helpers.mjs";

const SITE = "https://shop.example";
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const page = (links) => `<!doctype html><html><head><title>Shop</title>${links.map((h) => `<link rel="agent-package" type="application/vnd.webagents.agent-package" href="${h}">`).join("")}</head><body>Hi</body></html>`;

// routes: url → string (html) | Uint8Array (package) | number (status)
function serve(routes) {
  const seen = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    seen.push(u);
    const r = routes[u];
    if (r === undefined) return new Response("no", { status: 404 });
    if (typeof r === "number") return new Response("x", { status: r });
    if (r instanceof Uint8Array) return new Response(r, { status: 200, headers: { "content-type": "application/vnd.webagents.agent-package" } });
    return new Response(r, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  };
  return seen;
}
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
async function fresh(over = {}) {
  const e = env(over);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  return e;
}

test("a page with a same-origin agent-package link is checked and stored, and activity records it without content", async () => {
  const pkg = await buildPackage();
  serve({ [SITE + "/"]: page(["/agent.pkg"]), [SITE + "/agent.pkg"]: pkg });
  const e = await fresh();
  const r = await call(e, "POST", "/packages/check", { body: { url: SITE } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.checks.length, 1);
  const c = r.json.checks[0];
  assert.match(c.id, /^pkc_[0-9a-f]{12}$/);
  assert.equal(c.origin, SITE);
  assert.equal(c.packageUrl, SITE + "/agent.pkg");
  assert.equal(c.status, "verified");
  assert.match(c.signerFingerprint, /^sha256:[0-9a-f]{64}$/);
  assert.equal(c.summary.name, "Example Shop Agent");
  assert.equal((await call(e, "GET", "/packages")).json.checks.length, 1);
  const act = (await call(e, "GET", "/activity")).json.items.find((a) => a.kind === "package.checked");
  assert.deepEqual(act.detail, { origin: SITE, status: "verified", packageId: "org.example.shop" });
});

test("a link to another origin is not followed and nothing is fetched there", async () => {
  const seen = serve({ [SITE + "/"]: page(["https://other.example/agent.pkg"]) });
  const e = await fresh();
  const r = await call(e, "POST", "/packages/check", { body: { url: SITE } });
  assert.equal(r.json.reason, "package_link_offsite");
  assert.equal(seen.some((u) => u.startsWith("https://other.example")), false);
});

test("at most three links are checked", async () => {
  const pkg = await buildPackage();
  const routes = { [SITE + "/"]: page(["/a.agent.pkg", "/b.agent.pkg", "/c.agent.pkg", "/d.agent.pkg"]) };
  for (const n of "abcd") routes[`${SITE}/${n}.agent.pkg`] = pkg;
  const seen = serve(routes);
  const e = await fresh();
  const r = await call(e, "POST", "/packages/check", { body: { url: SITE } });
  assert.equal(r.json.checks.length, 3);
  assert.equal(seen.includes(SITE + "/d.agent.pkg"), false);
});

test("a page with no link answers no_agent_package", async () => {
  serve({ [SITE + "/"]: page([]) });
  const e = await fresh();
  const r = await call(e, "POST", "/packages/check", { body: { url: SITE } });
  assert.equal(r.status, 404);
  assert.equal(r.json.reason, "no_agent_package");
});

test("a pasted .agent.pkg URL on the site is checked directly", async () => {
  const pkg = await buildPackage({ sign: false });
  const seen = serve({ [SITE + "/pkgs/shop.agent.pkg"]: pkg });
  const e = await fresh();
  const r = await call(e, "POST", "/packages/check", { body: { url: SITE + "/pkgs/shop.agent.pkg" } });
  assert.equal(r.json.checks[0].status, "unsigned");
  assert.equal(seen.includes(SITE + "/"), false, "the page isn't needed");
});

test("a private address is refused before any fetch", async () => {
  const seen = serve({});
  const e = await fresh();
  for (const url of ["https://10.0.0.1", "https://127.0.0.1/agent.pkg", "http://shop.example", "not a url"]) {
    const r = await call(e, "POST", "/packages/check", { body: { url } });
    assert.notEqual(r.status, 200, url);
  }
  assert.deepEqual(seen, []);
});

test("the daily limit and the 20-check cap apply", async () => {
  const pkg = await buildPackage();
  const routes = {};
  for (let i = 0; i < 22; i++) routes[`${SITE}/p${i}.agent.pkg`] = pkg;
  serve(routes);
  const e = await fresh({ WS_PACKAGE_CHECKS_DAY: "21" });
  for (let i = 0; i < 21; i++) assert.equal((await call(e, "POST", "/packages/check", { body: { url: `${SITE}/p${i}.agent.pkg` } })).status, 200, String(i));
  const list = (await call(e, "GET", "/packages")).json.checks;
  assert.equal(list.length, 20, "the oldest is dropped");
  assert.equal(list.some((c) => c.packageUrl.endsWith("/p0.agent.pkg")), false);
  const over = await call(e, "POST", "/packages/check", { body: { url: `${SITE}/p21.agent.pkg` } });
  assert.equal(over.status, 429);
  assert.equal(over.json.reason, "rate_limited");
});

test("another workspace can't see or delete a check", async () => {
  serve({ [SITE + "/agent.pkg"]: await buildPackage() });
  const e = await fresh();
  const c = (await call(e, "POST", "/packages/check", { body: { url: SITE + "/agent.pkg" } })).json.checks[0];
  assert.equal((await call(e, "GET", "/packages", { secret: S2 })).json.checks.length, 0);
  assert.equal((await call(e, "DELETE", `/packages/${c.id}`, { secret: S2 })).status, 404);
  assert.equal((await call(e, "DELETE", `/packages/${c.id}`)).status, 200);
  assert.equal((await call(e, "GET", "/packages")).json.checks.length, 0);
});

test("a package over 4 MiB is package_too_large without reading it all", async () => {
  globalThis.fetch = async () => new Response(new Uint8Array(16), { status: 200, headers: { "content-length": String(5 * 1024 * 1024) } });
  const e = await fresh();
  const r = await call(e, "POST", "/packages/check", { body: { url: SITE + "/big.agent.pkg" } });
  assert.equal(r.json.checks[0].status, "invalid");
  assert.equal(r.json.checks[0].reason, "package_too_large");
});

test("findPackageLinks reads rel lists, resolves relative hrefs and keeps the page's order", () => {
  const html = `<link href="/a.agent.pkg" rel="agent-package"><LINK REL="stylesheet agent-package" HREF='b.agent.pkg'><link rel="stylesheet" href="/x.css">`;
  assert.deepEqual(findPackageLinks(html, SITE + "/shop/"), [SITE + "/a.agent.pkg", SITE + "/shop/b.agent.pkg"]);
});
