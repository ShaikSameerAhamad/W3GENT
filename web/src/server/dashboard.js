// O1: a site's public dashboard (/d/<token>), read from the Worker on the server with the backend key.
// The browser never calls the Worker for it; the page is rendered with what this returns.
import { backendConfig } from "./backend.js";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export async function fetchPublicDashboard(token, { env = process.env, fetchImpl = fetch, ip = "", timeoutMs = 8000 } = {}) {
  if (!TOKEN.test(String(token))) return { status: "not_found" };
  const target = backendConfig(env);
  if (!target) return { status: "unavailable" };
  try {
    const r = await fetchImpl(new URL("/public/dashboards/" + token, target.base), {
      headers: { "x-demo-auth": target.auth, ...(ip ? { "x-client-ip": ip } : {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (r.status === 404) return { status: "not_found" };
    if (!r.ok) return { status: "unavailable" };
    const data = await r.json();
    if (data?.paused) return { status: "paused" };
    if (!data?.ok || !data.site || !data.health) return { status: "unavailable" };
    return { status: "ok", data };
  } catch {
    return { status: "unavailable" };
  }
}
