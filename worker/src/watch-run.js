// The every-minute watch run and the daily declaration recheck. Each run fetches every due feed
// once (in parallel), parses it once, evaluates its watches, and records an event only on a
// false→true transition (the event and the watch's new state are written together; a dedupe key
// on the source revision makes a replay harmless). Pushes go out from a queue a few per run,
// within a free Worker's budget: an event is claimed before it's sent (overlapping runs can't
// send it twice), failures back off per event, and never-tried events go first.
import { recordActivity } from "./activity.js";
import { fetchDeclaration, reuseFor } from "./declaration.js";
import { loopback } from "./capabilities.js";
import { fetchFeed, blockedShop, SHOP_RECEIPT, watchDescribe } from "./watches.js";
import { shopFeed, shopMoney } from "./watch-sources.js";
import { evaluate, indexFeed, itemFrom, nextDue, dedupeKey } from "./watch-core.js";
import { sendToWorkspace, subscriptionsFor, pushReady } from "./push.js";
import { sendCallbacks } from "./callbacks.js";
import { checkPairs, pairPayload } from "./watch-pairs.js";
import { rowTitle, nowWords } from "./plain-words.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => {
  const v = Number(env?.[name]);
  return env?.[name] !== undefined && env?.[name] !== "" && Number.isFinite(v) ? v : fallback;
};
const GIVE_UP_MS = 3600000;
const CLAIM_MS = 120000;
const MAX_RETRY_S = 1800;

export function pushPayload(w, ev) {
  const seen = new Date(ev.created_at).toISOString().slice(11, 16);
  const shop = w.source === "woocommerce";
  const now = !shop ? nowWords(w.field, ev.observed) : w.field === "in_stock" ? (ev.observed ? "in stock" : "out of stock") : `price is now ${shopMoney(ev.observed, w.currency ?? null, w.minor_unit ?? null)}`;
  return {
    title: shop ? watchDescribe(w).title : `${rowTitle(w)} · ${w.provider_name}`,
    body: shop ? `${now[0].toUpperCase()}${now.slice(1)} (seen ${seen} UTC). Not declared by this shop. ${SHOP_RECEIPT}` : `Now: ${now} (seen ${seen} UTC). Nothing is reserved; open to recheck and decide.`,
    url: `/app/waits/${w.id}/alert/${ev.id}`,
    tag: "watch-" + w.id,
  };
}

async function checkWatch(db, w, item, now) {
  const nowMs = Date.parse(now);
  if (!item.ok) {
    const failures = Number(w.failures) + 1;
    await db.prepare("UPDATE watches SET failures=?, last_error=?, last_checked_at=?, due_at=? WHERE id=?").bind(failures, item.reason, now, nextDue(nowMs, w.cadence, failures), w.id).run();
    return 0;
  }
  const match = evaluate({ op: w.op, value: w.value }, item.value);
  const statements = [];
  let eventId = null;
  // A paired watch never alerts on its own (checkPairs does, when both are true).
  if (match && !w.last_match && !w.pair_id) {
    eventId = "wev_" + hex(6);
    statements.push(
      db
        .prepare("INSERT OR IGNORE INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at, callback_done_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .bind(eventId, w.id, w.workspace_id, item.value, item.revision, item.sourceTime, dedupeKey({ revision: item.revision, sourceTime: item.sourceTime, checkedAt: now }), now, w.callback_url ? null : now),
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

// `max` bounds the sends (each is a subrequest). An alert with no browser to notify sends
// nothing, so it doesn't count: three of them once held a real alert back 34 s (21 Dec 2026).
async function sendQueued(db, env, now, max, fetchImpl) {
  if (max <= 0) return 0;
  const queued = (
    await db
      .prepare(
        "SELECT e.id AS e_id, e.observed, e.created_at AS e_created, e.push_attempts, w.* FROM watch_events e JOIN watches w ON w.id=e.watch_id " +
          "WHERE e.pushed_at IS NULL AND (e.next_push_at IS NULL OR e.next_push_at<=?) AND (e.push_claim IS NULL OR e.push_claim<?) " +
          "ORDER BY e.push_attempts, COALESCE(e.next_push_at, e.created_at) LIMIT ?",
      )
      .bind(now, now, limit(env, "PUSH_SCAN_PER_RUN", 100))
      .all()
  ).results;
  const claimUntil = new Date(Date.parse(now) + CLAIM_MS).toISOString();
  let pushed = 0;
  let tried = 0;
  for (const q of queued) {
    if (tried >= max) break;
    // Claim it first: another run that selected the same event finds it taken and skips it.
    const claim = await db.prepare("UPDATE watch_events SET push_claim=? WHERE id=? AND pushed_at IS NULL AND (push_claim IS NULL OR push_claim<?)").bind(claimUntil, q.e_id, now).run();
    if (claim.meta.changes !== 1) continue;
    const done = () => db.prepare("UPDATE watch_events SET pushed_at=?, push_claim=NULL WHERE id=?").bind(now, q.e_id).run();
    const subs = pushReady(env) ? await subscriptionsFor(db, env, q.workspace_id) : [];
    // No way to push: the event is in the app (Watches, unread count) and that's all.
    if (!subs.length) {
      await done();
      continue;
    }
    tried++;
    const r = await sendToWorkspace(db, env, q.workspace_id, q.pair_id ? await pairPayload(db, q, { id: q.e_id }) : pushPayload(q, { id: q.e_id, observed: q.observed, created_at: q.e_created }), now, fetchImpl ? { fetchImpl } : {});
    const left = r.sent ? 1 : (await subscriptionsFor(db, env, q.workspace_id)).length;
    if (r.sent) pushed++;
    // Sent, nothing left to send to, or retried for an hour: stop trying (it stays in the app).
    if (r.sent || !left || Date.parse(now) - Date.parse(q.e_created) > GIVE_UP_MS) {
      await done();
    } else {
      const attempts = Number(q.push_attempts) + 1;
      const next = new Date(Date.parse(now) + Math.min(60 * 2 ** (attempts - 1), MAX_RETRY_S) * 1000).toISOString();
      await db.prepare("UPDATE watch_events SET push_attempts=?, next_push_at=?, push_claim=NULL WHERE id=?").bind(attempts, next, q.e_id).run();
    }
  }
  return pushed;
}

// `feed`: a provider's ping (watch-changed.js). That feed's active watches are read now, whenever
// they are next due, and the every-minute record is left alone.
export async function runWatches(db, env, now, { fetchImpl, feed } = {}) {
  const due = (
    await (feed
      ? db
          .prepare("SELECT * FROM watches WHERE status='active' AND feed_url=? ORDER BY due_at LIMIT ?")
          .bind(feed, limit(env, "WATCH_EVALS_PER_RUN", 200))
      : db.prepare("SELECT * FROM watches WHERE status='active' AND due_at<=? ORDER BY due_at LIMIT ?").bind(now, limit(env, "WATCH_EVALS_PER_RUN", 200))
    ).all()
  ).results;
  const byFeed = new Map();
  for (const w of due) {
    // A shop that asked not to be watched is not read again; its watches end.
    if (w.source === "woocommerce" && blockedShop(env, w.origin)) {
      await db.prepare("UPDATE watches SET status='withdrawn', last_error='blocked' WHERE id=?").bind(w.id).run();
      await recordActivity(db, w.workspace_id, "watch.withdrawn", { watch: w.id, origin: w.origin, reason: "blocked" }, now);
      continue;
    }
    if (!byFeed.has(w.feed_url)) byFeed.set(w.feed_url, []);
    byFeed.get(w.feed_url).push(w);
  }
  const feeds = [...byFeed].slice(0, limit(env, "WATCH_FEEDS_PER_RUN", 10));
  // In parallel: a few slow providers can't stretch one run past the next minute's.
  const fetched = await Promise.all(feeds.map(([url]) => fetchFeed(url, env, fetchImpl ? { fetchImpl } : {})));
  const budget = limit(env, "WATCH_PARSE_BUDGET_BYTES", 1000000);
  let parsed = 0;
  let checked = 0;
  let events = 0;
  const pairs = new Set();
  let stoppedAt;
  for (let i = 0; i < feeds.length; i++) {
    const [, watches] = feeds[i];
    const got = fetched[i];
    // W3GENT's own budget ran out: not the provider's fault; these stay due for the next run.
    if (!got.ok && got.reason === "subrequest_limit") {
      stoppedAt = "subrequest_limit";
      continue;
    }
    if (got.ok && parsed > 0 && parsed + got.text.length > budget) {
      stoppedAt = "cpu_budget";
      continue;
    }
    if (got.ok) parsed += got.text.length;
    // One parse per feed, whatever the number of watches on it (and per item key they use).
    const indexes = new Map();
    // A shop's Store API answer is turned into a feed first; one it can't read is a failed check
    // (the watch goes stale), never a value.
    const shop = watches[0].source === "woocommerce" && got.ok ? shopFeed(got.text, watches[0].item_value, watches[0].origin) : null;
    for (const w of watches) {
      let item = { ok: false, reason: got.reason };
      if (shop && !shop.ok) item = { ok: false, reason: shop.reason };
      else if (got.ok) {
        if (!indexes.has(w.item_key)) indexes.set(w.item_key, indexFeed(shop ? shop.feed : got.text, w.item_key));
        item = itemFrom(indexes.get(w.item_key), w.item_value, w.field);
      }
      events += await checkWatch(db, w, item, now);
      if (w.pair_id) pairs.add(w.pair_id);
      checked++;
    }
  }
  // A pair that can't be written this run is tried again next run; it never holds up pushes.
  events += await checkPairs(db, pairs, now).catch((e) => (console.error("pairs stopped:", String(e?.message || e).slice(0, 200)), 0));
  const pushed = await sendQueued(db, env, now, limit(env, "PUSH_PER_RUN", 3), fetchImpl);
  // After push, and never at its expense: a site's endpoint failing changes nothing else.
  const told = await sendCallbacks(db, env, now, fetchImpl ? { fetchImpl } : {}).catch((e) => (console.error("callbacks stopped:", String(e?.message || e).slice(0, 200)), 0));
  const summary = { checked, events, pushed, ...(told ? { told } : {}), ...(stoppedAt ? { stoppedAt } : {}) };
  // The ops console's "last every-minute pass".
  if (!feed) await db.prepare("INSERT INTO ops_state(key, value) VALUES('watch_run', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({ at: now, ...summary })).run();
  return summary;
}

// Daily: is each watched feed still declared? Withdrawn when the provider took it away; a
// transient failure changes nothing. Origins rotate by when they were last read, so every
// watched origin is reached within a few days however many there are.
export async function recheckWatchDeclarations(db, env, now, { limit: max = 6 } = {}) {
  const origins = (
    await db
      // Shop watches (Open 3) have no declaration to recheck.
      .prepare("SELECT origin FROM watches WHERE status IN ('active','paused') AND source='declared' GROUP BY origin ORDER BY MIN(COALESCE(declaration_checked_at, '')), MIN(created_at) LIMIT ?")
      .bind(max)
      .all()
  ).results.map((r) => r.origin);
  let withdrawn = 0;
  for (const origin of origins) {
    const fetched = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
    await db.prepare("UPDATE watches SET declaration_checked_at=? WHERE origin=? AND status IN ('active','paused') AND source='declared'").bind(now, origin).run();
    if (fetched.status === "unavailable") continue;
    const rows = (
      await db
        // LEFT JOIN: a watch started from another site's window may have no site record (Plan 7);
        // it is judged against the declaration's own network, as it was when it started.
        .prepare("SELECT w.*, s.network_url FROM watches w LEFT JOIN sites s ON s.id=w.site_id AND s.workspace_id=w.workspace_id WHERE w.origin=? AND w.status IN ('active','paused') AND w.source='declared'")
        .bind(origin)
        .all()
    ).results;
    for (const w of rows) {
      const network = w.network_url ?? (fetched.status === "declared" ? fetched.declaration.provider.networkUrl : null);
      const allowed = reuseFor({ actionName: w.action_name, effect: "read" }, fetched, network);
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
