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

// Plan 7b: W3GENT's WebAgentica signed agent index (/index.agents.json) and the public key to pin
// for it (/index.agents.pub.pem). Public, CORS *, cached an hour (the index changes at most daily).
const CACHE_HOUR = "public, max-age=3600, s-maxage=3600";
export async function fetchSignedIndex(which, { env = process.env, fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const target = backendConfig(env);
  if (!target) return unavailable();
  try {
    const upstream = await fetchImpl(new URL(which === "key" ? "/index/agents/key" : "/index/agents", target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(timeoutMs) });
    if (!upstream.ok) return unavailable();
    const text = await upstream.text();
    if (which === "key") {
      if (!text.startsWith("-----BEGIN PUBLIC KEY-----")) return unavailable();
      return new Response(text, { status: 200, headers: { "content-type": "application/x-pem-file", "access-control-allow-origin": "*", "cache-control": CACHE_HOUR, "x-key-fingerprint": upstream.headers.get("x-key-fingerprint") || "", "x-content-type-options": "nosniff" } });
    }
    JSON.parse(text);
    return new Response(text, { status: 200, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": CACHE_HOUR, "x-content-type-options": "nosniff" } });
  } catch {
    return unavailable();
  }
}

// Differentiator 3: the public key that verifies callbacks to calling sites (/events.pub.pem).
export async function fetchEventsKey({ env = process.env, fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const target = backendConfig(env);
  if (!target) return unavailable();
  try {
    const upstream = await fetchImpl(new URL("/events/key", target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(timeoutMs) });
    const text = upstream.ok ? await upstream.text() : "";
    if (!text.startsWith("-----BEGIN PUBLIC KEY-----")) return unavailable();
    return new Response(text, { status: 200, headers: { "content-type": "application/x-pem-file", "access-control-allow-origin": "*", "cache-control": CACHE_HOUR, "x-key-fingerprint": upstream.headers.get("x-key-fingerprint") || "", "x-content-type-options": "nosniff" } });
  } catch {
    return unavailable();
  }
}
