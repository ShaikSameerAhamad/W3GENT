// Same-origin owner admin: /api/admin/session (POST sign in, DELETE sign out) and the
// site's admin routes. The session lives in an HttpOnly cookie that page scripts cannot read.
import { fail, sameOrigin, clientIp, backend, relay } from "./_http.js";

const COOKIE = "w3_admin";
const ATTRS = "HttpOnly; Secure; SameSite=Strict; Path=/api/admin";
const ROUTES = { inventory: "GET", stock: "POST", schedule: "GET", slots: "POST", demand: "GET" };

function readCookie(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return rest.join("=");
  }
  return "";
}

export default async function handler(req, res) {
  const route = String(req.query.route || "").replace(/^\/+/, "");
  const target = backend();
  if (!target) return fail(res, 503, "Backend not configured");
  try {
    if (route === "session" && req.method === "DELETE") {
      res.setHeader("set-cookie", `${COOKIE}=; ${ATTRS}; Max-Age=0`);
      return res.status(200).setHeader("cache-control", "no-store").json({ ok: true });
    }
    if (route === "session" && req.method === "POST") {
      if (!sameOrigin(req)) return fail(res, 403, "Sign in from this site's admin page.");
      const r = await fetch(new URL("/admin/login", target.base), {
        method: "POST",
        headers: { "x-demo-auth": target.auth, "x-client-ip": clientIp(req), "content-type": "application/json" },
        body: JSON.stringify({ password: String(req.body?.password ?? "") }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await r.json().catch(() => ({ ok: false, reason: "Admin is unavailable." }));
      if (!r.ok || !data.ok || typeof data.token !== "string") return res.status(r.ok ? 502 : r.status).setHeader("cache-control", "no-store").json({ ok: false, reason: data.reason || "Admin is unavailable." });
      res.setHeader("set-cookie", `${COOKIE}=${data.token}; ${ATTRS}; Max-Age=7200`);
      return res.status(200).setHeader("cache-control", "no-store").json({ ok: true, expiresAt: data.expiresAt });
    }
    if (ROUTES[route] !== req.method) return fail(res, 404, "Not found");
    const token = readCookie(req);
    if (!token) return fail(res, 401, "Please sign in.");
    if (req.method === "POST" && !sameOrigin(req)) return fail(res, 403, "Cross-origin admin change denied.");
    const r = await fetch(new URL("/admin/" + route, target.base), {
      method: req.method,
      headers: { "x-demo-auth": target.auth, "x-admin-token": token, "content-type": "application/json" },
      body: req.method === "POST" ? JSON.stringify(req.body ?? {}) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    return relay(res, r);
  } catch {
    return fail(res, 502, "Admin is unavailable.");
  }
}
