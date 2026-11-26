// Capability records: the actions a site's bridge shares with W3GENT, as this browser read them
// from the bridge's catalog (only a browser can: the bridge talks over postMessage), together with
// the reuse the provider's own declaration allows right now (read by this Worker, fail closed).
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { EFFECTS, fetchDeclaration, reuseFor } from "./declaration.js";

const ACTION = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_SCHEMA = 8192;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const bytes = (s) => new TextEncoder().encode(s).length;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const loopback = (env) => env?.VERIFY_ALLOW_LOOPBACK === "1";

export const toCapability = (r, extra = {}) => ({
  id: r.id,
  siteId: r.site_id,
  actionName: r.action_name,
  description: r.description,
  effect: r.effect,
  availability: r.availability,
  inputSchema: JSON.parse(r.input_schema),
  bridgeUrl: r.bridge_url,
  providerName: r.provider_name,
  reuse: r.reuse,
  embedOrigins: JSON.parse(r.embed_origins),
  basis: r.basis,
  watch: r.watch ? JSON.parse(r.watch) : null,
  readAt: r.read_at,
  ...extra,
});

// The validated catalog, or null. Every field is checked: it came from a browser.
function parseBody(b, site) {
  if (!isObj(b) || typeof b.providerName !== "string" || !b.providerName.trim() || b.providerName.length > 100) return null;
  let bridge;
  try {
    bridge = new URL(String(b.bridgeUrl));
  } catch {
    return null;
  }
  if (bridge.origin !== site.origin || bridge.username || bridge.password || String(b.bridgeUrl).length > 2048) return null;
  if (!Array.isArray(b.catalog) || b.catalog.length > 100) return null;
  const seen = new Set();
  const catalog = [];
  for (const c of b.catalog) {
    if (!isObj(c) || typeof c.name !== "string" || !ACTION.test(c.name) || seen.has(c.name)) return null;
    if (!EFFECTS.includes(c.effect)) return null;
    if (c.description !== undefined && typeof c.description !== "string") return null;
    if (c.availability !== undefined && (typeof c.availability !== "string" || c.availability.length > 40)) return null;
    if (!isObj(c.inputSchema)) return null;
    const schema = JSON.stringify(c.inputSchema);
    if (bytes(schema) > MAX_SCHEMA) return null;
    seen.add(c.name);
    catalog.push({ name: c.name, effect: c.effect, description: String(c.description || "").slice(0, 300), availability: c.availability || "bridge", schema });
  }
  return { bridgeUrl: bridge.href, providerName: b.providerName.trim(), catalog };
}

async function siteVerified(db, ws, siteId) {
  const v = await db.prepare("SELECT status FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first();
  return v?.status === "verified";
}

async function shareCounts(db, ws) {
  const rows = await db.prepare("SELECT capability_id, COUNT(*) AS n FROM shares WHERE workspace_id=? AND status!='revoked' GROUP BY capability_id").bind(ws.id).all();
  return Object.fromEntries(rows.results.map((r) => [r.capability_id, Number(r.n)]));
}

async function listFor(db, ws, siteId = null) {
  const rows = siteId
    ? await db.prepare("SELECT * FROM capabilities WHERE workspace_id=? AND site_id=? ORDER BY action_name").bind(ws.id, siteId).all()
    : await db.prepare("SELECT * FROM capabilities WHERE workspace_id=? ORDER BY site_id, action_name").bind(ws.id).all();
  const counts = await shareCounts(db, ws);
  const verified = {};
  for (const r of rows.results) if (!(r.site_id in verified)) verified[r.site_id] = await siteVerified(db, ws, r.site_id);
  return rows.results.map((r) => toCapability(r, { siteVerified: verified[r.site_id], shares: counts[r.id] || 0 }));
}

async function capture(db, ws, siteId, request, now, env) {
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return err("not_found", 404);
  const parsed = parseBody(await request.json().catch(() => null), site);
  if (!parsed) return err("invalid_capabilities", 400);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wcapread:${day}`, ws.id, Number(env?.WS_CAPABILITY_READS_DAY || 100), day)).ok) return err("rate_limited", 429);
  const fetched = await fetchDeclaration(site.origin, { allowLoopback: loopback(env) });
  const declared = fetched.status === "declared" ? fetched.declaration.capabilities : {};
  const statements = parsed.catalog.map((c) => {
    const allowed = reuseFor({ actionName: c.name, effect: c.effect }, fetched, site.network_url);
    const watch = allowed.basis === "declared" && declared[c.name]?.watch ? JSON.stringify(declared[c.name].watch) : null;
    return db
      .prepare(
        "INSERT INTO capabilities(id, workspace_id, site_id, action_name, description, effect, availability, input_schema, bridge_url, provider_name, reuse, embed_origins, basis, watch, read_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
          "ON CONFLICT(workspace_id, site_id, action_name) DO UPDATE SET description=excluded.description, effect=excluded.effect, availability=excluded.availability, input_schema=excluded.input_schema, bridge_url=excluded.bridge_url, " +
          "provider_name=excluded.provider_name, reuse=excluded.reuse, embed_origins=excluded.embed_origins, basis=excluded.basis, watch=excluded.watch, read_at=excluded.read_at",
      )
      .bind("cap_" + hex(6), ws.id, site.id, c.name, c.description, c.effect, c.availability, c.schema, parsed.bridgeUrl, parsed.providerName, allowed.reuse, JSON.stringify(allowed.embedOrigins), allowed.basis, watch, now);
  });
  // Actions the bridge no longer shares are dropped (their shares stay, and their embeds check
  // the live catalog before running anything).
  statements.push(db.prepare("DELETE FROM capabilities WHERE workspace_id=? AND site_id=? AND read_at!=?").bind(ws.id, site.id, now));
  await db.batch(statements);
  // Watches started from another site's window on this provider's declared network now link to
  // these records, so their alerts can offer the follow-up action from here (Plan 7).
  if (fetched.status === "declared" && fetched.declaration.provider.networkUrl === site.network_url) {
    await db
      .prepare(
        "UPDATE watches SET site_id=?, capability_id=(SELECT c.id FROM capabilities c WHERE c.workspace_id=watches.workspace_id AND c.site_id=? AND c.action_name=watches.action_name) " +
          "WHERE workspace_id=? AND site_id='' AND origin=? AND EXISTS (SELECT 1 FROM capabilities c WHERE c.workspace_id=watches.workspace_id AND c.site_id=? AND c.action_name=watches.action_name)",
      )
      .bind(site.id, site.id, ws.id, site.origin, site.id)
      .run();
  }
  await recordActivity(db, ws.id, "capability.read", { networkName: site.network_name, origin: site.origin, actions: parsed.catalog.length, declaration: fetched.status }, now);
  return json({
    ok: true,
    capabilities: await listFor(db, ws, site.id),
    declaration: fetched.reason ? { status: fetched.status, reason: fetched.reason } : { status: fetched.status },
  });
}

export const removeCapabilities = (db, ws, siteId) => db.prepare("DELETE FROM capabilities WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId);
export const forgetCapabilities = (db, ws) => db.prepare("DELETE FROM capabilities WHERE workspace_id=?").bind(ws.id);

export async function capabilitiesRoute(db, ws, request, path, now, env = {}) {
  if (path === "/capabilities" && request.method === "GET") return json({ ok: true, capabilities: await listFor(db, ws) });
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/capabilities$/);
  if (m && request.method === "POST") return capture(db, ws, m[1], request, now, env);
  return null;
}
