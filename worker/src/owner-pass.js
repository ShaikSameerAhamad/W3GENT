// The hourly owner pass (design 7.15): at minute 47 of the every-minute cron, re-check the files of
// every verified site (oldest first, within the free plan's subrequest budget), record what changed
// as site events, mark waiting milestones, and send each verified owner at most one push per site
// per day bundling them. Call totals older than 90 days go. Nothing here reads a person's data.
import { checkSiteFiles } from "./site-check.js";
import { loopback } from "./capabilities.js";
import { demandFor } from "./demand.js";
import { recordSiteEvent, dropOldCalls } from "./calls.js";
import { hashesOf, transientFiles } from "./sites.js";
import { displayName } from "./dashboards.js";
import { sendToWorkspace, pushReady } from "./push.js";
import { recheckVerificationRow } from "./trust.js";

const HOUR_MS = 3600000;
const RECHECK_AFTER_MS = 20 * HOUR_MS;
const PUSH_EVERY_MS = 24 * HOUR_MS;
const MARKS = [3, 10, 25, 50, 100];
// A site that doesn't answer this many passes in a row is recorded as failing.
const GIVE_UP_TRIES = 3;
const PROOFS_PER_SITE = 3;
const limitOf = (env, name, fallback) => {
  const v = Number(env?.[name]);
  return env?.[name] !== undefined && env?.[name] !== "" && Number.isFinite(v) ? v : fallback;
};
// Verified on the site's current base: the verification's base plus the network name is the site's network URL.
const VERIFIED = "JOIN site_verifications v ON v.site_id=s.id AND v.workspace_id=s.workspace_id AND v.status='verified' AND v.base || '/' || s.network_name = s.network_url";
const parse = (t, fallback) => {
  try {
    return t ? JSON.parse(t) : fallback;
  } catch {
    return fallback;
  }
};
export const CHECK_LABELS = {
  https: "HTTPS",
  manifest_found: "manifest",
  manifest_cors: "manifest CORS",
  manifest_valid: "manifest validity",
  network_found: "network file",
  network_cors: "network file CORS",
  network_valid: "network file validity",
  front_agent: "front agent",
  two_agents: "agent count",
};

export async function recheckVerifiedSites(db, env, nowIso, { limit = limitOf(env, "OWNER_RECHECK_PER_RUN", 6), fetchImpl } = {}) {
  const before = new Date(Date.parse(nowIso) - RECHECK_AFTER_MS).toISOString();
  // Ordered by the last try, so a site that never answers waits its turn like any other.
  const rows = (
    await db
      .prepare(
        `SELECT network_url, network_name, MAX(COALESCE(files_tried_at, files_checked_at, '')) AS last, MAX(files_tries) AS tries FROM sites WHERE network_url IN (SELECT s.network_url FROM sites s ${VERIFIED}) GROUP BY network_url HAVING last < ? ORDER BY last LIMIT ?`,
      )
      .bind(before, limit)
      .all()
  ).results;
  const opts = { allowLoopback: loopback(env), ...(fetchImpl ? { fetchImpl } : {}) };
  // In parallel: one slow site can't hold up the others.
  const results = await Promise.all(rows.map((r) => checkSiteFiles(r.network_url.slice(0, r.network_url.lastIndexOf("/")), r.network_name, opts)));
  let rechecked = 0;
  let events = 0;
  let stoppedAt;
  const day = nowIso.slice(0, 10);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    let files = results[i];
    const base = r.network_url.slice(0, r.network_url.lastIndexOf("/"));
    if (files.subrequestLimit) {
      stoppedAt = "subrequest_limit";
      break;
    }
    // The ownership proof is re-read too: an owner whose code is gone stops being an owner.
    const proofs = (await db.prepare("SELECT v.* FROM site_verifications v JOIN sites s ON s.id=v.site_id AND s.workspace_id=v.workspace_id WHERE s.network_url=? AND v.status='verified' LIMIT ?").bind(r.network_url, PROOFS_PER_SITE).all()).results;
    for (const v of proofs) await recheckVerificationRow(db, v, nowIso, env);
    if (transientFiles(files)) {
      const tries = Number(r.tries ?? 0) + 1;
      // A site that didn't answer keeps its last result, until it hasn't answered GIVE_UP_TRIES times.
      if (tries < GIVE_UP_TRIES) {
        await db.prepare("UPDATE sites SET files_tried_at=?, files_tries=? WHERE network_url=?").bind(nowIso, tries, r.network_url).run();
        continue;
      }
    }
    const prev = await db.prepare("SELECT files_check, files_hashes FROM sites WHERE network_url=? AND files_check IS NOT NULL ORDER BY files_checked_at DESC LIMIT 1").bind(r.network_url).first();
    const was = new Map(parse(prev?.files_check, []).map((c) => [c.id, c.status]));
    for (const c of files.checks) {
      if (c.status === "failed" && c.detail !== "not checked" && was.get(c.id) === "passed") {
        if (await recordSiteEvent(db, base, "check_failing", { check: c.id }, `${c.id}:${day}`, nowIso)) events++;
      }
    }
    const old = parse(prev?.files_hashes, null);
    if (old && files.manifestHash && (old.manifestHash !== files.manifestHash || old.networkHash !== files.networkHash)) {
      if (await recordSiteEvent(db, base, "files_changed", {}, `${files.manifestHash}:${files.networkHash}`, nowIso)) events++;
    }
    // Every workspace that added this network sees the same public result.
    await db
      .prepare("UPDATE sites SET files_check=?, files_checked_at=?, files_hashes=COALESCE(?, files_hashes), files_tried_at=?, files_tries=0 WHERE network_url=?")
      .bind(JSON.stringify(files.checks), nowIso, hashesOf(files), nowIso, r.network_url)
      .run();
    rechecked++;
  }
  return { rechecked, events, ...(stoppedAt ? { stoppedAt } : {}) };
}

// A waiting milestone is reached once per item and mark; dropping below and climbing again is no news.
export async function markDemand(db, nowIso) {
  const origins = (await db.prepare(`SELECT DISTINCT s.origin FROM sites s ${VERIFIED} WHERE v.base = s.origin`).all()).results.map((r) => r.origin);
  let events = 0;
  for (const origin of origins) {
    const d = await demandFor(db, origin, nowIso);
    for (const item of d.items) {
      const mark = MARKS.filter((m) => m <= item.watching).pop();
      if (!mark) continue;
      const stored = await db.prepare("SELECT mark FROM demand_marks WHERE origin=? AND action_name=? AND item=?").bind(origin, item.actionName, item.item).first();
      const previous = Number(stored?.mark ?? 0);
      if (mark <= previous) continue;
      await db.prepare("INSERT INTO demand_marks(origin, action_name, item, mark) VALUES(?,?,?,?) ON CONFLICT(origin, action_name, item) DO UPDATE SET mark=excluded.mark").bind(origin, item.actionName, item.item, mark).run();
      if (await recordSiteEvent(db, origin, "waiting_milestone", { item: item.item, actionName: item.actionName, mark, previous }, `${item.actionName}:${item.item}:${mark}`, nowIso)) events++;
    }
  }
  return events;
}

// The owner push's copy: up to three phrases, the most useful first.
export function ownerAlertBody(siteName, siteId, events) {
  const phrases = [];
  // Per item: the highest mark reached and the mark it started from, across the bundle.
  const items = new Map();
  for (const e of events) {
    if (e.kind !== "waiting_milestone") continue;
    const had = items.get(e.detail.item);
    items.set(e.detail.item, { item: e.detail.item, mark: Math.max(had?.mark ?? 0, e.detail.mark), previous: Math.min(had?.previous ?? Infinity, Number(e.detail.previous ?? 0)) });
  }
  for (const d of items.values()) phrases.push(`${d.mark - Number(d.previous ?? 0)} more people waiting on ${d.item}`);
  if (events.some((e) => e.kind === "new_caller")) phrases.push("a new site called you");
  const failing = events.find((e) => e.kind === "check_failing");
  if (failing) phrases.push(`the ${CHECK_LABELS[failing.detail.check] ?? failing.detail.check} check started failing`);
  if (events.some((e) => e.kind === "files_changed")) phrases.push("your site's files changed");
  return { title: `${siteName} on W3GENT`, body: phrases.slice(0, 3).join(" · "), url: `/app/s/${siteId}`, tag: `owner-${siteId}` };
}

export async function sendOwnerAlerts(db, env, nowIso, { limit = limitOf(env, "OWNER_PUSH_PER_RUN", 3), fetchImpl } = {}) {
  const due = new Date(Date.parse(nowIso) - PUSH_EVERY_MS).toISOString();
  const rows = (
    await db
      .prepare(
        `SELECT s.id, s.workspace_id, s.network_name, s.snapshot, s.owner_pushed_at, v.base, v.verified_at FROM sites s ${VERIFIED} ` +
          "WHERE s.owner_alerts=1 AND (s.owner_pushed_at IS NULL OR s.owner_pushed_at < ?) " +
          "AND EXISTS(SELECT 1 FROM site_events e WHERE e.base=v.base AND e.at > COALESCE(s.owner_pushed_at, v.verified_at, '')) ORDER BY COALESCE(s.owner_pushed_at, '') LIMIT ?",
      )
      .bind(due, limit)
      .all()
  ).results;
  let pushed = 0;
  for (const r of rows) {
    const since = r.owner_pushed_at ?? r.verified_at ?? "";
    const events = (await db.prepare("SELECT kind, detail, at FROM site_events WHERE base=? AND at > ? ORDER BY at, rowid LIMIT 20").bind(r.base, since).all()).results.map((e) => ({ kind: e.kind, detail: parse(e.detail, {}), at: e.at }));
    // Marked first: a failed send isn't retried every hour (the events stay on the Overview).
    await db.prepare("UPDATE sites SET owner_pushed_at=? WHERE id=?").bind(nowIso, r.id).run();
    if (!pushReady(env) || !events.length) continue;
    const payload = ownerAlertBody(displayName(parse(r.snapshot, {}), r.network_name), r.id, events);
    const sent = await sendToWorkspace(db, env, r.workspace_id, payload, nowIso, fetchImpl ? { fetchImpl } : {});
    if (sent.sent) pushed++;
  }
  return { pushed };
}

export async function runOwnerPass(db, env, nowIso, { fetchImpl } = {}) {
  const files = await recheckVerifiedSites(db, env, nowIso, { fetchImpl });
  const milestones = await markDemand(db, nowIso);
  // Out of subrequests: today's pushes wait for the next pass rather than being marked sent.
  const alerts = files.stoppedAt === "subrequest_limit" ? { pushed: 0 } : await sendOwnerAlerts(db, env, nowIso, { fetchImpl });
  await dropOldCalls(db, nowIso);
  const summary = { at: nowIso, rechecked: files.rechecked, events: files.events + milestones, pushed: alerts.pushed, ...(files.stoppedAt ? { stoppedAt: files.stoppedAt } : {}) };
  await db.prepare("INSERT INTO ops_state(key, value) VALUES('owner_pass', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(summary)).run();
  return summary;
}
