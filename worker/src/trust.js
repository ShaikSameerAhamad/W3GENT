// Proving who operates a site: the workspace gets a one-time code, the site's owner publishes it
// at <site base>/.well-known/w3gent-verify.txt, and the Worker checks that one file itself
// (a browser can't vouch for ownership). Verification belongs to this workspace only.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { safeFetchText } from "./safe-fetch.js";
import { bump } from "./stats.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
export const verifyFileUrl = (base) => base + "/.well-known/w3gent-verify.txt";

export const toVerification = (r) =>
  r ? { status: r.status, code: r.code, url: verifyFileUrl(r.base), checkedAt: r.checked_at, verifiedAt: r.verified_at, lastReason: r.last_reason } : null;

export async function verificationFor(db, ws, siteId) {
  return toVerification(await db.prepare("SELECT * FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first());
}

const siteOf = (db, ws, siteId) => db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();

async function start(db, ws, siteId, now) {
  const site = await siteOf(db, ws, siteId);
  if (!site) return err("not_found", 404);
  await db
    .prepare("INSERT OR IGNORE INTO site_verifications(site_id, workspace_id, base, code, status, created_at) VALUES(?,?,?,?,?,?)")
    .bind(siteId, ws.id, baseOf(site.network_url), "w3gent-verify=" + hex(16), "pending", now)
    .run();
  return json({ ok: true, verification: await verificationFor(db, ws, siteId) });
}

async function check(db, ws, siteId, now, env) {
  const site = await siteOf(db, ws, siteId);
  if (!site) return err("not_found", 404);
  const row = await db.prepare("SELECT * FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!row) return err("no_code", 409);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wverify:${day}`, ws.id, Number(env?.WS_VERIFY_CHECKS_DAY || 50), day)).ok) return err("rate_limited", 429);
  const { found } = await recheckVerificationRow(db, row, now, env);
  if (found && row.status !== "verified") {
    await recordActivity(db, ws.id, "site.verified", { networkName: site.network_name, origin: site.origin }, now);
    await bump(db, now, "sites_verified");
  }
  return json({ ok: true, verification: await verificationFor(db, ws, siteId) });
}

const GRACE_MS = 7 * 86400000;

// Only a real outage is transient: no answer, a timeout, a 5xx or 429, or this Worker's own
// subrequest budget. Any other answer (403, 410, an oversized file, a redirect) is a definite one.
const isTransient = (got) =>
  !got.ok && (got.reason === "timeout" || got.reason === "unreachable" || got.reason === "subrequest_limit" || (got.reason === "http_error" && (got.status >= 500 || got.status === 429)));

// Re-reads one verification file and stores the result. A transient error keeps a verified site
// verified, but only within 7 days of the code last being found; a 200 without the code, a 404,
// a redirect or an unsafe address means the proof is gone. Returns { found, gone, transient, reason }.
export async function recheckVerificationRow(db, row, now, env = {}) {
  const got = await safeFetchText(verifyFileUrl(row.base), { allowLoopback: env?.VERIFY_ALLOW_LOOPBACK === "1" });
  const found = got.ok && got.text.split(/\r?\n/).some((line) => line.trim() === row.code);
  const reason = got.ok ? (found ? null : "code_not_found") : got.reason;
  const transient = isTransient(got);
  const lastFound = Date.parse(row.found_at || row.verified_at || "");
  const keep = transient && row.status === "verified" && Number.isFinite(lastFound) && Date.parse(now) - lastFound <= GRACE_MS;
  await db
    .prepare("UPDATE site_verifications SET status=?, checked_at=?, verified_at=?, last_reason=?, found_at=? WHERE site_id=?")
    .bind(found || keep ? "verified" : "pending", now, found ? row.verified_at || now : keep ? row.verified_at : null, reason, found ? now : row.found_at ?? null, row.site_id)
    .run();
  return { found, gone: !found && !keep && !(transient && got.reason === "subrequest_limit"), transient, reason };
}

// Statements that remove a site's trust records (run in the same batch as the site's removal).
export const removeTrust = (db, ws, siteId) => [
  db.prepare("DELETE FROM site_verifications WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId),
  db.prepare("DELETE FROM report_shares WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId),
];
export const forgetTrust = (db, ws) => ["site_verifications", "report_shares"].map((t) => db.prepare(`DELETE FROM ${t} WHERE workspace_id=?`).bind(ws.id));

export async function trustRoute(db, ws, request, path, now, env = {}) {
  if (request.method !== "POST") return null;
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/verify(\/check)?$/);
  if (!m) return null;
  return m[2] ? check(db, ws, m[1], now, env) : start(db, ws, m[1], now);
}
