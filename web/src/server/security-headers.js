// Security headers for w3gent.vercel.app.
// - Public agent files get CORS * so any agentic site can load W3GENT's network.
// - Pages get a per-request nonce CSP (set by src/middleware.ts) that denies framing.
// - The bridge page other sites frame keeps a strict CSP without frame-ancestors.
export const PROVIDER_ORIGINS = ["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"];

// The routers the runtime's AI model settings can call from the browser (same list as the provider sites).
export const ROUTER_ORIGINS = [
  "https://api.otari.ai",
  "https://eu.api.otari.ai",
  "https://openrouter.ai",
  "https://api.openai.com",
  "https://api.anthropic.com",
  "https://api.groq.com",
  "https://generativelanguage.googleapis.com",
];

export const PUBLIC_AGENT_PATHS = [/^\/agent-manifest\.json$/, /^\/[^/]+\.network\.json$/, /^\/links\.json$/, /^\/agent-mcp\.json$/, /^\/\.well-known\/.+/];

export function isPublicAgentPath(pathname) {
  return PUBLIC_AGENT_PATHS.some((re) => re.test(pathname));
}

// connect-src:
// - https: W3GENT reads the public agent files of any site the user approves on its consent card
//   (importing, live tests and partner calls all run in this browser);
// - blob: and data: let the landing's three.js loaders read textures embedded in its GLB models;
// - loopback http only when W3GENT itself is served from this computer (local development, tests).
const LOOPBACK_HTTP = ["http://127.0.0.1:*", "http://localhost:*"];
// frame-src: the runtime loads each partner's bridge page (bridge/action-bridge.html) in a frame on
// the partner's own origin, so any https site the user approves; loopback only on a local host.

export function isLocalHost(host) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(String(host || ""));
}

// Every CSP W3GENT sends, from its parts: connect and frame lists vary by page; the rest is fixed.
export function cspFrom({ scriptSrc, connect, frames, extra = [] }) {
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    `connect-src ${connect.join(" ")}`,
    `frame-src ${frames.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...extra,
  ].join("; ");
}

export const nonceScript = (nonce) => `'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`;

// Which CSP a page gets: only the app reads other sites (after consent), so only the home address
// (the Dashboard) and /app/* have the https: wildcard. The landing (/about), reports and other pages talk to W3GENT alone (Plan 2 minor).
export function cspScope(pathname) {
  return pathname === "/" || pathname === "/app" || String(pathname).startsWith("/app/") ? "app" : "page";
}

// 'wasm-unsafe-eval': the landing's gauntlet decodes its model with meshopt's WebAssembly decoder.
// A caller that names no scope gets the strict page CSP (Plan 5 minor): only /app/* asks for "app".
export function buildCsp(nonce, { localHost = false, scope = "page" } = {}) {
  const app = scope === "app";
  return cspFrom({
    scriptSrc: nonceScript(nonce),
    connect: app ? ["'self'", "https:", "blob:", "data:", ...ROUTER_ORIGINS, ...PROVIDER_ORIGINS, ...(localHost ? LOOPBACK_HTTP : [])] : ["'self'", "blob:", "data:"],
    frames: app ? ["'self'", "https:", ...PROVIDER_ORIGINS, ...(localHost ? LOOPBACK_HTTP : [])] : ["'self'"],
    extra: ["frame-ancestors 'none'"],
  });
}

// W3GENT's own bridge page shares W3GENT's actions with sites that frame it: it needs nothing
// but its own origin, and frames nothing.
export function bridgeCsp() {
  return cspFrom({ scriptSrc: "'self'", connect: ["'self'"], frames: ["'none'"] });
}

export function staticHeaders() {
  const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];
  return [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      ],
    },
    { source: "/agent-manifest.json", headers: cors },
    { source: "/:path*.network.json", headers: cors },
    { source: "/links.json", headers: cors },
    { source: "/agent-mcp.json", headers: cors },
    { source: "/.well-known/:path*", headers: cors },
    { source: "/bridge/:path*", headers: [{ key: "Content-Security-Policy", value: bridgeCsp() }] },
    // The community embed snippet host pages load: short cache so fixes reach them quickly.
    { source: "/embed.js", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
    // The watch-alert service worker: always revalidated, scoped to the whole origin.
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
  ];
}
