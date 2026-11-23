// Generates W3GENT's backend key and pipes it straight into Cloudflare (Worker secret BACKEND_KEY)
// and Vercel (env BACKEND_AUTH for production, preview and development). Never prints it.
// Usage (from web/): node scripts/set-backend-key.mjs    Redeploy the site afterwards.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WEB = fileURLToPath(new URL("..", import.meta.url));
const WORKER = fileURLToPath(new URL("../../worker/", import.meta.url));
const { projectId, orgId } = JSON.parse(readFileSync(WEB + ".vercel/project.json", "utf8"));
const shell = process.platform === "win32";

function run(cmd, args, input, cwd) {
  const quoted = shell ? args.map((a) => (/[&|<>^ ]/.test(a) ? `"${a}"` : a)) : args;
  const r = spawnSync(cmd, quoted, { input, cwd, encoding: "utf8", shell, stdio: ["pipe", "pipe", "pipe"] });
  if (r.status !== 0) {
    console.error(`${cmd} ${args.slice(0, 3).join(" ")} failed: ${(r.stderr || r.stdout || "").split("\n").slice(-4).join(" ")}`);
    process.exit(1);
  }
}

const value = randomBytes(32).toString("hex");
run("npx", ["--yes", "wrangler@4", "secret", "put", "BACKEND_KEY"], value, WORKER);
const body = JSON.stringify({ key: "BACKEND_AUTH", value, type: "encrypted", target: ["production", "preview", "development"] });
run("npx", ["--yes", "vercel", "api", `/v10/projects/${projectId}/env?upsert=true&teamId=${orgId}`, "-X", "POST", "--input", "-", "--silent"], body, WEB);
console.log("done");
