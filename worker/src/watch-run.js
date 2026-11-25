// The every-minute watch run and the daily declaration recheck. Each run fetches every due feed
// once, evaluates its watches, and records an event only on a false→true transition (the event
// and the watch's new state are written together; a dedupe key on the source revision makes a
// replay harmless). Pushes go out from a queue a few per run, within a free Worker's budget.
import { recordActivity } from "./activity.js";
import { fetchDeclaration, reuseFor } from "./declaration.js";
import { loopback } from "./capabilities.js";
import { fetchFeed } from "./watches.js";
import { evaluate, readFeedItem, nextDue, dedupeKey, describe } from "./watch-core.js";
import { sendToWorkspace, subscriptionsFor, pushReady } from "./push.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => Number(env?.[name] ?? fallback);
const GIVE_UP_MS = 3600000;

export function pushPayload(w, ev) {
  const d = describe({ providerName: w.provider_name, itemValue: w.item_value, field: w.field, op: w.op, value: w.value });
  const seen = new Date(ev.created_at).toISOString().slice(11, 16);
  return {
    title: d.title,
    body: `${w.field} is now ${ev.observed} (seen ${seen} UTC). Nothing is reserved; open to recheck and decide.`,
    url: `/app/watches/${w.id}/event/${ev.id}`,
    tag: w.id,
  };
}

async function checkWatch(db, w, got, now) {
  const nowMs = Date.parse(now);
  const item = got.ok ? readFeedItem(got.text, w.item_key, w.item_value, w.field) : { ok: false, reason: got.reason };
  if (!item.ok) {
    const failures = Number(w.failures) + 1;
    await db.prepare("UPDATE watches SET failures=?, last_error=?, last_checked_at=?, due_at=? WHERE id=?").bind(failures, item.reason, now, nextDue(nowMs, w.cadence, failures), w.id).run();
    return 0;
  }
  const match = evaluate({ op: w.op, value: w.value }, item.value);
  const statements = [];
  let eventId = null;
  if (match && !w.last_match) {
    eventId = "wev_" + hex(6);
    statements.push(
      db
        .prepare("INSERT OR IGNORE INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at) VALUES(?,?,?,?,?,?,?,?)")
        .bind(eventId, w.id, w.workspace_id, item.value, item.revision, item.sourceTime, dedupeKey({ revision: item.revision, sourceTime: item.sourceTime, checkedAt: now }), now),
    );
  }
  statements.push(
    db
      .prepare("UPDATE watches SET last_match=?, last_value=?, last_revision=?, last_source_time=?, last_checked_at=?, last_ok_at=?, failures=0, last_error=NULL, due_at=? WHERE id=?")
      .bind(match ? 1 : 0, item.value, item.revision, item.sourceTime, now, now, nextDue(nowMs, w.cadence, 0), w.id),
  );
  const results = await db.batch(statements);
  if (eventId && results[0].meta.changes === 1) {
    await recordActivity(db, w.workspace_id, "watch.matched", { watch: w.id, field: w.field, value: item.value }, now);
    return 1;
  }
  return 0;
}

async function sendQueued(db, env, now, max, fetchImpl) {
  if (max <= 0) return 0;
  const queued = (
    await db
      .prepare("SELECT e.id AS e_id, e.observed, e.created_at AS e_created, w.* FROM watch_events e JOIN watches w ON w.id=e.watch_id WHERE e.pushed_at IS NULL ORDER BY e.created_at LIMIT ?")
      .bind(max)
      .all()
  ).results;
  let pushed = 0;
  for (const q of queued) {
    const done = () => db.prepare("UPDATE watch_events SET pushed_at=? WHERE id=?").bind(now, q.e_id).run();
    const subs = pushReady(env) ? await subscriptionsFor(db, env, q.workspace_id) : [];
    // No way to push: the event is in the app (Watches, unread count) and that's all.
    if (!subs.length) {
      await done();
      continue;
    }
    const r = await sendToWorkspace(db, env, q.workspace_id, pushPayload(q, { id: q.e_id, observed: q.observed, created_at: q.e_created }), now, fetchImpl ? { fetchImpl } : {});
    const left = r.sent ? 1 : (await subscriptionsFor(db, env, q.workspace_id)).length;
    if (r.sent) pushed++;
    // Sent, nothing left to send to, or retried for an hour: stop trying (it stays in the app).
    if (r.sent || !left || Date.parse(now) - Date.parse(q.e_created) > GIVE_UP_MS) await done();
  }
  return pushed;
}

export async function runWatches(db, env, now, { fetchImpl } = {}) {
  const due = (
    await db
      .prepare("SELECT * FROM watches WHERE status='active' AND due_at<=? ORDER BY due_at LIMIT ?")
      .bind(now, limit(env, "WATCH_EVALS_PER_RUN", 200))
      .all()
  ).results;
  const byFeed = new Map();
  for (const w of due) {
    if (!byFeed.has(w.feed_url)) byFeed.set(w.feed_url, []);
    byFeed.get(w.feed_url).push(w);
  }
  let checked = 0;
  let events = 0;
  let stoppedAt;
  for (const [url, watches] of [...byFeed].slice(0, limit(env, "WATCH_FEEDS_PER_RUN", 10))) {
    const got = await fetchFeed(url, env, fetchImpl ? { fetchImpl } : {});
    // W3GENT's own budget ran out: not the provider's fault; these stay due for the next run.
    if (!got.ok && got.reason === "subrequest_limit") {
      stoppedAt = "subrequest_limit";
      break;
    }
    for (const w of watches) {
      events += await checkWatch(db, w, got, now);
      checked++;
    }
  }
  const pushed = await sendQueued(db, env, now, limit(env, "PUSH_PER_RUN", 3), fetchImpl);
  return { checked, events, pushed, ...(stoppedAt ? { stoppedAt } : {}) };
}

// Daily: is each watched feed still declared? Withdrawn when the provider took it away; a
// transient failure changes nothing.
export async function recheckWatchDeclarations(db, env, now, { limit: max = 6 } = {}) {
  const rows = (
    await db
      .prepare("SELECT w.*, s.network_url FROM watches w JOIN sites s ON s.id=w.site_id AND s.workspace_id=w.workspace_id WHERE w.status IN ('active','paused') ORDER BY w.created_at")
      .all()
  ).results;
  const origins = [...new Set(rows.map((r) => r.origin))].slice(0, max);
  let withdrawn = 0;
  for (const origin of origins) {
    const fetched = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
    if (fetched.status === "unavailable") continue;
    for (const w of rows.filter((r) => r.origin === origin)) {
      const allowed = reuseFor({ actionName: w.action_name, effect: "read" }, fetched, w.network_url);
      const watch = allowed.basis === "declared" ? fetched.declaration.capabilities[w.action_name]?.watch : null;
      const field = watch?.safe_fields.find((f) => f.name === w.field);
      const still = watch && watch.feed_url === w.feed_url && watch.item_key === w.item_key && field && ["integer", "number"].includes(field.type);
      if (still) continue;
      await db.prepare("UPDATE watches SET status='withdrawn' WHERE id=?").bind(w.id).run();
      await recordActivity(db, w.workspace_id, "watch.withdrawn", { watch: w.id, origin }, now);
      withdrawn++;
    }
  }
  return withdrawn;
}
