import { createD1 } from "./d1-stub.mjs";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export const KEY = "test-backend-key-0123456789";

export function voltEnv(overrides = {}) {
  const DB = createD1([here("../migrations/0001_baseline.sql"), here("../migrations/0002_foundation.sql"), here("../migrations/0003_w3gent_events.sql"), here("../seed-local.sql"), here("../migrations/0004_demo_parts.sql")]);
  return { DB, MODE: "a", PARTNER: "https://mendwell-agentic.vercel.app", BACKEND_KEY: KEY, ...overrides };
}

export function mendEnv(overrides = {}) {
  const DB = createD1([here("../migrations/0001_baseline.sql"), here("../migrations/0002_foundation.sql"), here("../migrations/0003_w3gent_events.sql")]);
  return { DB, MODE: "b", PARTNER: "https://voltparts-agentic.vercel.app", BACKEND_KEY: KEY, ...overrides };
}

export async function callWorker(worker, env, method, path, { body, headers = {}, auth = KEY } = {}) {
  const init = { method, headers: { ...(auth ? { "x-demo-auth": auth } : {}), ...headers } };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  const response = await worker.fetch(new Request("https://worker.test" + path, init), env);
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: response.status, json, text, headers: response.headers };
}

export function tomorrowIST() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).filter((x) => x.type !== "literal").map((x) => [x.type, x.value]));
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day) + 86400000).toISOString().slice(0, 10);
}
