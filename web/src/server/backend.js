// Same-origin bridge from the browser to the w3gent-api Worker.
// The browser never sees the backend key; the workspace is chosen only by the httpOnly cookie.
export const WORKSPACE_COOKIE = "w3g_ws";
export const MAX_BODY_BYTES = 262144;
const COOKIE_MAX_AGE = 34560000; // 400 days, the browser maximum
// A hung Worker or D1 query shows "Backend unavailable" quickly instead of waiting for the platform limit.
const BACKEND_TIMEOUT_MS = 8000;
// Routes where the Worker fetches another site first (a verification file, the files check, a
// provider's declaration) get longer, so a slow site isn't reported as "backend unavailable".
const SLOW_TIMEOUT_MS = 25000;

// Exact paths or anchored patterns; anything else is a 404 and never reaches the Worker.
// "public" routes need no workspace cookie and send no workspace secret.
const SITE = "site_[0-9a-f]{12}";
export const ALLOWED_ROUTES = [
  { method: "POST", path: "workspace/ensure" },
  // W3GENT Events: this workspace's API keys, connected apps and webhooks, and the OAuth approve page.
  { method: "GET", path: "events/credentials" },
  { method: "POST", path: "events/keys" },
  { method: "DELETE", pattern: /^events\/credentials\/(key|oac)_[0-9a-f]{12}$/ },
  { method: "DELETE", pattern: /^events\/subscriptions\/sub_[0-9a-f]{12}$/ },
  { method: "GET", path: "events/oauth/client" },
  { method: "POST", path: "events/oauth/approve" },
  { method: "GET", path: "workspace/state" },
  { method: "GET", path: "activity" },
  { method: "GET", path: "activity/verify" },
  { method: "GET", path: "activity/export" },
  { method: "POST", path: "activity/compare" },
  { method: "POST", path: "workspace/forget" },
  { method: "GET", path: "sites" },
  { method: "POST", path: "sites" },
  { method: "GET", pattern: new RegExp(`^sites/${SITE}$`) },
  { method: "GET", pattern: new RegExp(`^sites/${SITE}/icon$`), slow: true },
  { method: "DELETE", pattern: new RegExp(`^sites/${SITE}$`) },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/tests$`) },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/verify$`) },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/verify/check$`), slow: true },
  { method: "GET", path: "connections" },
  { method: "POST", path: "connections" },
  { method: "DELETE", pattern: /^connections\/conn_[0-9a-f]{12}$/ },
  { method: "POST", pattern: /^tests\/test_[0-9a-f]{12}\/share$/ },
  { method: "DELETE", pattern: /^tests\/test_[0-9a-f]{12}\/share$/ },
  { method: "GET", pattern: /^reports\/[A-Za-z0-9_-]{43}$/, public: true },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/list$`), slow: true },
  { method: "DELETE", pattern: new RegExp(`^sites/${SITE}/list$`) },
  { method: "PUT", pattern: new RegExp(`^sites/${SITE}/list/category$`) },
  { method: "GET", path: "index", public: true },
  { method: "GET", path: "directory", public: true },
  { method: "GET", path: "nanda/search", public: true },
  // Plan 5: reuse.
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/capabilities$`), slow: true },
  { method: "GET", path: "capabilities" },
  { method: "POST", pattern: /^capabilities\/cap_[0-9a-f]{12}\/shares$/, slow: true },
  { method: "GET", path: "shares" },
  { method: "POST", pattern: /^shares\/shr_[0-9a-f]{12}\/(pause|resume|revoke)$/ },
  { method: "GET", pattern: new RegExp(`^sites/${SITE}/site-shares$`) },
  { method: "POST", path: "action-attempts" },
  // Live widgets: a bundle of shares under one token (served by the embed routes below).
  { method: "GET", path: "widgets" },
  { method: "GET", path: "widgets/options", slow: true },
  { method: "POST", path: "widgets", slow: true },
  { method: "POST", pattern: /^widgets\/wdg_[0-9a-f]{12}\/(pause|resume|revoke)$/ },
  { method: "GET", pattern: /^embeds\/[A-Za-z0-9_-]{43}$/, public: true },
  { method: "POST", pattern: /^embeds\/[A-Za-z0-9_-]{43}\/events$/, public: true },
  // Plan 6: watches and push.
  { method: "GET", path: "push/key", public: true },
  { method: "GET", path: "push/subscriptions" },
  { method: "POST", path: "push/subscriptions" },
  { method: "DELETE", pattern: /^push\/subscriptions\/psb_[0-9a-f]{12}$/ },
  { method: "POST", path: "push/test", slow: true },
  { method: "POST", path: "watches/draft", slow: true },
  { method: "POST", path: "watches", slow: true },
  { method: "POST", path: "watch-pairs", slow: true },
  // The waiting front door.
  { method: "POST", path: "stats/step" },
  { method: "GET", path: "watches" },
  { method: "GET", pattern: /^watches\/wat_[0-9a-f]{12}$/ },
  { method: "DELETE", pattern: /^watches\/wat_[0-9a-f]{12}$/ },
  { method: "POST", pattern: /^watches\/wat_[0-9a-f]{12}\/(pause|resume)$/ },
  // Plan 7b: WebAgentica agent packages.
  { method: "POST", path: "packages/check", slow: true },
  { method: "GET", path: "packages" },
  { method: "DELETE", pattern: /^packages\/pkc_[0-9a-f]{12}$/ },
  // Plan 7: being called by other sites.
  { method: "GET", path: "public/watchable", public: true },
  // Differentiator 5: "test my feed" and the generator's field lookup.
  { method: "GET", path: "public/watchable-check", public: true, slow: true },
  { method: "GET", path: "public/feed-fields", public: true, slow: true },
  // O1: the owner workspace (the public dashboard page reads its route server-side, not through here).
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/file-check$`), slow: true },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/dashboard$`) },
  { method: "DELETE", pattern: new RegExp(`^sites/${SITE}/dashboard$`) },
  { method: "POST", path: "watches/external/draft", slow: true },
  { method: "POST", path: "watches/external", slow: true },
  // Open 3: watches on shops that published no W3GENT file.
  { method: "POST", path: "watches/shop/draft", slow: true },
  { method: "POST", path: "watches/shop", slow: true },
  { method: "GET", pattern: /^watches\/wat_[0-9a-f]{12}\/events\/wev_[0-9a-f]{12}$/ },
  { method: "POST", pattern: /^watches\/wat_[0-9a-f]{12}\/events\/wev_[0-9a-f]{12}\/seen$/ },
  // O2: owner analytics and the watcher area.
  { method: "GET", pattern: new RegExp(`^sites/${SITE}/demand$`) },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/demand-key$`) },
  { method: "DELETE", pattern: new RegExp(`^sites/${SITE}/demand-key$`) },
  // O3: the Export kit, and the one cross-origin write: a site's call hook reporting from its pages.
  { method: "GET", pattern: new RegExp(`^sites/${SITE}/kit$`) },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/kit$`) },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/kit/feed$`), slow: true },
  { method: "POST", pattern: new RegExp(`^sites/${SITE}/kit/validate$`) },
  { method: "DELETE", pattern: /^watches\/wat_[0-9a-f]{12}\/callback$/ },
  { method: "POST", path: "public/calls", public: true, crossOrigin: true },
  // A provider's server says its feed changed; W3GENT then reads that feed itself (no value is taken).
  { method: "POST", path: "public/changed", public: true, crossOrigin: true },
  // An owner's own server reads its demand with its key; the only route that forwards authorization.
  { method: "GET", path: "public/demand", public: true, forwardAuth: true },
  { method: "GET", path: "receipts" },
  { method: "POST", path: "receipts/check", slow: true },
  { method: "POST", pattern: /^receipts\/att_[0-9a-f]{12}\/check$/, slow: true },
  { method: "GET", path: "receipts/export" },
  { method: "GET", pattern: new RegExp(`^sites/${SITE}/analytics$`) },
  { method: "GET", path: "inbox" },
  { method: "POST", path: "inbox/dismiss" },
  { method: "POST", path: "inbox/seen" },
  { method: "PATCH", pattern: new RegExp(`^sites/${SITE}/owner-alerts$`) },
];

const matches = (r, method, routePath) => r.method === method && (r.path ? r.path === routePath : r.pattern.test(routePath));

export function routeTimeout(method, routePath, { normal = BACKEND_TIMEOUT_MS, slow = SLOW_TIMEOUT_MS } = {}) {
  return ALLOWED_ROUTES.find((r) => matches(r, method, routePath))?.slow ? slow : normal;
}

const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;

export function backendConfig(env = process.env) {
  const base = env.BACKEND_URL;
  const auth = env.BACKEND_AUTH;
  return base && auth ? { base, auth } : null;
}

export function readWorkspaceSecret(request) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() !== WORKSPACE_COOKIE) continue;
    const value = part.slice(i + 1).trim();
    return SECRET_RE.test(value) ? value : null;
  }
  return null;
}

export function newWorkspaceSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function workspaceCookie(secret) {
  return `${WORKSPACE_COOKIE}=${secret}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`;
}

export function clearedWorkspaceCookie() {
  return `${WORKSPACE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function reply(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extraHeaders,
    },
  });
}

export function clientIp(request) {
  const forwarded = String(request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return forwarded || String(request.headers.get("x-real-ip") || "");
}

export function sameOrigin(request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}

async function readBody(request) {
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return { tooLarge: true };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return { tooLarge: true };
  return { text };
}

export async function proxyApi(request, routePath, { env = process.env, fetchImpl = fetch, timeoutMs, timeouts } = {}) {
  const method = request.method;
  const route = ALLOWED_ROUTES.find((r) => matches(r, method, routePath));
  if (!route) return reply({ ok: false, reason: "not_found" }, 404);
  if (method !== "GET" && !route.crossOrigin && !sameOrigin(request)) return reply({ ok: false, reason: "cross_origin_refused" }, 403);
  const target = backendConfig(env);
  if (!target) return reply({ ok: false, reason: "backend_unavailable" }, 503);

  let body;
  if (method !== "GET") {
    const read = await readBody(request);
    if (read.tooLarge) return reply({ ok: false, reason: "body_too_large" }, 413);
    body = read.text || undefined;
  }

  const secret = readWorkspaceSecret(request);
  if (!secret && !route.public) {
    if (routePath !== "workspace/ensure") return reply({ ok: false, reason: "workspace_cookie_missing" }, 401);
    // Set the cookie first and write nothing: the workspace is created on the next ensure that
    // comes back with it. Browsers that block cookies (and cookieless scripts) never create rows.
    return reply({ ok: true, pending: true }, 200, { "set-cookie": workspaceCookie(newWorkspaceSecret()) });
  }
  let setCookie;

  const url = new URL("/" + routePath, target.base);
  url.search = new URL(request.url).search;
  const headers = { "x-demo-auth": target.auth, "x-client-ip": clientIp(request) };
  if (!route.public) headers["x-workspace-secret"] = secret;
  if (route.forwardAuth && request.headers.get("authorization")) headers.authorization = String(request.headers.get("authorization")).slice(0, 200);
  if (body !== undefined) headers["content-type"] = "application/json";
  // The Worker accepts a hook report only from its key's own origin.
  if (route.crossOrigin) headers.origin = String(request.headers.get("origin") || "").slice(0, 300);

  let upstream;
  try {
    upstream = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs ?? routeTimeout(method, routePath, timeouts)) });
  } catch {
    return reply({ ok: false, reason: "backend_unavailable" }, 503);
  }
  // A body that breaks mid-read is an unavailable backend too, not a 500 (Plan 1 M7).
  let text;
  try {
    text = await upstream.text();
  } catch {
    return reply({ ok: false, reason: "backend_unavailable" }, 503);
  }
  // A workspace already gone (401) is forgotten too: the cookie that points at it goes (Plan 1 M4).
  if (routePath === "workspace/forget" && (upstream.ok || upstream.status === 401)) setCookie = clearedWorkspaceCookie();
  const extra = setCookie ? { "set-cookie": setCookie } : {};
  return new Response(upstream.status === 204 ? null : text, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
      // What a provider lets people watch may be reused by this browser for 5 minutes; never by
      // a shared cache, so the Worker's per-IP limit still counts each network (Plan 7).
      "cache-control": routePath === "public/watchable" && upstream.ok ? "private, max-age=300" : "no-store",
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}
