// Agentic sites a workspace imported, their live tests and the connections between them.
// The browser does every contact with other sites; this stores what it observed, per workspace.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";

const MAX_SNAPSHOT = 65536;
const MAX_STEPS = 200;
const MAX_STEPS_BYTES = 65536;
const SOURCES = new Set(["url", "directory", "nanda"]);
const STEP_KEYS = ["kind", "phase", "origin", "peerOrigin", "network", "agent", "tool", "ms", "ok", "error", "note"];
const SENSITIVE = /key|token|secret|password|auth|cookie|email|phone|proof/i;
const HASH = /^[0-9a-f]{64}$/;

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

const toSite = (r) => ({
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
});
const toTest = (r) => ({ id: r.id, siteId: r.site_id, outcome: r.outcome, reason: r.reason, steps: JSON.parse(r.steps), startedAt: r.started_at, endedAt: r.ended_at });
const toConn = (r) => ({ id: r.id, fromSiteId: r.from_site_id, toSiteId: r.to_site_id, createdAt: r.created_at });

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

async function importSite(db, ws, request, now) {
  const b = await body(request);
  const parsed = b && parseNetworkUrl(b.networkUrl);
  if (!parsed || !SOURCES.has(b.source) || !HASH.test(String(b.manifestHash)) || !HASH.test(String(b.networkHash)) || !b.snapshot || typeof b.snapshot !== "object") {
    return err("invalid_site", 400);
  }
  const snapshot = JSON.stringify(b.snapshot);
  if (bytes(snapshot) > MAX_SNAPSHOT) return err("snapshot_too_large", 413);
  const existing = await db.prepare("SELECT id FROM sites WHERE workspace_id=? AND network_url=?").bind(ws.id, parsed.networkUrl).first();
  if (existing) {
    await db
      .prepare("UPDATE sites SET source=?, manifest_hash=?, network_hash=?, snapshot=?, fetched_at=? WHERE id=?")
      .bind(b.source, b.manifestHash, b.networkHash, snapshot, now, existing.id)
      .run();
    await recordActivity(db, ws.id, "site.updated", { networkName: parsed.networkName, origin: parsed.origin }, now);
  } else {
    await db
      .prepare("INSERT INTO sites(id, workspace_id, network_url, origin, network_name, source, status, manifest_hash, network_hash, snapshot, fetched_at, last_test_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL)")
      .bind(id("site_"), ws.id, parsed.networkUrl, parsed.origin, parsed.networkName, b.source, "declared", b.manifestHash, b.networkHash, snapshot, now)
      .run();
    await recordActivity(db, ws.id, "site.added", { networkName: parsed.networkName, origin: parsed.origin, source: b.source }, now);
  }
  const row = await db.prepare("SELECT * FROM sites WHERE workspace_id=? AND network_url=?").bind(ws.id, parsed.networkUrl).first();
  return json({ ok: true, site: toSite(row) });
}

async function addTest(db, ws, siteId, request, now) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const b = await body(request);
  if (!b || !["passed", "failed"].includes(b.outcome) || typeof b.startedAt !== "string" || typeof b.endedAt !== "string") return err("invalid_test", 400);
  const steps = JSON.stringify(sanitizeSteps(b.steps));
  if (bytes(steps) > MAX_STEPS_BYTES) return err("steps_too_large", 413);
  const reason = b.outcome === "failed" ? String(b.reason || "unknown").slice(0, 40) : null;
  const testId = id("test_");
  await db.batch([
    db.prepare("INSERT INTO tests(id, workspace_id, site_id, outcome, reason, steps, started_at, ended_at) VALUES(?,?,?,?,?,?,?,?)").bind(testId, ws.id, siteId, b.outcome, reason, steps, b.startedAt.slice(0, 40), b.endedAt.slice(0, 40)),
    db.prepare("UPDATE sites SET status=?, last_test_id=? WHERE id=?").bind(b.outcome === "passed" ? "tested" : "failed", testId, siteId),
  ]);
  await recordActivity(db, ws.id, "site.tested", { networkName: site.network_name, outcome: b.outcome, reason }, now);
  const row = await db.prepare("SELECT * FROM tests WHERE id=?").bind(testId).first();
  return json({ ok: true, test: toTest(row) });
}

async function siteDetail(db, ws, siteId) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const tests = await db.prepare("SELECT * FROM tests WHERE site_id=? AND workspace_id=? ORDER BY ended_at DESC, rowid DESC LIMIT 10").bind(siteId, ws.id).all();
  const conns = await db.prepare("SELECT * FROM connections WHERE workspace_id=? AND (from_site_id=? OR to_site_id=?) ORDER BY created_at DESC").bind(ws.id, siteId, siteId).all();
  return json({ ok: true, site: toSite(site), tests: tests.results.map(toTest), connections: conns.results.map(toConn) });
}

async function removeSite(db, ws, siteId, now) {
  const site = await getSite(db, ws, siteId);
  if (!site) return err("not_found", 404);
  await db.batch([
    db.prepare("DELETE FROM connections WHERE workspace_id=? AND (from_site_id=? OR to_site_id=?)").bind(ws.id, siteId, siteId),
    db.prepare("DELETE FROM tests WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId),
    db.prepare("DELETE FROM sites WHERE id=?").bind(siteId),
  ]);
  await recordActivity(db, ws.id, "site.removed", { networkName: site.network_name, origin: site.origin }, now);
  return json({ ok: true });
}

async function saveConnection(db, ws, request, now) {
  const b = await body(request);
  const from = b && (await getSite(db, ws, String(b.fromSiteId)));
  const to = b && (await getSite(db, ws, String(b.toSiteId)));
  if (!from || !to || from.id === to.id) return err("invalid_connection", 400);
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
  return ["connections", "tests", "sites"].map((table) => db.prepare(`DELETE FROM ${table} WHERE workspace_id=?`).bind(ws.id));
}

// Returns a Response for a sites/connections route, or null when the path isn't one.
export async function sitesRoute(db, ws, request, path, now) {
  const m = request.method;
  if (path === "/sites" && m === "GET") {
    const rows = await db.prepare("SELECT * FROM sites WHERE workspace_id=? ORDER BY fetched_at DESC").bind(ws.id).all();
    return json({ ok: true, sites: rows.results.map(toSite) });
  }
  if (path === "/sites" && m === "POST") return importSite(db, ws, request, now);
  const site = path.match(/^\/sites\/(site_[0-9a-f]{12})$/);
  if (site && m === "GET") return siteDetail(db, ws, site[1]);
  if (site && m === "DELETE") return removeSite(db, ws, site[1], now);
  const tests = path.match(/^\/sites\/(site_[0-9a-f]{12})\/tests$/);
  if (tests && m === "POST") return addTest(db, ws, tests[1], request, now);
  if (path === "/connections" && m === "GET") {
    const rows = await db.prepare("SELECT * FROM connections WHERE workspace_id=? ORDER BY created_at DESC").bind(ws.id).all();
    return json({ ok: true, connections: rows.results.map(toConn) });
  }
  if (path === "/connections" && m === "POST") return saveConnection(db, ws, request, now);
  const conn = path.match(/^\/connections\/(conn_[0-9a-f]{12})$/);
  if (conn && m === "DELETE") return removeConnection(db, ws, conn[1], now);
  return null;
}
