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
  "https://w3gent-nvidia-router.vercel.app",
];

export const PUBLIC_AGENT_PATHS = [/^\/agent-manifest\.json$/, /^\/[^/]+\.network\.json$/, /^\/links\.json$/, /^\/agent-mcp\.json$/, /^\/\.well-known\/.+/];

export function isPublicAgentPath(pathname) {
  return PUBLIC_AGENT_PATHS.some((re) => re.test(pathname));
}

// blob: and data: let the landing's three.js loaders read textures embedded in its GLB models.
const connect = ["'self'", "blob:", "data:", ...ROUTER_ORIGINS, ...PROVIDER_ORIGINS].join(" ");
const frames = ["'self'", ...PROVIDER_ORIGINS].join(" ");

function directives(scriptSrc, extra = []) {
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    `connect-src ${connect}`,
    `frame-src ${frames}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...extra,
  ].join("; ");
}

// 'wasm-unsafe-eval': the landing's gauntlet decodes its model with meshopt's WebAssembly decoder.
export function buildCsp(nonce) {
  return directives(`'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`, ["frame-ancestors 'none'"]);
}

export function bridgeCsp() {
  return directives("'self'");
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
  ];
}
