// Deploys a shop backend only when its admin secrets are set as Secrets.
// Usage (from provider-sites/backend-worker): node scripts/deploy.mjs voltparts|mendwell
// Why: keep_vars = false removes dashboard Text variables on every deploy; a Secret survives.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const REQUIRED = ["ADMIN_PASSWORD", "ADMIN_SESSION_KEY", "BACKEND_KEY"];

export function missingSecrets(listJson) {
  let names;
  try {
    names = new Set(JSON.parse(listJson).map((s) => s.name));
  } catch {
    return [...REQUIRED];
  }
  return REQUIRED.filter((n) => !names.has(n));
}

const wrangler = (args, opts = {}) => spawnSync("npx", ["wrangler", ...args], { cwd: fileURLToPath(new URL("..", import.meta.url)), shell: true, encoding: "utf8", ...opts });

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const env = process.argv[2];
  if (!["voltparts", "mendwell"].includes(env)) {
    console.error("Usage: node scripts/deploy.mjs voltparts|mendwell");
    process.exit(2);
  }
  const listed = wrangler(["secret", "list", "--env", env]);
  const missing = missingSecrets(listed.stdout.slice(listed.stdout.indexOf("[")));
  if (missing.length) {
    console.error(`Not deploying ${env}: missing Secret(s) ${missing.join(", ")}.`);
    console.error("Set the admin password with provider-sites\\set-admin-password.ps1 (it saves it as a Secret).");
    process.exit(1);
  }
  process.exit(wrangler(["deploy", "--env", env], { stdio: "inherit" }).status ?? 1);
}
