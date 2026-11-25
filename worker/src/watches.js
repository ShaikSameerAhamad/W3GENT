// Watches on providers' declared public feeds, per workspace. A draft and an activation both
// re-read the provider's declaration and the feed itself (the feed URL comes only from the
// declaration); activation records the current truth as the baseline, so only a later
// false→true transition alerts. The every-minute checks are in watch-run.js.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { safeFetchText } from "./safe-fetch.js";
import { fetchDeclaration, reuseFor } from "./declaration.js";
import { loopback } from "./capabilities.js";
import { parseCondition, evaluate, readFeedItem, validCadence, isStale, describe } from "./watch-core.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => Number(env?.[name] || fallback);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const FEED_MAX_BYTES = 262144;
const ORIGIN = "https://w3gent.vercel.app";
const BODY_KEYS = ["capabilityId", "itemValue", "field", "op", "value", "cadence"];

export async function fetchFeed(url, env, { fetchImpl } = {}) {
  return safeFetchText(url, { maxBytes: FEED_MAX_BYTES, allowLoopback: loopback(env), headers: { origin: ORIGIN, accept: "application/json" }, ...(fetchImpl ? { fetchImpl } : {}) });
}

export function toWatch(r, nowMs = Date.now()) {
  return {
    id: r.id,
    siteId: r.site_id,
    capabilityId: r.capability_id,
    provider: { name: r.provider_name, origin: r.origin },
    actionName: r.action_name,
    followupAction: r.followup_action,
    feedUrl: r.feed_url,
    itemKey: r.item_key,
    itemValue: r.item_value,
    field: r.field,
    op: r.op,
    value: r.value,
    cadence: r.cadence,
    status: r.status,
    lastMatch: Boolean(r.last_match),
    lastValue: r.last_value,
    lastRevision: r.last_revision,
    lastSourceTime: r.last_source_time,
    lastCheckedAt: r.last_checked_at,
    lastOkAt: r.last_ok_at,
    failures: Number(r.failures),
    lastError: r.last_error,
    stale: r.status === "active" && isStale(r.last_ok_at, r.cadence, nowMs),
    dueAt: r.due_at,
    createdAt: r.created_at,
    describe: describe({ providerName: r.provider_name, itemValue: r.item_value, field: r.field, op: r.op, value: r.value }),
  };
}
const toEvent = (r) => ({ id: r.id, watchId: r.watch_id, observed: r.observed, revision: r.revision, sourceTime: r.source_time, createdAt: r.created_at, pushedAt: r.pushed_at, seenAt: r.seen_at });

// Everything a draft and an activation check, fresh from the provider. Returns { draft, row } or a Response.
async function resolve(db, ws, request, env) {
  const b = await request.json().catch(() => null);
  if (!isObj(b) || Object.keys(b).some((k) => !BODY_KEYS.includes(k)) || typeof b.capabilityId !== "string" || typeof b.itemValue !== "string" || !b.itemValue || b.itemValue.length > 100 || !Number.isInteger(b.cadence)) {
    return err("invalid_watch", 400);
  }
  const cap = await db.prepare("SELECT * FROM capabilities WHERE id=? AND workspace_id=?").bind(b.capabilityId, ws.id).first();
  if (!cap) return err("capability_not_found", 404);
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(cap.site_id, ws.id).first();
  if (!site) return err("capability_not_found", 404);
  const fetched = await fetchDeclaration(site.origin, { allowLoopback: loopback(env) });
  if (fetched.status === "unavailable") return err("declaration_unavailable", 503);
  const allowed = reuseFor({ actionName: cap.action_name, effect: cap.effect }, fetched, site.network_url);
  const entry = allowed.basis === "declared" && cap.effect === "read" ? fetched.declaration.capabilities[cap.action_name] : null;
  if (!entry?.watch) return err("not_watchable", 409);
  const cond = parseCondition({ field: b.field, op: b.op, value: b.value }, entry.watch);
  if (!cond.ok) return err(cond.reason, cond.reason === "invalid_watch" ? 400 : 422);
  if (!validCadence(b.cadence, entry.watch.min_poll_interval_seconds)) return err("cadence_too_short", 422);
  const got = await fetchFeed(entry.watch.feed_url, env);
  if (!got.ok) return err("feed_unavailable", 502);
  const item = readFeedItem(got.text, entry.watch.item_key, b.itemValue, b.field);
  if (!item.ok) return item.reason === "item_not_found" ? err("item_not_found", 422) : item.reason === "field_missing" ? err("field_not_watchable", 422) : err("feed_unavailable", 502);
  const providerName = fetched.declaration.provider.name;
  const trueNow = evaluate(cond.condition, item.value);
  const d = describe({ providerName, itemValue: b.itemValue, ...cond.condition });
  return {
    draft: {
      provider: { name: providerName, origin: site.origin },
      item: b.itemValue,
      field: cond.condition.field,
      op: cond.condition.op,
      value: cond.condition.value,
      cadence: b.cadence,
      current: { value: item.value, revision: item.revision, sourceTime: item.sourceTime },
      trueNow,
      followupAction: entry.watch.followup_action ?? null,
      describe: d,
    },
    row: { cap, site, entry, cond: cond.condition, item, trueNow, providerName, cadence: b.cadence, itemValue: b.itemValue },
  };
}

async function create(db, ws, request, now, env) {
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wwatch:${day}`, ws.id, limit(env, "WS_WATCH_WRITES_DAY", 50), day)).ok) return err("rate_limited", 429);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM watches WHERE workspace_id=?").bind(ws.id).first();
  if (Number(n.n) >= limit(env, "WS_MAX_WATCHES", 20)) return err("too_many_watches", 409);
  const r = await resolve(db, ws, request, env);
  if (r instanceof Response) return r;
  const { cap, site, entry, cond, item, trueNow, providerName, cadence, itemValue } = r.row;
  const id = "wat_" + hex(6);
  const due = new Date(Date.parse(now) + cadence * 1000).toISOString();
  await db
    .prepare(
      "INSERT INTO watches(id, workspace_id, site_id, capability_id, origin, provider_name, action_name, followup_action, feed_url, item_key, item_value, field, op, value, cadence, status, last_match, last_value, last_revision, last_source_time, last_checked_at, last_ok_at, failures, due_at, created_at) " +
        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)",
    )
    .bind(id, ws.id, site.id, cap.id, site.origin, providerName, cap.action_name, entry.watch.followup_action ?? null, entry.watch.feed_url, entry.watch.item_key, itemValue, cond.field, cond.op, cond.value, cadence, "active", trueNow ? 1 : 0, item.value, item.revision, item.sourceTime, now, now, due, now)
    .run();
  await recordActivity(db, ws.id, "watch.activated", { watch: id, origin: site.origin, condition: describe({ providerName, itemValue, ...cond }).condition }, now);
  return json({ ok: true, watch: toWatch(await db.prepare("SELECT * FROM watches WHERE id=?").bind(id).first(), Date.parse(now)) });
}

const own = (db, ws, id) => db.prepare("SELECT * FROM watches WHERE id=? AND workspace_id=?").bind(id, ws.id).first();

async function act(db, ws, id, verb, now) {
  const w = await own(db, ws, id);
  if (!w) return err("watch_not_found", 404);
  if (verb === "pause" && w.status === "active") await db.prepare("UPDATE watches SET status='paused' WHERE id=?").bind(id).run();
  if (verb === "resume") {
    if (w.status === "withdrawn") return err("not_watchable", 409);
    if (w.status === "paused") await db.prepare("UPDATE watches SET status='active', due_at=? WHERE id=?").bind(now, id).run();
  }
  await recordActivity(db, ws.id, verb === "pause" ? "watch.paused" : "watch.resumed", { watch: id }, now);
  return json({ ok: true, watch: toWatch(await own(db, ws, id), Date.parse(now)) });
}

export const removeSiteWatches = (db, ws, siteId) => [
  db.prepare("DELETE FROM watch_events WHERE workspace_id=? AND watch_id IN (SELECT id FROM watches WHERE site_id=? AND workspace_id=?)").bind(ws.id, siteId, ws.id),
  db.prepare("DELETE FROM watches WHERE workspace_id=? AND site_id=?").bind(ws.id, siteId),
];
export const forgetWatches = (db, ws) => ["watch_events", "watches"].map((t) => db.prepare(`DELETE FROM ${t} WHERE workspace_id=?`).bind(ws.id));

export async function watchesRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/watches/draft" && m === "POST") {
    const r = await resolve(db, ws, request, env);
    return r instanceof Response ? r : json({ ok: true, draft: r.draft });
  }
  if (path === "/watches" && m === "POST") return create(db, ws, request, now, env);
  if (path === "/watches" && m === "GET") {
    const rows = (await db.prepare("SELECT * FROM watches WHERE workspace_id=? ORDER BY created_at DESC").bind(ws.id).all()).results;
    const unread = await db.prepare("SELECT COUNT(*) AS n FROM watch_events WHERE workspace_id=? AND seen_at IS NULL").bind(ws.id).first();
    return json({ ok: true, watches: rows.map((r) => toWatch(r, Date.parse(now))), unread: Number(unread.n) });
  }
  const one = path.match(/^\/watches\/(wat_[0-9a-f]{12})$/);
  if (one && m === "GET") {
    const w = await own(db, ws, one[1]);
    if (!w) return err("watch_not_found", 404);
    const events = (await db.prepare("SELECT * FROM watch_events WHERE watch_id=? AND workspace_id=? ORDER BY created_at DESC LIMIT 50").bind(w.id, ws.id).all()).results;
    // Each alert's latest outcome, so its page stays locked after a reload.
    const out = [];
    for (const e of events) {
      const a = await db.prepare("SELECT status, provider_reference FROM action_attempts WHERE watch_event_id=? AND workspace_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(e.id, ws.id).first();
      out.push({ ...toEvent(e), latestAttempt: a ? { status: a.status, providerReference: a.provider_reference } : null });
    }
    return json({ ok: true, watch: toWatch(w, Date.parse(now)), events: out });
  }
  if (one && m === "DELETE") {
    const w = await own(db, ws, one[1]);
    if (!w) return err("watch_not_found", 404);
    await db.batch([db.prepare("DELETE FROM watch_events WHERE watch_id=? AND workspace_id=?").bind(w.id, ws.id), db.prepare("DELETE FROM watches WHERE id=?").bind(w.id)]);
    await recordActivity(db, ws.id, "watch.deleted", { watch: w.id }, now);
    return json({ ok: true });
  }
  const verb = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/(pause|resume)$/);
  if (verb && m === "POST") return act(db, ws, verb[1], verb[2], now);
  const seen = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/events\/(wev_[0-9a-f]{12})\/seen$/);
  if (seen && m === "POST") {
    const r = await db.prepare("UPDATE watch_events SET seen_at=COALESCE(seen_at, ?) WHERE id=? AND watch_id=? AND workspace_id=?").bind(now, seen[2], seen[1], ws.id).run();
    return r.meta.changes ? json({ ok: true }) : err("watch_not_found", 404);
  }
  return null;
}
