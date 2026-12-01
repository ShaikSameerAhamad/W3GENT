// Who's waiting (design 7.15): how many workspaces watch each item a verified owner's site declares.
// Counts of distinct workspaces only, with a floor of 3: a smaller group isn't counted and an item
// with fewer than 3 watchers isn't named. No ids, times or personal data ever leave this module.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { base64url, hashId } from "./crypto.js";
import { recordActivity } from "./activity.js";
import { exactOrigin } from "./declaration.js";
import { loopback } from "./capabilities.js";

export const DEMAND_MIN_GROUP = 3;
const MAX_CONDITIONS = 10;
const W3GENT_HOST = "w3gent.vercel.app";
const KEY = /^w3dk_[A-Za-z0-9_-]{43}$/;
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
const floor = (n) => (n >= DEMAND_MIN_GROUP ? n : null);
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const hostOf = (origin) => {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
};

// Groups a list of [key, workspace] pairs into distinct-workspace counts per key.
function distinct(pairs) {
  const m = new Map();
  for (const [k, ws] of pairs) {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(ws);
  }
  return m;
}

export async function demandFor(db, origin, nowIso) {
  const rows = (await db.prepare("SELECT workspace_id, action_name, item_value, field, op, value, created_at, requested_by FROM watches WHERE origin=? AND status='active'").bind(origin).all()).results;
  const today = nowIso.slice(0, 10);
  const byItem = new Map();
  for (const r of rows) {
    const k = r.action_name + "\u0000" + r.item_value;
    if (!byItem.has(k)) byItem.set(k, []);
    byItem.get(k).push(r);
  }
  const items = [];
  let hiddenItems = 0;
  for (const list of byItem.values()) {
    const watchers = new Set(list.map((r) => r.workspace_id));
    if (watchers.size < DEMAND_MIN_GROUP) {
      hiddenItems++;
      continue;
    }
    const first = new Map();
    for (const r of list) if (!first.has(r.workspace_id) || r.created_at < first.get(r.workspace_id)) first.set(r.workspace_id, r.created_at);
    const joined = [...first.values()].filter((at) => at.slice(0, 10) === today).length;
    const groups = distinct(list.map((r) => [JSON.stringify([r.field, r.op, r.value]), r.workspace_id]));
    const big = [...groups].filter(([, s]) => s.size >= DEMAND_MIN_GROUP).sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]));
    const shown = big.slice(0, MAX_CONDITIONS);
    const shownKeys = new Set(shown.map(([k]) => k));
    const others = new Set();
    for (const [k, s] of groups) if (!shownKeys.has(k)) for (const ws of s) others.add(ws);
    const from = distinct(list.map((r) => [hostOf(r.requested_by) ?? W3GENT_HOST, r.workspace_id]));
    items.push({
      actionName: list[0].action_name,
      item: list[0].item_value,
      watching: watchers.size,
      joinedToday: floor(joined),
      conditions: shown.map(([k, s]) => {
        const [field, op, value] = JSON.parse(k);
        return { field, op, value, watching: s.size };
      }),
      otherConditions: others.size === 0 ? 0 : floor(others.size),
      startedFrom: [...from]
        .filter(([, s]) => s.size >= DEMAND_MIN_GROUP)
        .map(([host, s]) => ({ host, watching: s.size }))
        .sort((a, b) => b.watching - a.watching || a.host.localeCompare(b.host)),
    });
  }
  items.sort((a, b) => b.watching - a.watching || a.item.localeCompare(b.item));
  return { ok: true, origin, generatedAt: nowIso, minGroup: DEMAND_MIN_GROUP, items, hiddenItems };
}

// The site row and whether this workspace's verification still holds on the site's current base.
async function verifiedSite(db, ws, siteId) {
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return { site: null };
  const v = await db.prepare("SELECT status, base FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first();
  return { site, verified: Boolean(v && v.status === "verified" && v.base === baseOf(site.network_url)) };
}

// Demand is per origin, so only a site at the root of its origin has an answer.
export async function ownerDemandGate(db, ws, siteId) {
  const { site, verified } = await verifiedSite(db, ws, siteId);
  if (!site) return { error: err("not_found", 404) };
  if (!verified) return { error: err("not_verified", 403) };
  if (baseOf(site.network_url) !== site.origin) return { error: err("demand_needs_root", 409) };
  return { site };
}

export async function demandRoute(db, ws, request, path, now, env = {}) {
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/(demand|demand-key)$/);
  if (!m) return null;
  const method = request.method;
  if (m[2] === "demand" && method !== "GET") return null;
  if (m[2] === "demand-key" && !["POST", "DELETE"].includes(method)) return null;
  const gate = await ownerDemandGate(db, ws, m[1]);
  if (gate.error && !(method === "DELETE" && gate.error.status !== 404)) return gate.error;
  if (method === "DELETE") {
    const r = await db.prepare("DELETE FROM demand_keys WHERE site_id=? AND workspace_id=?").bind(m[1], ws.id).run();
    if (r.meta.changes) await recordActivity(db, ws.id, "demand.key_revoked", { origin: gate.site?.origin ?? null }, now);
    return json({ ok: true });
  }
  const site = gate.site;
  if (method === "GET") {
    const k = await db.prepare("SELECT created_at FROM demand_keys WHERE site_id=? AND workspace_id=?").bind(site.id, ws.id).first();
    return json({ ...(await demandFor(db, site.origin, now)), keyCreatedAt: k?.created_at ?? null });
  }
  const key = "w3dk_" + base64url(crypto.getRandomValues(new Uint8Array(32)));
  // One key per site: a new one replaces the old, which stops working at once.
  await db
    .prepare("INSERT INTO demand_keys(id, workspace_id, site_id, origin, key_hash, created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(site_id) DO UPDATE SET key_hash=excluded.key_hash, origin=excluded.origin, created_at=excluded.created_at, last_used_at=NULL")
    .bind("dmk_" + hex(6), ws.id, site.id, site.origin, await sha256(key), now)
    .run();
  await recordActivity(db, ws.id, "demand.key_created", { origin: site.origin }, now);
  const app = env.W3GENT_ORIGIN || "https://w3gent.vercel.app";
  return json({ ok: true, key, origin: site.origin, endpoint: `${app}/api/public/demand?origin=${encodeURIComponent(site.origin)}` });
}

// GET /public/demand?origin= with Authorization: Bearer <key>, for the owner's own server.
export async function publicDemandRoute(db, request, env, now) {
  const day = utcDay(Date.parse(now));
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  if (!(await hit(db, `ipdemand:${day}`, ip, Number(env.IP_DEMAND_READS_DAY || 300), day)).ok) return err("rate_limited", 429);
  const origin = new URL(request.url).searchParams.get("origin");
  if (!exactOrigin(origin, { allowLoopback: loopback(env) })) return err("invalid_origin", 400);
  const key = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!KEY.test(key)) return err("invalid_key", 401);
  const row = await db.prepare("SELECT * FROM demand_keys WHERE key_hash=?").bind(await sha256(key)).first();
  if (!row || row.origin !== origin) return err("invalid_key", 401);
  if (!(await hit(db, `demandkey:${day}`, row.id, Number(env.DEMAND_READS_DAY || 500), day)).ok) return err("rate_limited", 429);
  const { site, verified } = await verifiedSite(db, { id: row.workspace_id }, row.site_id);
  if (!site || !verified || site.origin !== origin || baseOf(site.network_url) !== origin) return err("invalid_key", 401);
  await db.prepare("UPDATE demand_keys SET last_used_at=? WHERE id=?").bind(now, row.id).run();
  return json(await demandFor(db, origin, now));
}

export const removeDemandKey = (db, ws, siteId) => db.prepare("DELETE FROM demand_keys WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId);
export const forgetDemandKeys = (db, ws) => db.prepare("DELETE FROM demand_keys WHERE workspace_id=?").bind(ws.id);
