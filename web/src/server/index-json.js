// The open index as a public file: https://w3gent.vercel.app/index.json, CC0 data, readable by any
// site or agent (CORS *), cached for 5 minutes. It carries only public facts about sites.
import { backendConfig } from "./backend.js";

const unavailable = () =>
  new Response(JSON.stringify({ ok: false, reason: "index_unavailable" }), {
    status: 503,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-store" },
  });

export async function indexJsonResponse(upstream) {
  if (!upstream?.ok) return unavailable();
  const text = await upstream.text();
  try {
    JSON.parse(text);
  } catch {
    return unavailable();
  }
  return new Response(text, {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600", "x-content-type-options": "nosniff" },
  });
}

export async function fetchIndexJson({ env = process.env, fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const target = backendConfig(env);
  if (!target) return unavailable();
  try {
    const upstream = await fetchImpl(new URL("/index", target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(timeoutMs) });
    return indexJsonResponse(upstream);
  } catch {
    return unavailable();
  }
}
