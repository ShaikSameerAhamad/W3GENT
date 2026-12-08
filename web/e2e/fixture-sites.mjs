// Fixture agentic sites for browser tests only: each folder in fixtures/sites is served on its own
// loopback port (its own origin). All send CORS * except "nocors". GET /__log on a port returns
// the requests that site received, so tests can prove what a partner did or didn't get.
// Test-only controls: GET /__flip on "changing" switches it to its second network version,
// /__cosmetic serves the first one reformatted (same content), /__reset goes back to the first; and
// PUT /.well-known/w3gent-verify.txt on "verified" and "shop" stores the body as that file.
// "shop" has a real action bridge (the runtime is served from web/public/runtime) and a reuse
// declaration: PUT /.well-known/w3gent.json replaces it, /__reset restores it. "host" and
// "otherhost" serve the same host page (folder host/) on two origins, for embeds.
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITES = { good: 8790, nocors: 8791, malformed: 8792, cycle_a: 8793, cycle_b: 8794, loop: 8795, outbound: 8796, never: 8797, nested: 8798, split: 8799, changing: 8800, verified: 8801, shop: 8802, host: 8803, otherhost: 8804, repairs: 8806, repairs_other: 8807, pkgsite: 8808 };
// "repairs" calls W3GENT's network (Plan 7); "repairs_other" is the same caller on an origin W3GENT
// doesn't list for start_watch.
const FOLDER = { otherhost: "host", repairs_other: "repairs" };
const RUNTIME_SITES = ["shop", "repairs", "repairs_other"];
// "pkgsite" (Plan 7b) publishes WebAgentica agent packages built here with the Worker's test-only
// builder: a signed one, an unsigned one, and a link to another origin that must not be followed.
// "shop" also serves its own signed package at /agent.pkg.
const { buildPackage } = await import(new URL("../../worker/tests/pkg-helpers.mjs", import.meta.url).href);
const PACKAGES = { signed: await buildPackage(), unsigned: await buildPackage({ sign: false }) };
const PKG_PAGE = '<!doctype html><html><head><title>Package site</title><link rel="agent-package" type="application/vnd.webagents.agent-package" href="/agent.pkg"><link rel="agent-package" href="/other.agent.pkg"><link rel="agent-package" href="http://127.0.0.1:8790/elsewhere.agent.pkg"></head><body>A site that publishes agent packages.</body></html>';
const root = fileURLToPath(new URL("./fixtures/sites/", import.meta.url));
const runtimeRoot = fileURLToPath(new URL("../public/runtime/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".txt": "text/plain" };
const typeOf = (file) => TYPES[file.slice(file.lastIndexOf("."))] || "application/json";

for (const [name, port] of Object.entries(SITES)) {
  const log = [];
  let version = "v1"; // "v1", "v2" or "cosmetic" (v1 reformatted)
  let verifyText = null;
  let declaration = null; // null: the file on disk
  // "shop"'s public stock feed (watchable): GET /__stock?n=3&rev=7 sets it, ?fail=503 makes it fail.
  const stock = { n: 0, rev: "1", fail: 0, at: "2026-11-25T00:00:00.000Z" };
  // O2: GET /__item?sku=X&n=2 adds an item to "shop"'s feed, so a test can watch an item no other test does.
  const extraItems = new Map();
  // The waiting front door: "shop"'s one demo item, restocked by POST /api/public/demo-restock.
  let demoStock = 0;
  http
    .createServer((req, res) => {
      if (req.url === "/__log") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(log));
      }
      log.push({ path: req.url, method: req.method, headers: req.headers });
      const cors = name === "nocors" ? {} : { "access-control-allow-origin": "*" };
      if (name === "changing" && ["/__flip", "/__cosmetic", "/__reset"].includes(req.url)) {
        version = req.url === "/__flip" ? "v2" : req.url === "/__cosmetic" ? "cosmetic" : "v1";
        verifyText = null;
        res.writeHead(200, cors);
        return res.end(version);
      }
      if (name === "changing" && req.url === "/fixture_changing.network.json") {
        res.writeHead(200, { "content-type": "application/json", ...cors });
        const file = readFileSync(root + "changing/" + (version === "v2" ? "v2" : "v1") + ".network.json", "utf8");
        return res.end(version === "cosmetic" ? JSON.stringify(JSON.parse(file)) : file);
      }
      if (name === "shop" && req.url.startsWith("/__stock")) {
        const q = new URL(req.url, "http://x").searchParams;
        if (q.has("fail")) stock.fail = Number(q.get("fail"));
        else {
          stock.fail = 0;
          stock.n = Number(q.get("n") ?? stock.n);
          stock.rev = q.get("rev") ?? String(Number(stock.rev) + 1);
          stock.at = new Date().toISOString();
        }
        res.writeHead(200, cors);
        return res.end(JSON.stringify(stock));
      }
      if (name === "shop" && req.url === "/api/stock.json") {
        if (stock.fail) {
          res.writeHead(stock.fail, cors);
          return res.end("down");
        }
        res.writeHead(200, { "content-type": "application/json", ...cors });
        return res.end(JSON.stringify({ updatedAt: stock.at, items: [{ sku: "BAT-1", stock: stock.n, revision: stock.rev }, { sku: "CHR-2", stock: 9, revision: "1" }, { sku: "DEMO-PXL7A-01", stock: demoStock, revision: String(demoStock + 1) }, ...[...extraItems].map(([sku, n]) => ({ sku, stock: n, revision: "1" }))] }));
      }
      if (name === "shop" && req.url === "/api/public/demo-restock" && req.method === "POST") {
        demoStock = 3;
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ ok: true, stock: 3 }));
      }
      if (name === "shop" && req.url.startsWith("/__item")) {
        const q = new URL(req.url, "http://x").searchParams;
        extraItems.set(String(q.get("sku")).slice(0, 40), Number(q.get("n") ?? 0));
        res.writeHead(200, cors);
        return res.end("ok");
      }
      // O2: the shop's receipt check link (status only), as VoltParts and Mendwell answer it.
      if (name === "shop" && req.url.startsWith("/api/receipts/check")) {
        const q = new URL(req.url, "http://x").searchParams;
        res.writeHead(200, { "content-type": "application/json", ...cors });
        const ok = q.get("reference") === "SHOP-0001" && q.get("check") === "shopcheck";
        return res.end(JSON.stringify(ok ? { ok: true, reference: "SHOP-0001", kind: "reservation", status: "reserved", createdAt: stock.at, demo: true } : { ok: false, reason: "Receipt not found." }));
      }
      if (name === "shop" && req.url === "/__reset") {
        declaration = null;
        verifyText = null;
        log.length = 0;
        Object.assign(stock, { n: 0, rev: "1", fail: 0 });
        demoStock = 0;
        res.writeHead(200, cors);
        return res.end("reset");
      }
      if (name === "shop" && req.url === "/.well-known/w3gent.json") {
        if (req.method === "PUT") {
          let body = "";
          req.on("data", (c) => (body += c));
          req.on("end", () => {
            declaration = body;
            res.writeHead(200, cors);
            res.end("stored");
          });
          return;
        }
        if (declaration !== null) {
          res.writeHead(200, { "content-type": "application/json", ...cors });
          return res.end(declaration);
        }
      }
      // The caller sites' own free router (same origin, as the runtime requires for no key),
      // forwarded to the deterministic stub router on 8789.
      if ((FOLDER[name] || name) === "repairs" && req.url.startsWith("/api/llm/")) {
        const up = http.request({ host: "127.0.0.1", port: 8789, path: req.url.slice("/api/llm".length), method: req.method, headers: { "content-type": req.headers["content-type"] || "application/json" } }, (r) => {
          res.writeHead(r.statusCode || 502, { "content-type": r.headers["content-type"] || "application/json", "cache-control": "no-store" });
          r.pipe(res);
        });
        up.on("error", () => {
          res.writeHead(502);
          res.end("stub router down");
        });
        req.pipe(up);
        return;
      }
      if (name === "pkgsite" && req.method === "GET" && (req.url === "/" || req.url === "/agent.pkg" || req.url === "/other.agent.pkg")) {
        if (req.url === "/") {
          res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
          return res.end(PKG_PAGE);
        }
        res.writeHead(200, { "content-type": "application/vnd.webagents.agent-package" });
        return res.end(Buffer.from(req.url === "/agent.pkg" ? PACKAGES.signed : PACKAGES.unsigned));
      }
      if (name === "shop" && req.method === "GET" && req.url === "/agent.pkg") {
        res.writeHead(200, { "content-type": "application/vnd.webagents.agent-package", ...cors });
        return res.end(Buffer.from(PACKAGES.signed));
      }
      if (RUNTIME_SITES.includes(name) && req.method === "GET" && req.url.startsWith("/runtime/")) {
        const file = runtimeRoot + decodeURIComponent(new URL(req.url, "http://x").pathname.slice("/runtime/".length));
        if (existsSync(file) && !file.endsWith("/")) {
          res.writeHead(200, { "content-type": typeOf(file), ...cors });
          return res.end(readFileSync(file));
        }
      }
      if ((name === "verified" || name === "shop") && req.url === "/.well-known/w3gent-verify.txt") {
        if (req.method === "PUT") {
          let body = "";
          req.on("data", (c) => (body += c));
          req.on("end", () => {
            verifyText = body;
            res.writeHead(200, cors);
            res.end("stored");
          });
          return;
        }
        if (verifyText === null) {
          res.writeHead(404, cors);
          return res.end("not found");
        }
        res.writeHead(200, { "content-type": "text/plain", ...cors });
        return res.end(verifyText);
      }
      let pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (pathname === "/" && ["host", "repairs"].includes(FOLDER[name] || name)) pathname = "/index.html";
      const file = root + (FOLDER[name] || name) + pathname;
      if (req.method === "GET" && existsSync(file) && !file.endsWith("/")) {
        res.writeHead(200, { "content-type": typeOf(file), ...cors });
        return res.end(readFileSync(file));
      }
      res.writeHead(404, cors);
      res.end("not found");
    })
    .listen(port, "127.0.0.1");
}
console.log("fixture sites on " + Object.values(SITES).join(", "));

// Open 3: a WooCommerce shop with no W3GENT file (port 8809). Its Store API answers one simple
// product, "mug"; GET /__woo?price=1299&stock=0 changes it (price in minor units, 2 decimals).
const woo = { price: 1500, stock: 1 };
const WOO = "http://127.0.0.1:8809";
http
  .createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname === "/__woo") {
      if (u.searchParams.has("price")) woo.price = Number(u.searchParams.get("price"));
      if (u.searchParams.has("stock")) woo.stock = Number(u.searchParams.get("stock"));
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(woo));
    }
    if (req.method === "GET" && u.pathname === "/wp-json/wc/store/v1/products") {
      const product = { id: 41, name: "Enamel Camp Mug &amp; Lid", slug: "mug", type: "simple", permalink: WOO + "/product/mug/", is_in_stock: Boolean(woo.stock), prices: { price: String(woo.price), regular_price: String(woo.price), sale_price: String(woo.price), price_range: null, currency_code: "USD", currency_minor_unit: 2 } };
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(u.searchParams.get("slug") === "mug" ? [product] : []));
    }
    if (req.method === "GET" && u.pathname === "/product/mug/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end("<!doctype html><title>Enamel Camp Mug</title><h1>Enamel Camp Mug &amp; Lid</h1>");
    }
    res.writeHead(404);
    res.end("not found");
  })
  .listen(8809, "127.0.0.1");

// A stub push service for browser tests (port 8805): POST /push/<id> stores the encrypted body
// and headers the Worker sent; GET /__pushes lists them (base64url bodies), ?reset=1 clears them.
const pushes = [];
http
  .createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    if (req.method === "GET" && u.pathname === "/__pushes") {
      if (u.searchParams.has("reset")) pushes.length = 0;
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(pushes));
    }
    if (req.method === "POST" && u.pathname.startsWith("/push/")) {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        pushes.push({ path: u.pathname, headers: req.headers, body: Buffer.concat(chunks).toString("base64url") });
        res.writeHead(201);
        res.end();
      });
      return;
    }
    res.writeHead(404);
    res.end();
  })
  .listen(8805, "127.0.0.1");
