// Starts w3gent-api locally for browser tests: local D1 with migrations applied, test-only secrets,
// and the free-AI upstream pointed at the stub router. Never uses real keys.
import { writeFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TEST_BACKEND_KEY } from "./start-worker-key.mjs";

const worker = fileURLToPath(new URL("../../worker/", import.meta.url));
const port = process.env.WORKER_PORT || "8788";
const router = process.env.STUB_ROUTER_URL || "http://127.0.0.1:8789/v1/chat/completions";

// Test-only push keys, made fresh on every start and never stored anywhere else.
const vapid = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", vapid.privateKey);
const vapidPublic = Buffer.from(await crypto.subtle.exportKey("raw", vapid.publicKey)).toString("base64url");
const pushStoreKey = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");

writeFileSync(
  worker + ".dev.vars",
  [
    `BACKEND_KEY=${TEST_BACKEND_KEY}`,
    "NVIDIA_API_KEY=stub",
    `LLM_UPSTREAM=${router}`,
    "LLM_IP_10MIN=1000",
    "LLM_IP_DAY=10000",
    "WS_NEW_IP_DAY=1000000",
    "VERIFY_ALLOW_LOOPBACK=1",
    `VAPID_PUBLIC_KEY=${vapidPublic}`,
    `VAPID_PRIVATE_JWK='${JSON.stringify({ kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y })}'`,
    `PUSH_STORE_KEY=${pushStoreKey}`,
    "PUSH_PER_RUN=10",
    "DEMO_ORIGINS=http://127.0.0.1:8802",
    // W3GENT Events: test-only keys for cursors and sealed webhook secrets.
    `EVENTS_CURSOR_KEY=${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url")}`,
    `EVENTS_STORE_KEY=${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url")}`,
  ].join("\n") + "\n",
);
const shell = process.platform === "win32";
const npx = shell ? "npx.cmd" : "npx";
// Every run starts from an empty local D1: rows left by earlier runs (hundreds of active watches on
// the fixture shop) would otherwise fill the every-minute run's batch and starve new watches.
rmSync(worker + ".wrangler/state/v3/d1", { recursive: true, force: true });
const migrate = spawnSync(npx, ["wrangler", "d1", "migrations", "apply", "DB", "--local"], { cwd: worker, stdio: "inherit", shell });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);
// --test-scheduled: GET /__scheduled?cron=... runs a Cron Trigger on demand (local only).
const child = spawn(npx, ["wrangler", "dev", "--local", "--test-scheduled", "--port", port, "--ip", "127.0.0.1"], { cwd: worker, stdio: "inherit", shell });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
