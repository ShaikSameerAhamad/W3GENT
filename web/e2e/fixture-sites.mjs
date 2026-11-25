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

const SITES = { good: 8790, nocors: 8791, malformed: 8792, cycle_a: 8793, cycle_b: 8794, loop: 8795, outbound: 8796, never: 8797, nested: 8798, split: 8799, changing: 8800, verified: 8801, shop: 8802, host: 8803, otherhost: 8804 };
const FOLDER = { otherhost: "host" };
const root = fileURLToPath(new URL("./fixtures/sites/", import.meta.url));
const runtimeRoot = fileURLToPath(new URL("../public/runtime/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".txt": "text/plain" };
const typeOf = (file) => TYPES[file.slice(file.lastIndexOf("."))] || "application/json";

for (const [name, port] of Object.entries(SITES)) {
  const log = [];
  let version = "v1"; // "v1", "v2" or "cosmetic" (v1 reformatted)
  let verifyText = null;
  let declaration = null; // null: the file on disk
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
      if (name === "shop" && req.url === "/__reset") {
        declaration = null;
        verifyText = null;
        log.length = 0;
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
      if (name === "shop" && req.method === "GET" && req.url.startsWith("/runtime/")) {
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
      if (pathname === "/" && (FOLDER[name] || name) === "host") pathname = "/index.html";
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
