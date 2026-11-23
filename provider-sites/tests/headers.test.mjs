// Content-Security-Policy and framing rules in each site's vercel.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL("../" + p, import.meta.url));
const MAIN = "/((?!bridge/|admin).*)";
const SITES = { voltparts: "https://mendwell-agentic.vercel.app", mendwell: "https://voltparts-agentic.vercel.app" };

function rules(site) {
  return JSON.parse(readFileSync(root(`${site}/vercel.json`), "utf8")).headers;
}
function csp(site, source) {
  const rule = rules(site).find((r) => r.source === source);
  assert.ok(rule, `${site}: no header rule for ${source}`);
  const value = rule.headers.find((h) => h.key === "Content-Security-Policy")?.value;
  assert.ok(value, `${site}: no CSP on ${source}`);
  return Object.fromEntries(value.split(";").map((d) => d.trim()).filter(Boolean).map((d) => { const [k, ...v] = d.split(/\s+/); return [k, v]; }));
}
function builtRouters(site) {
  const ui = root(`.build/${site}/public/runtime/ui.js`);
  assert.ok(existsSync(ui), `run node scripts/build-local.mjs ${site} first`);
  const text = readFileSync(ui, "utf8");
  const routers = [...text.matchAll(/"?router"?:\s*"(https:\/\/[^"]+)"/g)].map((m) => new URL(m[1]).origin);
  const or = readFileSync(root(`.build/${site}/public/runtime/openrouter-connect.js`), "utf8").match(/ROUTER = "(https:\/\/[^"]+)"/);
  return [...new Set([...routers, new URL(or[1]).origin])];
}

for (const [site, partner] of Object.entries(SITES)) {
  test(`${site}: main CSP is restrictive and allows every provider router and the partner`, () => {
    const p = csp(site, MAIN);
    assert.deepEqual(p["default-src"], ["'self'"]);
    assert.deepEqual(p["script-src"], ["'self'"]);
    assert.deepEqual(p["object-src"], ["'none'"]);
    assert.deepEqual(p["frame-ancestors"], ["'self'"]);
    assert.deepEqual(p["base-uri"], ["'self'"]);
    assert.deepEqual(p["form-action"], ["'self'"]);
    for (const origin of builtRouters(site)) assert.ok(p["connect-src"].includes(origin), `connect-src lacks ${origin}`);
    assert.ok(p["connect-src"].includes(partner));
    assert.ok(p["frame-src"].includes(partner));
    assert.ok(!p["connect-src"].includes("*"));
  });

  test(`${site}: /bridge may be framed by any site; /admin by none and is noindex`, () => {
    assert.equal(csp(site, "/bridge/(.*)")["frame-ancestors"], undefined, "the skill: send no frame-ancestors for bridge/");
    assert.deepEqual(csp(site, "/admin(.*)")["frame-ancestors"], ["'none'"]);
    const admin = rules(site).find((r) => r.source === "/admin(.*)");
    assert.ok(admin.headers.some((h) => h.key === "X-Robots-Tag" && h.value === "noindex"));
  });

  test(`${site}: public agent files keep CORS *`, () => {
    for (const source of ["/agent-manifest.json", "/:path*.network.json", "/.well-known/:path*", "/links.json"]) {
      const rule = rules(site).find((r) => r.source === source);
      assert.ok(rule?.headers.some((h) => h.key === "Access-Control-Allow-Origin" && h.value === "*"), source);
    }
  });
}

for (const site of Object.keys(SITES)) {
  test(`${site}: CSP rules never overlap, so each path gets exactly one policy`, () => {
    const withCsp = rules(site).filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy"));
    const paths = ["/", "/index.html", "/runtime/ui.js", "/bridge/action-bridge.html", "/bridge/bridge-actions.js", "/admin", "/admin.js", "/admin-core.js"];
    for (const path of paths) {
      const matching = withCsp.filter((r) => new RegExp("^" + r.source + "$").test(path)).map((r) => r.source);
      assert.equal(matching.length, 1, `${path} matches ${matching.join(", ") || "no"} CSP rule(s)`);
    }
  });
}
