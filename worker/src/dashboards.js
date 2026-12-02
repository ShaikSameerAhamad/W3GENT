// O1: a verified owner's public, read-only dashboard link for one site. The link carries a random
// token; only its SHA-256 is stored. In O1 the dashboard shows the site's health (the server's file
// checks, verification and listing); O2 adds analytics under the same privacy floor.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { base64url, hashId } from "./crypto.js";
import { recordActivity } from "./activity.js";
import { recheckVerificationRow } from "./trust.js";
import { ownerAnalytics } from "./calls.js";
import { bump } from "./stats.js";

const DAY_MS = 86400000;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
// The brand a site's manifest declares, without a trailing "Agent" (the same rule as the web's
// siteDisplayName), else its network name.
export const displayName = (snap, networkName) => {
  const brand = typeof snap?.brand === "string" ? snap.brand.trim() : "";
  return brand.replace(/\s+agent$/i, "").trim() || brand || (typeof snap?.name === "string" && snap.name ? snap.name : networkName);
};
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
const id = (prefix) => prefix + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function tokenHash(token) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The site row and whether this workspace's verification of it still holds (same base as today).
async function verifiedSite(db, ws, siteId) {
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return { site: null, verified: false };
  const v = await db.prepare("SELECT status, base FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first();
  return { site, verified: Boolean(v && v.status === "verified" && v.base === baseOf(site.network_url)) };
}

export async function dashboardFor(db, ws, siteId) {
  const row = await db.prepare("SELECT created_at FROM dashboard_tokens WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId).first();
  return row ? { on: true, createdAt: row.created_at } : null;
}

export const removeDashboards = (db, ws, siteId) => db.prepare("DELETE FROM dashboard_tokens WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId);
export const forgetDashboards = (db, ws) => db.prepare("DELETE FROM dashboard_tokens WHERE workspace_id=?").bind(ws.id);

export async function dashboardRoute(db, ws, request, path, now) {
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/dashboard$/);
  if (!m || !["POST", "DELETE"].includes(request.method)) return null;
  const { site, verified } = await verifiedSite(db, ws, m[1]);
  if (!site) return err("not_found", 404);
  if (request.method === "DELETE") {
    const res = await removeDashboards(db, ws, site.id).run();
    if (res.meta.changes) await recordActivity(db, ws.id, "dashboard.revoked", { origin: site.origin }, now);
    return json({ ok: true });
  }
  if (!verified) return err("not_verified", 403);
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  // One link per site: a new one replaces the old, which stops working at once.
  await db
    .prepare(
      "INSERT INTO dashboard_tokens(id, workspace_id, site_id, token_hash, created_at) VALUES(?,?,?,?,?) " +
        "ON CONFLICT(workspace_id, site_id) DO UPDATE SET token_hash=excluded.token_hash, created_at=excluded.created_at",
    )
    .bind(id("dsh_"), ws.id, site.id, await tokenHash(token), now)
    .run();
  await recordActivity(db, ws.id, "dashboard.created", { origin: site.origin }, now);
  await bump(db, now, "public_dashboards_on");
  return json({ ok: true, url: "/d/" + token });
}

// GET /public/dashboards/:token (no workspace). Health only; never ids, hashes or workspace data.
export async function publicDashboardRoute(db, request, path, env, now) {
  const m = path.match(/^\/public\/dashboards\/([^/]+)$/);
  if (!m || request.method !== "GET") return null;
  const day = utcDay(Date.parse(now));
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  if (!(await hit(db, `ipdashboard:${day}`, ip, Number(env?.IP_DASHBOARD_READS_DAY || 600), day)).ok) return err("rate_limited", 429);
  if (!TOKEN.test(m[1])) return err("not_found", 404);
  const row = await db
    .prepare(
      "SELECT s.*, v.status AS v_status, v.base AS v_base, v.checked_at AS v_checked_at FROM dashboard_tokens d JOIN sites s ON s.id=d.site_id AND s.workspace_id=d.workspace_id " +
        "LEFT JOIN site_verifications v ON v.site_id=d.site_id AND v.workspace_id=d.workspace_id WHERE d.token_hash=?",
    )
    .bind(await tokenHash(m[1]))
    .first();
  if (!row) return err("not_found", 404);
  const base = baseOf(row.network_url);
  const res = (body) => {
    const r = json(body);
    r.headers.set("cache-control", "public, max-age=60");
    return r;
  };
  if (!(row.v_status === "verified" && row.v_base === base)) return res({ ok: true, paused: true });
  // A dashboard says "Owner: Verified" only while the proof still holds: an unlisted site's proof is
  // otherwise re-read only when its owner checks again, so a public read re-reads one older than a day.
  if (!row.v_checked_at || Date.parse(now) - Date.parse(row.v_checked_at) > DAY_MS) {
    const v = await db.prepare("SELECT * FROM site_verifications WHERE site_id=?").bind(row.id).first();
    const proof = await recheckVerificationRow(db, v, now, env);
    if (!proof.found && proof.gone) return res({ ok: true, paused: true });
  }
  const listing = await db.prepare("SELECT status FROM listings WHERE base=? AND network_name=?").bind(base, row.network_name).first();
  let snap = {};
  try {
    snap = JSON.parse(row.snapshot);
  } catch {}
  return res({
    ok: true,
    site: { name: displayName(snap, row.network_name), origin: row.origin, description: typeof snap.description === "string" ? snap.description : "" },
    health: { checks: row.files_check ? JSON.parse(row.files_check) : [], checkedAt: row.files_checked_at ?? null, verified: true, listed: listing?.status === "listed" },
    // The same numbers the owner sees for 7 days, under the same floor; site events stay the owner's.
    analytics: await ownerAnalytics(db, row, { days: 7, nowIso: now, env, withEvents: false }),
    generatedAt: now,
  });
}
