// Read-only public links to one test's conformance report. The token is shown once; only its
// SHA-256 is stored. A report carries the site's public data and the test's sanitized steps,
// never ids, codes or anything about the workspace. Removing the site or the workspace, or a
// newer share of the same test, ends the link.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { base64url } from "./crypto.js";
import { recordActivity } from "./activity.js";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
// Public steps keep structure only: free text (errors, notes) can hold a router's response body.
const PUBLIC_STEP_KEYS = ["kind", "phase", "peerOrigin", "network", "agent", "tool", "ms", "ok"];
const publicStep = (step) => Object.fromEntries(PUBLIC_STEP_KEYS.filter((k) => step && k in step).map((k) => [k, step[k]]));

async function tokenHash(token) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function share(db, ws, testId, now, env) {
  const t = await db.prepare("SELECT id, site_id FROM tests WHERE id=? AND workspace_id=?").bind(testId, ws.id).first();
  if (!t) return err("not_found", 404);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wshare:${day}`, ws.id, Number(env?.WS_SHARES_DAY || 50), day)).ok) return err("rate_limited", 429);
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db.prepare("DELETE FROM report_shares WHERE workspace_id=? AND test_id=?").bind(ws.id, testId),
    db.prepare("INSERT INTO report_shares(token_hash, workspace_id, site_id, test_id, created_at) VALUES(?,?,?,?,?)").bind(await tokenHash(token), ws.id, t.site_id, testId, now),
  ]);
  await recordActivity(db, ws.id, "report.shared", {}, now);
  return json({ ok: true, token });
}

async function unshare(db, ws, testId, now) {
  await db.prepare("DELETE FROM report_shares WHERE workspace_id=? AND test_id=?").bind(ws.id, testId).run();
  await recordActivity(db, ws.id, "report.unshared", {}, now);
  return json({ ok: true });
}

// Public: no workspace. Only the backend key (the site's own proxy) can call it.
export async function reportRoute(db, token) {
  if (!TOKEN.test(token)) return err("not_found", 404);
  const row = await db
    .prepare(
      "SELECT s.network_url, s.network_name, s.origin, t.snapshot, t.outcome, t.reason, t.steps, t.started_at, t.ended_at, v.status AS v_status, v.verified_at AS v_verified_at " +
        "FROM report_shares r JOIN tests t ON t.id=r.test_id AND t.workspace_id=r.workspace_id JOIN sites s ON s.id=r.site_id AND s.workspace_id=r.workspace_id " +
        "LEFT JOIN site_verifications v ON v.site_id=r.site_id AND v.workspace_id=r.workspace_id WHERE r.token_hash=?",
    )
    .bind(await tokenHash(token))
    .first();
  if (!row) return err("not_found", 404);
  return json({
    ok: true,
    report: {
      networkUrl: row.network_url,
      networkName: row.network_name,
      origin: row.origin,
      // The files this test ran against; none for an old test whose files have since been re-read.
      snapshot: row.snapshot ? JSON.parse(row.snapshot) : null,
      test: { outcome: row.outcome, reason: row.reason, steps: JSON.parse(row.steps).map(publicStep), startedAt: row.started_at, endedAt: row.ended_at },
      verification: row.v_status ? { status: row.v_status, verifiedAt: row.v_verified_at } : null,
    },
  });
}

export async function sharesRoute(db, ws, request, path, now, env = {}) {
  const m = path.match(/^\/tests\/(test_[0-9a-f]{12})\/share$/);
  if (!m) return null;
  if (request.method === "POST") return share(db, ws, m[1], now, env);
  if (request.method === "DELETE") return unshare(db, ws, m[1], now);
  return null;
}
