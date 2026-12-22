// Headers for /embed/:token. The middleware asks the Worker for the share's current view on every
// load (the Worker re-reads the provider's declaration) and sets frame-ancestors from it, so a host
// page the provider or the share doesn't allow can't frame the embed at all. The embed talks only
// to W3GENT and to the provider's own origin.
import { cspFrom, nonceScript } from "./security-headers.js";
import { backendConfig } from "./backend.js";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const LOOPBACK_HTTP = ["http://127.0.0.1:*", "http://localhost:*"];
export const EMBED_HEADER = "x-w3g-embed";
const MAX_HEADER_BYTES = 16384;

function ancestors(view, { localHost, selfOrigin }) {
  const fa = view?.frameAncestors;
  if (fa === "*") return ["https:", ...(localHost ? LOOPBACK_HTTP : [])];
  if (!Array.isArray(fa) || !fa.length) return ["'none'"];
  return fa.map((o) => (o === selfOrigin ? "'self'" : o));
}

export function embedCsp(nonce, view, { localHost = false, selfOrigin = "https://w3gent.vercel.app" } = {}) {
  // A share talks to its one provider; a widget to each of its sites.
  const list = Array.isArray(view?.providers) ? view.providers : [view?.provider?.origin];
  const providers = list.filter((o) => typeof o === "string" && /^https?:\/\/[^/\s;,'"]+$/.test(o));
  return cspFrom({
    scriptSrc: nonceScript(nonce),
    connect: ["'self'", ...providers],
    frames: providers.length ? providers : ["'none'"],
    extra: [`frame-ancestors ${ancestors(view, { localHost, selfOrigin }).join(" ")}`],
  });
}

// The share's view, { status: "not_found" } or { status: "unavailable" }. Never throws.
export async function fetchEmbedView(token, { env = process.env, fetchImpl = fetch, timeoutMs = 3000 } = {}) {
  if (!TOKEN.test(String(token))) return { status: "not_found" };
  const target = backendConfig(env);
  if (!target) return { status: "unavailable" };
  try {
    const r = await fetchImpl(new URL("/embeds/" + token, target.base), { headers: { "x-demo-auth": target.auth }, signal: AbortSignal.timeout(timeoutMs) });
    if (r.status === 404) return { status: "not_found" };
    if (!r.ok) return { status: "unavailable" };
    const body = await r.json();
    return body?.ok && body.embed && typeof body.embed.status === "string" ? body.embed : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}

const toB64url = (bytes) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

// The view travels from the middleware to the page in a request header (base64url JSON).
export function encodeView(view) {
  const text = toB64url(new TextEncoder().encode(JSON.stringify(view)));
  return text.length > MAX_HEADER_BYTES ? null : text;
}

export function decodeView(header) {
  if (typeof header !== "string" || !/^[A-Za-z0-9_-]+$/.test(header)) return null;
  try {
    const bin = atob(header.replaceAll("-", "+").replaceAll("_", "/"));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}
