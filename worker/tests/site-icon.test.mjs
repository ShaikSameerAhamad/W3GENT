// A site's favicon, read by W3GENT's server so a visitor's browser never contacts the site for it.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { env, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';
async function setup(icons) {
  serve({ decl: VOLT_DECL, feed: feed(0) });
  const e = env();
  const { site } = await siteWithCapabilities(e);
  const inner = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, init) => {
    const path = String(url).replace(new URL(BASE).origin, "");
    if (!path.startsWith("/favicon.")) return inner(url, init);
    asked.push([path, init.redirect]);
    return icons[path]?.() ?? new Response("no", { status: 404 });
  };
  return { e, site, asked };
}
const icon = async (e, id, opts) => call(e, "GET", `/sites/${id}/icon`, opts);

test("a PNG favicon comes back as a data address, never following a redirect", async () => {
  const { e, site, asked } = await setup({ "/favicon.ico": () => new Response(PNG) });
  const r = await icon(e, site.id);
  assert.equal(r.json.icon, "data:image/png;base64," + Buffer.from(PNG).toString("base64"));
  assert.deepEqual(asked, [["/favicon.ico", "manual"]]);
});

test("an SVG favicon is used when there is no .ico", async () => {
  const { e, site } = await setup({ "/favicon.svg": () => new Response(SVG, { headers: { "content-type": "image/svg+xml" } }) });
  assert.match((await icon(e, site.id)).json.icon, /^data:image\/svg\+xml;base64,/);
});

test("a page served as favicon, a redirect or an oversized file gives no icon", async () => {
  for (const bad of [() => new Response("<html>", { headers: { "content-type": "text/html" } }), () => new Response(null, { status: 302, headers: { location: "https://other.example/x.ico" } }), () => new Response(new Uint8Array(70000))]) {
    const { e, site } = await setup({ "/favicon.ico": bad });
    assert.equal((await icon(e, site.id)).json.icon, null);
    restoreFetch();
  }
});

test("only the workspace that added the site may ask", async () => {
  const { e, site, asked } = await setup({ "/favicon.ico": () => new Response(PNG) });
  await call(e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await icon(e, site.id, { secret: S2 })).status, 404);
  assert.equal(asked.length, 0);
});
