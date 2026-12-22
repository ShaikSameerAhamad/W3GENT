// Agentic sites a workspace imported, their live tests and the connections between them.
// The browser does every contact with other sites; this stores what it observed, per workspace.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { verificationFor, removeTrust, forgetTrust } from "./trust.js";
import { listingFor, unlistSite, forgetListings } from "./listings.js";
import { removeCapabilities, forgetCapabilities } from "./capabilities.js";
import { revokeSiteShares, forgetShares } from "./shares.js";
import { forgetWidgets } from "./widgets.js";
import { forgetPush } from "./push.js";
import { removeSiteWatches, forgetWatches } from "./watches.js";
import { checkSiteFiles } from "./site-check.js";
import { siteIcon } from "./site-icon.js";
import { loopback } from "./capabilities.js";
import { dashboardFor, removeDashboards, forgetDashboards } from "./dashboards.js";
import { removeDemandKey, forgetDemandKeys } from "./demand.js";
import { removeKit, forgetKits } from "./kit.js";
import { bump, sample } from "./stats.js";

const MAX_SNAPSHOT = 65536;
const MAX_STEPS = 200;
const MAX_STEPS_BYTES = 65536;
const SOURCES = new Set(["url", "directory", "nanda"]);
const STEP_KEYS = ["kind", "phase", "origin", "peerOrigin", "network", "agent", "tool", "ms", "ok", "error", "note"];
const SENSITIVE = /key|token|secret|password|auth|cookie|email|phone|proof/i;
const HASH = /^[0-9a-f]{64}$/;
// Per-workspace limits (overridable by Worker vars): daily write budgets, a site cap, and how many
// live tests are kept per site. They keep one browser from growing D1 without bound.
const limit = (env, name, fallback) => Number(env?.[name] || fallback);

async function overDailyLimit(db, ws, env, kind, now) {
  const day = utcDay(Date.parse(now));
  const caps = { sites: limit(env, "WS_SITE_WRITES_DAY", 100), tests: limit(env, "WS_TEST_WRITES_DAY", 300), connections: limit(env, "WS_CONNECTION_WRITES_DAY", 200) };
  return !(await hit(db, `w${kind}:${day}`, ws.id, caps[kind], day)).ok;
}

const id = (prefix) => prefix + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
const bytes = (s) => new TextEncoder().encode(s).length;

export function parseNetworkUrl(raw) {
  let u;
  try {
    u = new URL(String(raw));
  } catch {
    return null;
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (!(u.protocol === "https:" || (u.protocol === "http:" && loopback))) return null;
  const segments = u.pathname.split("/").filter(Boolean);
  if (!segments.length || u.search || u.hash) return null;
  return { networkUrl: u.origin + "/" + segments.join("/"), origin: u.origin, networkName: segments[segments.length - 1] };
}

export function sanitizeSteps(steps) {
  if (!Array.isArray(steps)) return [];
  return steps.slice(0, MAX_STEPS).map((step) => {
    const out = {};
    for (const k of STEP_KEYS) {
      if (SENSITIVE.test(k) || step == null || !(k in step)) continue;
      const v = step[k];
      if (typeof v === "string") out[k] = v.length > 300 ? v.slice(0, 300) : v;
      else if (typeof v === "number" || typeof v === "boolean") out[k] = v;
    }
    return out;
  });
}

const filesOf = (r) => (r.files_check ? { checks: JSON.parse(r.files_check), checkedAt: r.files_checked_at } : null);
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
// Site ids this workspace verified, with the verification still on the site's current base.
async function verifiedIds(db, ws) {
  const rows = (await db.prepare("SELECT v.site_id, v.base, s.network_url FROM site_verifications v JOIN sites s ON s.id=v.site_id WHERE v.workspace_id=? AND s.workspace_id=? AND v.status='verified'").bind(ws.id, ws.id).all()).results;
  return new Set(rows.filter((r) => r.base === baseOf(r.network_url)).map((r) => r.site_id));
}
const toSite = (r, verified = new Set()) => ({
  id: r.id,
  networkUrl: r.network_url,
  origin: r.origin,
  networkName: r.network_name,
  source: r.source,
  status: r.status,
  manifestHash: r.manifest_hash,
  networkHash: r.network_hash,
  snapshot: JSON.parse(r.snapshot),
  fetchedAt: r.fetched_at,
  lastTestId: r.last_test_id,
  filesCheck: filesOf(r),
  verified: verified.has(r.id),
  ownerAlerts: Number(r.owner_alerts ?? 1) === 1,
});
const toTest = (r) => ({ id: r.id, siteId: r.site_id, outcome: r.outcome, reason: r.reason, steps: JSON.parse(r.steps), startedAt: r.started_at, endedAt: r.ended_at });
const toConn = (r) => ({ id: r.id, fromSiteId: r.from_site_id, toSiteId: r.to_site_id, createdAt: r.created_at });

// A snapshot is built in the browser from another site's files, so its shape is checked here:
// pages render it, and a crafted one must not crash them.
const isStr = (v) => typeof v === "string";
const strArray = (v) => Array.isArray(v) && v.every(isStr);
export function validSnapshot(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return false;
  for (const k of ["name", "brand", "frontMan", "description", "peerPolicy"]) if (s[k] != null && !isStr(s[k])) return false;
  for (const k of ["allowedPeers", "actions", "peers", "mcps", "modelHints"]) if (s[k] !== undefined && !strArray(s[k])) return false;
  const side = (v) => v === "*" || strArray(v);
  if (s.privateFields !== undefined && !(Array.isArray(s.privateFields) && s.privateFields.every((p) => p && typeof p === "object" && isStr(p.agent) && side(p.downstream) && side(p.upstream)))) return false;
  if (s.modelPolicy != null && !(typeof s.modelPolicy === "object" && strArray(s.modelPolicy.testedModels ?? []) && strArray(s.modelPolicy.requiredCapabilities ?? []))) return false;
  if (s.agents !== undefined && !(Array.isArray(s.agents) && s.agents.every((a) => a && typeof a === "object" && isStr(a.name) && (a.tools === undefined || strArray(a.tools)) && (a.description === undefined || isStr(a.description))))) return false;
  if (s.edges !== undefined && !(Array.isArray(s.edges) && s.edges.every((e) => e && typeof e === "object" && !Array.isArray(e)))) return false;
  if (s.agentCard != null && !(typeof s.agentCard === "object" && !Array.isArray(s.agentCard) && ["name", "description", "organization", "url", "version"].every((k) => s.agentCard[k] === undefined || isStr(s.agentCard[k])))) return false;
  return true;
}

async function body(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function getSite(db, ws, siteId) {
  return db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
}

async function importSite(db, ws, request, now, env) {
  const b = await body(request);
  const parsed = b && parseNetworkUrl(b.networkUrl);
  if (!parsed || !SOURCES.has(b.source) || !HASH.test(String(b.manifestHash)) || !HASH.test(String(b.networkHash)) || !validSnapshot(b.snapshot)) {
    return err("invalid_site", 400);
  }
  const snapshot = JSON.stringify(b.snapshot);
  if (bytes(snapshot) > MAX_SNAPSHOT) return err("snapshot_too_large", 413);
  if (await overDailyLimit(db, ws, env, "sites", now)) return err("rate_limited", 429);
  const existing = await db.prepare("SELECT id, network_hash, manifest_hash FROM sites WHERE workspace_id=? AND network_url=?").bind(ws.id, parsed.networkUrl).first();
  if (existing) {
    // A changed network hasn't been tested yet: its old test result no longer applies.
    const changed = existing.network_hash !== b.networkHash || existing.manifest_hash !== b.manifestHash;
    await db
      .prepare(`UPDATE sites SET source=?, manifest_hash=?, network_hash=?, snapshot=?, fetched_at=?${changed ? ", status='declared'" : ""} WHERE id=?`)
      .bind(b.source, b.manifestHash, b.networkHash, snapshot, now, existing.id)
      .run();
    await recordActivity(db, ws.id, "site.updated", { networkName: parsed.networkName, origin: parsed.origin }, now);
  } else {
    const count = await db.prepare("SELECT COUNT(*) AS n FROM sites WHERE workspace_id=?").bind(ws.id).first();
    if (Number(count.n) >= limit(env, "WS_MAX_SITES", 200)) return err("too_many_sites", 409);
    // An upsert: a concurrent import of the same site may have inserted it since the check above.
    const newId = id("site_");
    await db
      .prepare(
        "INSERT INTO sites(id, workspace_id, network_url, origin, network_name, source, status, manifest_hash, network_hash, snapshot, fetched_at, last_test_id, added_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,?) " +
          "ON CONFLICT(workspace_id, network_url) DO UPDATE SET source=excluded.source, manifest_hash=excluded.manifest_hash, network_hash=excluded.network_hash, snapshot=excluded.snapshot, fetched_at=excluded.fetched_at, " +
          "status=CASE WHEN sites.network_hash=excluded.network_hash AND sites.manifest_hash=excluded.manifest_hash THEN sites.status ELSE 'declared' END",
      )
      .bind(newId, ws.id, parsed.networkUrl, parsed.origin, parsed.networkName, b.source, "declared", b.manifestHash, b.networkHash, snapshot, now, now)
      .run();
    const row = await db.prepare("SELECT * FROM sites WHERE workspace_id=? AND network_url=?").bind(ws.id, parsed.networkUrl).first();
    // The upsert updated a row another import inserted first: that's an update, not a new site.
    if (row.id === newId) {
      await recordActivity(db, ws.id, "site.added", { networkName: parsed.networkName, origin: parsed.origin, source: b.source }, now);
      await bump(db, now, "sites_added");
    }
    else await recordActivity(db, ws.id, "site.updated", { networkName: parsed.networkName, origin: parsed.origin }, now);
    return json({ ok: true, site: toSite(row) });
  }
  const row = await db.prepare("SELECT * FROM sites WHERE workspace_id=? AND network_url=?").bind(ws.id, parsed.networkUrl).first();
  return json({ ok: true, site: toSite(row) });
}

async function addTest(db, ws, siteId, request, now, env) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  if (await overDailyLimit(db, ws, env, "tests", now)) return err("rate_limited", 429);
  const b = await body(request);
  if (!b || !["passed", "failed"].includes(b.outcome) || typeof b.startedAt !== "string" || typeof b.endedAt !== "string") return err("invalid_test", 400);
  const steps = JSON.stringify(sanitizeSteps(b.steps));
  if (bytes(steps) > MAX_STEPS_BYTES) return err("steps_too_large", 413);
  const reason = b.outcome === "failed" ? String(b.reason || "unknown").slice(0, 40) : null;
  const testId = id("test_");
  await db.batch([
    db.prepare("INSERT INTO tests(id, workspace_id, site_id, outcome, reason, steps, started_at, ended_at, snapshot) VALUES(?,?,?,?,?,?,?,?,?)").bind(testId, ws.id, siteId, b.outcome, reason, steps, b.startedAt.slice(0, 40), b.endedAt.slice(0, 40), site.snapshot),
    db.prepare("UPDATE sites SET status=?, last_test_id=? WHERE id=?").bind(b.outcome === "passed" ? "tested" : "failed", testId, siteId),
  ]);
  // Keep only the latest tests for this site.
  await db
    .prepare("DELETE FROM tests WHERE site_id=? AND workspace_id=? AND id NOT IN (SELECT id FROM tests WHERE site_id=? AND workspace_id=? ORDER BY ended_at DESC, rowid DESC LIMIT ?)")
    .bind(siteId, ws.id, siteId, ws.id, limit(env, "WS_TESTS_KEPT", 20))
    .run();
  // A dropped test takes its public report link with it.
  await db
    .prepare("DELETE FROM report_shares WHERE workspace_id=? AND site_id=? AND test_id NOT IN (SELECT id FROM tests WHERE site_id=? AND workspace_id=?)")
    .bind(ws.id, siteId, siteId, ws.id)
    .run();
  await recordActivity(db, ws.id, "site.tested", { networkName: site.network_name, outcome: b.outcome, reason }, now);
  const row = await db.prepare("SELECT * FROM tests WHERE id=?").bind(testId).first();
  return json({ ok: true, test: toTest(row) });
}

// The server's files check for any added site (the same checks a public listing needs), stored on the
// site so its Overview, the public dashboard and the hourly owner pass (owner-pass.js) share one result.
// A site the Worker couldn't reach keeps its last result.
export const hashesOf = (files) => (files.manifestHash ? JSON.stringify({ manifestHash: files.manifestHash, networkHash: files.networkHash }) : null);
const TRANSIENT = new Set(["couldn't be reached", "took too long"]);
export const transientFiles = (files) => files.checks.some((c) => c.status === "failed" && [...TRANSIENT].some((t) => String(c.detail).endsWith(t)));
async function fileCheck(db, ws, siteId, now, env) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wfcheck:${day}`, ws.id, limit(env, "WS_FILE_CHECKS_DAY", 100), day)).ok) return err("rate_limited", 429);
  const files = await checkSiteFiles(baseOf(site.network_url), site.network_name, { allowLoopback: loopback(env) });
  if (files.subrequestLimit || transientFiles(files)) return err("site_unreachable", 503);
  await db.prepare("UPDATE sites SET files_check=?, files_checked_at=?, files_hashes=? WHERE id=?").bind(JSON.stringify(files.checks), now, hashesOf(files), siteId).run();
  // The first real number an owner sees: time from adding the site to its first stored check (design 7.15).
  if (!site.files_check && site.added_at) await sample(db, now, "first_number_ms", Date.parse(now) - Date.parse(site.added_at));
  return json({ ok: true, filesCheck: { checks: files.checks, checkedAt: now } });
}

async function icon(db, ws, siteId, now, env) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wicon:${day}`, ws.id, limit(env, "WS_ICONS_DAY", 300), day)).ok) return err("rate_limited", 429);
  return json({ ok: true, icon: await siteIcon(site.origin, { allowLoopback: loopback(env) }) });
}

// Owner alerts for one verified site, per workspace (Settings → Notifications).
async function setOwnerAlerts(db, ws, siteId, request, now) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const b = await body(request);
  if (!b || typeof b.on !== "boolean") return err("invalid_setting", 400);
  if (!(await verifiedIds(db, ws)).has(siteId)) return err("not_verified", 403);
  await db.prepare("UPDATE sites SET owner_alerts=? WHERE id=?").bind(b.on ? 1 : 0, siteId).run();
  await recordActivity(db, ws.id, b.on ? "owner_alerts.on" : "owner_alerts.off", { origin: site.origin }, now);
  return json({ ok: true, ownerAlerts: b.on });
}

async function siteDetail(db, ws, siteId) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const tests = await db
    .prepare("SELECT t.*, EXISTS(SELECT 1 FROM report_shares r WHERE r.test_id=t.id AND r.workspace_id=t.workspace_id) AS shared FROM tests t WHERE t.site_id=? AND t.workspace_id=? ORDER BY t.ended_at DESC, t.rowid DESC LIMIT 10")
    .bind(siteId, ws.id)
    .all();
  const conns = await db.prepare("SELECT * FROM connections WHERE workspace_id=? AND (from_site_id=? OR to_site_id=?) ORDER BY created_at DESC").bind(ws.id, siteId, siteId).all();
  return json({ ok: true, site: toSite(site, await verifiedIds(db, ws)), dashboard: await dashboardFor(db, ws, siteId), tests: tests.results.map((r) => ({ ...toTest(r), shared: Boolean(r.shared) })), connections: conns.results.map(toConn), verification: await verificationFor(db, ws, siteId), listing: await listingFor(db, ws, site) });
}

async function removeSite(db, ws, siteId, now) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  await db.batch([
    db.prepare("DELETE FROM connections WHERE workspace_id=? AND (from_site_id=? OR to_site_id=?)").bind(ws.id, siteId, siteId),
    db.prepare("DELETE FROM tests WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId),
    ...removeTrust(db, ws, siteId),
    unlistSite(db, ws, site),
    revokeSiteShares(db, ws, siteId, now),
    removeCapabilities(db, ws, siteId),
    ...removeSiteWatches(db, ws, siteId),
    removeDashboards(db, ws, siteId),
    removeDemandKey(db, ws, siteId),
    ...removeKit(db, ws, siteId),
    db.prepare("DELETE FROM sites WHERE id=?").bind(siteId),
  ]);
  await recordActivity(db, ws.id, "site.removed", { networkName: site.network_name, origin: site.origin }, now);
  return json({ ok: true });
}

async function saveConnection(db, ws, request, now, env) {
  const b = await body(request);
  const from = b && (await getSite(db, ws, String(b.fromSiteId)));
  const to = b && (await getSite(db, ws, String(b.toSiteId)));
  if (!from || !to || from.id === to.id) return err("invalid_connection", 400);
  if (await overDailyLimit(db, ws, env, "connections", now)) return err("rate_limited", 429);
  const inserted = await db
    .prepare("INSERT OR IGNORE INTO connections(id, workspace_id, from_site_id, to_site_id, created_at) VALUES(?,?,?,?,?)")
    .bind(id("conn_"), ws.id, from.id, to.id, now)
    .run();
  if (inserted.meta.changes === 1) {
    await recordActivity(db, ws.id, "connection.saved", { from: from.network_name, to: to.network_name }, now);
  }
  const row = await db.prepare("SELECT * FROM connections WHERE workspace_id=? AND from_site_id=? AND to_site_id=?").bind(ws.id, from.id, to.id).first();
  return json({ ok: true, connection: toConn(row) });
}

async function removeConnection(db, ws, connId, now) {
  const row = await db.prepare("SELECT * FROM connections WHERE id=? AND workspace_id=?").bind(connId, ws.id).first();
  if (!row) return err("not_found", 404);
  await db.prepare("DELETE FROM connections WHERE id=?").bind(connId).run();
  await recordActivity(db, ws.id, "connection.removed", {}, now);
  return json({ ok: true });
}

export async function siteCounts(db, ws) {
  const [s, t, c] = await Promise.all(
    ["sites", "tests", "connections"].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE workspace_id=?`).bind(ws.id).first()),
  );
  return { sites: Number(s.n), tests: Number(t.n), connections: Number(c.n) };
}

export async function forgetSites(db, ws) {
  return [forgetDashboards(db, ws), forgetDemandKeys(db, ws), ...forgetKits(db, ws), forgetListings(db, ws), forgetCapabilities(db, ws), ...forgetShares(db, ws), forgetWidgets(db, ws), forgetPush(db, ws), ...forgetWatches(db, ws), ...forgetTrust(db, ws), ...["connections", "tests", "sites"].map((table) => db.prepare(`DELETE FROM ${table} WHERE workspace_id=?`).bind(ws.id))];
}

// Returns a Response for a sites/connections route, or null when the path isn't one.
export async function sitesRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/sites" && m === "GET") {
    const only = new URL(request.url).searchParams.get("networkUrl");
    const rows = only
      ? await db.prepare("SELECT * FROM sites WHERE workspace_id=? AND network_url=?").bind(ws.id, only.slice(0, 2048)).all()
      : await db.prepare("SELECT * FROM sites WHERE workspace_id=? ORDER BY fetched_at DESC").bind(ws.id).all();
    const verified = await verifiedIds(db, ws);
    return json({ ok: true, sites: rows.results.map((r) => toSite(r, verified)) });
  }
  if (path === "/sites" && m === "POST") return importSite(db, ws, request, now, env);
  const site = path.match(/^\/sites\/(site_[0-9a-f]{12})$/);
  if (site && m === "GET") return siteDetail(db, ws, site[1]);
  if (site && m === "DELETE") return removeSite(db, ws, site[1], now);
  const fc = path.match(/^\/sites\/(site_[0-9a-f]{12})\/file-check$/);
  if (fc && m === "POST") return fileCheck(db, ws, fc[1], now, env);
  const ic = path.match(/^\/sites\/(site_[0-9a-f]{12})\/icon$/);
  if (ic && m === "GET") return icon(db, ws, ic[1], now, env);
  const oa = path.match(/^\/sites\/(site_[0-9a-f]{12})\/owner-alerts$/);
  if (oa && m === "PATCH") return setOwnerAlerts(db, ws, oa[1], request, now);
  const tests = path.match(/^\/sites\/(site_[0-9a-f]{12})\/tests$/);
  if (tests && m === "POST") return addTest(db, ws, tests[1], request, now, env);
  if (path === "/connections" && m === "GET") {
    const rows = await db.prepare("SELECT * FROM connections WHERE workspace_id=? ORDER BY created_at DESC").bind(ws.id).all();
    return json({ ok: true, connections: rows.results.map(toConn) });
  }
  if (path === "/connections" && m === "POST") return saveConnection(db, ws, request, now, env);
  const conn = path.match(/^\/connections\/(conn_[0-9a-f]{12})$/);
  if (conn && m === "DELETE") return removeConnection(db, ws, conn[1], now);
  return null;
}
