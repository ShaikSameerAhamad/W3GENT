// Starts w3gent-api locally for browser tests: local D1 with migrations applied, test-only secrets,
// and the free-AI upstream pointed at the stub router. Never uses real keys.
import { writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TEST_BACKEND_KEY } from "./start-worker-key.mjs";

const worker = fileURLToPath(new URL("../../worker/", import.meta.url));
const port = process.env.WORKER_PORT || "8788";
const router = process.env.STUB_ROUTER_URL || "http://127.0.0.1:8789/v1/chat/completions";

writeFileSync(
  worker + ".dev.vars",
  [`BACKEND_KEY=${TEST_BACKEND_KEY}`, "NVIDIA_API_KEY=stub", `LLM_UPSTREAM=${router}`, "LLM_IP_10MIN=1000", "LLM_IP_DAY=10000", "WS_NEW_IP_DAY=1000000", "VERIFY_ALLOW_LOOPBACK=1"].join("\n") + "\n",
);
const shell = process.platform === "win32";
const npx = shell ? "npx.cmd" : "npx";
const migrate = spawnSync(npx, ["wrangler", "d1", "migrations", "apply", "DB", "--local"], { cwd: worker, stdio: "inherit", shell });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);
const child = spawn(npx, ["wrangler", "dev", "--local", "--port", port, "--ip", "127.0.0.1"], { cwd: worker, stdio: "inherit", shell });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
