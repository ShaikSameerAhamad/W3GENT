// w3gent-ops: the owner-only operations console (design 7.15). A separate Worker on its own
// workers.dev address, bound to W3GENT's D1, behind Cloudflare Access. It refuses by default: with
// no Access settings, or without a valid Access token, nothing is shown or changed.
import { verifyAccessJwt } from "./ops-access.js";
import { renderConsole } from "./ops-views.js";

const HEADERS = {
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
const refuse = (reason, status = 403) => new Response(JSON.stringify({ ok: false, reason }), { status, headers: { ...HEADERS, "content-type": "application/json; charset=utf-8" } });
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const DONE = { hide_listing: "Listing hidden.", pause_hook: "Call hook paused.", revoke_dashboard: "Public dashboard revoked.", revoke_share: "Share revoked." };

const httpsOrigin = (v) => {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" && !u.username && !u.password && u.origin === String(v) ? u.origin : null;
  } catch {
    return null;
  }
};
const httpsBase = (v) => {
  try {
    const u = new URL(String(v));
    if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) return null;
    const s = u.origin + u.pathname.replace(/\/+$/, "");
    return s.length <= 300 ? s : null;
  } catch {
    return null;
  }
};

// Each action: validate the target, act, and say whether anything changed.
const ACTIONS = {
  "hide-listing": {
    name: "hide_listing",
    target: (f) => (/^lst_[0-9a-f]{12}$/.test(f.get("listingId") ?? "") ? f.get("listingId") : null),
    run: (db, t, now) => db.prepare("UPDATE listings SET status='hidden', ops_hidden_at=?, hidden_at=COALESCE(hidden_at, ?) WHERE id=?").bind(now, now, t).run(),
  },
  "pause-hook": {
    name: "pause_hook",
    target: (f) => httpsBase(f.get("base")),
    run: (db, t, now) => db.prepare("INSERT INTO hook_pauses(base, at) VALUES(?,?) ON CONFLICT(base) DO UPDATE SET at=excluded.at").bind(t, now).run(),
  },
  "revoke-dashboard": {
    name: "revoke_dashboard",
    target: (f) => httpsOrigin(f.get("origin")),
    run: (db, t) => db.prepare("DELETE FROM dashboard_tokens WHERE site_id IN (SELECT id FROM sites WHERE origin=?)").bind(t).run(),
  },
  "revoke-share": {
    name: "revoke_share",
    target: (f) => (/^shr_[0-9a-f]{12}$/.test(f.get("shareId") ?? "") ? f.get("shareId") : null),
    run: (db, t, now) => db.prepare("UPDATE shares SET status='revoked', revoked_at=? WHERE id=? AND status!='revoked'").bind(now, t).run(),
  },
};

export default {
  async fetch(request, env) {
    try {
      if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return refuse("ops_not_configured");
      const who = await verifyAccessJwt(request.headers.get("cf-access-jwt-assertion"), { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD });
      if (!who.ok) return refuse(who.reason);
      const url = new URL(request.url);
      const now = new Date().toISOString();
      if (request.method === "GET" && url.pathname === "/") {
        const done = DONE[url.searchParams.get("done")] ?? "";
        return new Response(await renderConsole(env.DB, env, { email: who.email, done }), { headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
      }
      const m = url.pathname.match(/^\/actions\/([a-z-]+)$/);
      const action = m && ACTIONS[m[1]];
      if (request.method === "POST" && action) {
        if (request.headers.get("origin") !== url.origin) return refuse("cross_origin_refused");
        const form = await request.formData().catch(() => null);
        const target = form && action.target(form);
        if (!target) return refuse("invalid_target", 400);
        await action.run(env.DB, target, now);
        await env.DB.prepare("INSERT INTO ops_actions(id, at, actor, action, target) VALUES(?,?,?,?,?)").bind("opa_" + hex(6), now, who.email, action.name, target).run();
        return new Response(null, { status: 303, headers: { ...HEADERS, location: "/?done=" + action.name } });
      }
      return refuse("not_found", 404);
    } catch (e) {
      console.error(e);
      return refuse("ops_error", 500);
    }
  },
};
