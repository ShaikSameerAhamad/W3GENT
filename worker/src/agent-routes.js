// The Worker side of w3gent.vercel.app/mcp, /a2a, /.well-known/agent-card.json, /api/v1/check and
// /badge.svg (differentiator 7). No workspace; the site's proxy passes the caller's IP for limits.
import { admit, siteCheck } from "./agent-tools.js";
import { handleMcp } from "./mcp.js";
import { handleA2a, agentCard } from "./a2a.js";
import { json, err } from "./http.js";
import { resolvePrincipal } from "./events-auth.js";
import { oauthPublicRoute } from "./oauth.js";
import { webhookHandlers } from "./events-webhooks.js";

const STATUS = { invalid_site: 400, invalid_network: 400, rate_limited: 429, try_again: 503 };

const params = (request) => {
  const q = new URL(request.url).searchParams;
  return { site: q.get("site"), network: q.get("network") ?? undefined };
};

async function card(env) {
  const body = JSON.stringify(agentCard(env.PUBLIC_ORIGIN || "https://w3gent.vercel.app"));
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  return new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=3600", etag: `"${hash}"`, "access-control-allow-origin": "*", "x-content-type-options": "nosniff" } });
}

async function checkApi(request, ctx) {
  const out = (await admit(ctx)) ? await siteCheck(params(request), ctx) : { ok: false, reason: "rate_limited" };
  return json(out, out.ok ? 200 : STATUS[out.reason] ?? 400, true);
}

// Only our own words and a date go into the image: nothing from the checked site.
function svg(message, color) {
  const label = "W3GENT files check";
  const wide = (s) => Math.round(s.length * 6.4) + 16;
  const [l, r] = [wide(label), wide(message)];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l + r}" height="20" role="img" aria-label="${label}: ${message}"><title>${label}: ${message}</title><rect width="${l}" height="20" fill="#2b2b2b"/><rect x="${l}" width="${r}" height="20" fill="${color}"/><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,sans-serif" font-size="11"><text x="${l / 2}" y="14">${label}</text><text x="${l + r / 2}" y="14">${message}</text></g></svg>`;
}

const date = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Always an image: a README can't show an error. A cached answer writes nothing to D1.
async function badge(request, ctx) {
  let out = { ok: false };
  try {
    out = await siteCheck(params(request), ctx, { badge: true });
  } catch (e) {
    console.error("badge failed:", String(e?.message || e).slice(0, 200));
  }
  const image = out.ok ? svg(`${out.passed ? "passed" : "failed"} ${date(out.checkedAt)}`, out.passed ? "#2e7d32" : "#b3261e") : svg("not checked", "#6b6b6b");
  return new Response(image, { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": out.ok ? "public, max-age=3600" : "no-store", "x-content-type-options": "nosniff", "access-control-allow-origin": "*" } });
}

export async function agentRoute(request, env, path, now) {
  const ctx = { db: env.DB, env, ip: request.headers.get("x-client-ip") || "unknown", now };
  if (path === "/public/agent/mcp") {
    // Events methods that need sign-in read the caller's API key or OAuth token; tools never do.
    const authorization = request.headers.get("authorization");
    ctx.principal = authorization ? await resolvePrincipal(env.DB, authorization, now) : null;
    ctx.sentToken = Boolean(authorization);
    ctx.events = webhookHandlers;
    return handleMcp(request, ctx);
  }
  if (path === "/public/agent/a2a") return handleA2a(request, ctx);
  if (path.startsWith("/public/agent/oauth")) return (await oauthPublicRoute(request, env, path, now)) ?? err("not_found", 404);
  if (request.method !== "GET" && request.method !== "HEAD") return err("not_found", 404);
  if (path === "/public/agent/card") return card(env);
  if (path === "/public/agent/check") return checkApi(request, ctx);
  if (path === "/public/agent/badge") return badge(request, ctx);
  return err("not_found", 404);
}
