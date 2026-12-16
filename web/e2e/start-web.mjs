// Builds W3GENT for http://localhost:<port> once, then serves it with `next start`.
// Usage: node e2e/start-web.mjs <port> <backendUrl> [--no-build]
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TEST_BACKEND_KEY } from "./start-worker-key.mjs";

const web = fileURLToPath(new URL("..", import.meta.url));
const [port = "4100", backend = "http://127.0.0.1:7788", flag] = process.argv.slice(2);
const shell = process.platform === "win32";
const npm = shell ? "npm.cmd" : "npm";
const npx = shell ? "npx.cmd" : "npx";
const env = { ...process.env, W3GENT_ORIGIN: "http://localhost:4100", W3GENT_WATCH_CALLERS: "http://127.0.0.1:7806", NEXT_PUBLIC_DEMO_SHOP: "http://127.0.0.1:7802", NEXT_PUBLIC_DEMO_REPAIR: "http://127.0.0.1:7806", NEXT_PUBLIC_E2E: "1", BACKEND_URL: backend, BACKEND_AUTH: TEST_BACKEND_KEY };
if (flag !== "--no-build") {
  const built = spawnSync(npm, ["run", "build"], { cwd: web, env, stdio: "inherit", shell });
  if (built.status !== 0) process.exit(built.status ?? 1);
}
const child = spawn(npx, ["next", "start", "-p", port], { cwd: web, env, stdio: "inherit", shell });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
