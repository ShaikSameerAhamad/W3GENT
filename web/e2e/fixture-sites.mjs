// Fixture agentic sites for browser tests only: each folder in fixtures/sites is served on its own
// loopback port (its own origin). All send CORS * except "nocors". GET /__log on a port returns
// the requests that site received, so tests can prove what a partner did or didn't get.
// Test-only controls: GET /__flip on "changing" switches it to its second network version, and
// PUT /.well-known/w3gent-verify.txt on "verified" stores the body as that file.
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITES = { good: 8790, nocors: 8791, malformed: 8792, cycle_a: 8793, cycle_b: 8794, loop: 8795, outbound: 8796, never: 8797, nested: 8798, split: 8799, changing: 8800, verified: 8801 };
const root = fileURLToPath(new URL("./fixtures/sites/", import.meta.url));

for (const [name, port] of Object.entries(SITES)) {
  const log = [];
  let flipped = false;
  let verifyText = null;
  http
    .createServer((req, res) => {
      if (req.url === "/__log") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(log));
      }
      log.push({ path: req.url, method: req.method, headers: req.headers });
      const cors = name === "nocors" ? {} : { "access-control-allow-origin": "*" };
      if (name === "changing" && req.url === "/__flip") {
        flipped = true;
        res.writeHead(200, cors);
        return res.end("flipped");
      }
      if (name === "changing" && req.url === "/fixture_changing.network.json") {
        res.writeHead(200, { "content-type": "application/json", ...cors });
        return res.end(readFileSync(root + "changing/" + (flipped ? "v2" : "v1") + ".network.json"));
      }
      if (name === "verified" && req.url === "/.well-known/w3gent-verify.txt") {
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
      const file = root + name + decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (req.method === "GET" && existsSync(file) && !file.endsWith("/")) {
        res.writeHead(200, { "content-type": "application/json", ...cors });
        return res.end(readFileSync(file));
      }
      res.writeHead(404, cors);
      res.end("not found");
    })
    .listen(port, "127.0.0.1");
}
console.log("fixture sites on " + Object.values(SITES).join(", "));
