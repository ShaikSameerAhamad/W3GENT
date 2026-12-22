import { createD1 } from "./d1-stub.mjs";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export const KEY = "test-backend-key-0123456789";
// Three valid workspace secrets (43 base64url characters each).
export const S1 = "A".repeat(43);
export const S2 = "B".repeat(42) + "_";
export const S3 = "c-".repeat(21) + "z";

export function env(overrides = {}) {
  const DB = createD1([here("../migrations/0001_foundation.sql"), here("../migrations/0002_sites.sql"), here("../migrations/0003_trust.sql"), here("../migrations/0004_listings.sql"), here("../migrations/0005_found_at.sql"), here("../migrations/0006_reuse.sql"), here("../migrations/0007_watches.sql"), here("../migrations/0008_watch_fixes.sql"), here("../migrations/0009_watch_callers.sql"), here("../migrations/0010_webagentica.sql"), here("../migrations/0011_webagentica_fixes.sql"), here("../migrations/0012_owner_workspace.sql"), here("../migrations/0013_owner_analytics.sql"), here("../migrations/0014_kit_hook.sql"), here("../migrations/0015_callbacks.sql"), here("../migrations/0016_test_snapshots.sql"), here("../migrations/0017_watch_pairs.sql"), here("../migrations/0018_site_checks.sql"), here("../migrations/0019_shop_watches.sql"), here("../migrations/0020_events.sql"), here("../migrations/0021_listing_category.sql"), here("../migrations/0022_widgets.sql")]);
  return { DB, BACKEND_KEY: KEY, ...overrides };
}

export async function callWorker(worker, env, method, path, { body, headers = {}, auth = KEY, secret } = {}) {
  const init = { method, headers: { ...(auth ? { "x-demo-auth": auth } : {}), ...(secret ? { "x-workspace-secret": secret } : {}), ...headers } };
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
