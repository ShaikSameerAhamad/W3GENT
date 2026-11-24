// Fixture agentic sites for browser tests only: each folder in fixtures/sites is served on its own
// loopback port (its own origin). All send CORS * except "nocors". GET /__log on a port returns
// the requests that site received, so tests can prove what a partner did or didn't get.
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITES = { good: 8790, nocors: 8791, malformed: 8792, cycle_a: 8793, cycle_b: 8794, loop: 8795, outbound: 8796, never: 8797, nested: 8798, split: 8799 };
const root = fileURLToPath(new URL("./fixtures/sites/", import.meta.url));

for (const [name, port] of Object.entries(SITES)) {
  const log = [];
  http
    .createServer((req, res) => {
      if (req.url === "/__log") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(log));
      }
      log.push({ path: req.url, method: req.method, headers: req.headers });
      const cors = name === "nocors" ? {} : { "access-control-allow-origin": "*" };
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
