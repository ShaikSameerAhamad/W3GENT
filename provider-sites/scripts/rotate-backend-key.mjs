// Generates secrets and pipes them straight into Cloudflare and Vercel. Never prints them.
//
//   node scripts/rotate-backend-key.mjs voltparts|mendwell
//     New BACKEND_KEY on the Worker, and the same value as Vercel's BACKEND_AUTH
//     (production, preview, development). Run it only after the deployed Worker accepts
//     BACKEND_KEY (src/index.js backendAuthorized): live deployments keep the old value
//     until they are redeployed, and the Worker still accepts the legacy BACKEND_SECRET.
//
//   node scripts/rotate-backend-key.mjs voltparts|mendwell --session-key
//     New ADMIN_SESSION_KEY on the Worker only (signs admin sessions; rotating signs everyone out).
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const PROJECTS = { voltparts: "prj_FtfQpBvCimc6zMFFMi2FSJMcffPv", mendwell: "prj_oIbhh8ZqKwQUpcfi3a9keK4pohpc" };
const TEAM = "team_41gjjuf4TJ3X86fsz3FZdYJI";
const WORKER_DIR = fileURLToPath(new URL("../backend-worker/", import.meta.url));
const site = process.argv[2];
if (!PROJECTS[site]) {
  console.error("usage: node scripts/rotate-backend-key.mjs voltparts|mendwell [--session-key]");
  process.exit(2);
}
const shell = process.platform === "win32";

function run(cmd, args, input, cwd) {
  // Through cmd.exe on Windows, quote arguments with shell characters such as "&" in URLs.
  const quoted = shell ? args.map((a) => (/[&|<>^ ]/.test(a) ? `"${a}"` : a)) : args;
  const r = spawnSync(cmd, quoted, { input, cwd, encoding: "utf8", shell, stdio: ["pipe", "pipe", "pipe"] });
  if (r.status !== 0) {
    // stderr from wrangler/vercel never contains the piped value, but keep it short.
    console.error(`${cmd} ${args.slice(0, 3).join(" ")} failed: ${(r.stderr || r.stdout || "").split("\n").slice(-4).join(" ")}`);
    process.exit(1);
  }
}

function putWorkerSecret(name, value) {
  run("npx", ["--yes", "wrangler@4", "secret", "put", name, "--env", site], value, WORKER_DIR);
}

const value = randomBytes(32).toString("hex");
if (process.argv.includes("--session-key")) {
  putWorkerSecret("ADMIN_SESSION_KEY", value);
  console.log("done");
  process.exit(0);
}
putWorkerSecret("BACKEND_KEY", value);
const body = JSON.stringify({ key: "BACKEND_AUTH", value, type: "encrypted", target: ["production", "preview", "development"] });
run("npx", ["--yes", "vercel", "api", `/v10/projects/${PROJECTS[site]}/env?upsert=true&teamId=${TEAM}`, "-X", "POST", "--input", "-", "--silent"], body, join(WORKER_DIR, ".."));
console.log("done");
