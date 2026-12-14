// W3GENT Events, the background half. Event feeds come only from public listings (a verified owner
// and W3GENT's checks passing) and their own declarations' watch blocks. The every-minute run reads
// a feed only while someone listens (a poll in the last 15 minutes, or an active webhook), never
// faster than declared, compares its safe fields with the last copy and logs changes once, in one
// shared log per feed. A failed or unreadable fetch logs nothing.
import { fetchDeclaration } from "./declaration.js";
import { loopback } from "./capabilities.js";
import { fetchFeed } from "./watches.js";
import { indexFeed, nextDue } from "./watch-core.js";
import { itemSnapshot, diffFeed, matchesParams } from "./events-core.js";

const MIN = 60000;
const DAY = 86400000;
const LISTEN_MS = 15 * MIN;
const KEEP_MS = 7 * DAY;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => (env?.[name] !== undefined && env?.[name] !== "" && Number.isFinite(Number(env[name])) ? Number(env[name]) : fallback);
const iso = (ms) => new Date(ms).toISOString();
const CHECK_URL = (origin) => `https://w3gent.vercel.app/api/v1/check?site=${encodeURIComponent(origin)}`;

// Ends an origin's feeds (all, or all but `keep` action names): their subscriptions are marked
// ended with the reason and their queued deliveries dropped. Returns the statements.
function endStatements(db, origin, now, reason, keep = []) {
  const notKept = keep.length ? ` AND action_name NOT IN (${keep.map(() => "?").join(",")})` : "";
  const feeds = `SELECT id FROM event_feeds WHERE origin=? AND ended_at IS NULL${notKept}`;
  return [
    db.prepare(`DELETE FROM webhook_deliveries WHERE done_at IS NULL AND feed_id IN (${feeds})`).bind(origin, ...keep),
    db.prepare(`UPDATE event_subscriptions SET ended_reason=? WHERE ended_reason IS NULL AND feed_id IN (${feeds})`).bind(reason, origin, ...keep),
    db.prepare(`UPDATE event_feeds SET ended_at=?, ended_reason=? WHERE origin=? AND ended_at IS NULL${notKept}`).bind(now, reason, origin, ...keep),
  ];
}

export async function endFeedsForOrigin(db, origin, now, reason) {
  await db.batch(endStatements(db, origin, now, reason));
}

const SAME = "(event_feeds.feed_url=excluded.feed_url AND event_feeds.item_key=excluded.item_key AND event_feeds.safe_fields_json=excluded.safe_fields_json AND event_feeds.ended_at IS NULL)";

// Reads one origin's declaration and makes its feeds match it. Returns how many feeds are open.
export async function syncFeedsForOrigin(db, env, origin, now) {
  const listing = await db.prepare("SELECT id, status, ops_hidden_at FROM listings WHERE origin=? ORDER BY verified_at DESC").bind(origin).first();
  if (!listing || listing.status !== "listed" || listing.ops_hidden_at) {
    await endFeedsForOrigin(db, origin, now, listing?.ops_hidden_at ? "site_hidden" : "site_unlisted");
    return 0;
  }
  const got = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
  if (got.status === "unavailable") return null; // try again another day; nothing changes
  const mine = got.status === "declared" && got.declaration.provider.origin === origin;
  if (!mine) {
    // A broken file during a deploy shouldn't end everyone's webhooks: only a second bad read in a row does.
    const first = await db.prepare("UPDATE event_feeds SET decl_bad_at=? WHERE origin=? AND ended_at IS NULL AND decl_bad_at IS NULL").bind(now, origin).run();
    if (first.meta.changes > 0) return null;
  }
  const caps = mine ? Object.values(got.declaration.capabilities).filter((c) => c.effect === "read" && c.watch) : [];
  const statements = caps.map((c) =>
    db
      .prepare(
        "INSERT INTO event_feeds(id, listing_id, origin, provider_name, description, action_name, feed_url, item_key, safe_fields_json, min_poll, declaration_sha256, due_at, synced_at, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
          "ON CONFLICT(origin, action_name) DO UPDATE SET listing_id=excluded.listing_id, provider_name=excluded.provider_name, description=excluded.description, " +
          "baseline_done=CASE WHEN " + SAME + " THEN event_feeds.baseline_done ELSE 0 END, " +
          // A rebuilt feed skips one seq, so every cursor from before it reads as truncated.
          "next_seq=CASE WHEN " + SAME + " THEN event_feeds.next_seq ELSE event_feeds.next_seq+1 END, " +
          "reset_seq=CASE WHEN " + SAME + " THEN event_feeds.reset_seq ELSE event_feeds.next_seq+1 END, " +
          "feed_url=excluded.feed_url, item_key=excluded.item_key, safe_fields_json=excluded.safe_fields_json, min_poll=excluded.min_poll, declaration_sha256=excluded.declaration_sha256, synced_at=excluded.synced_at, ended_at=NULL, ended_reason=NULL, decl_bad_at=NULL",
      )
      .bind("ef_" + hex(6), listing.id, origin, String(got.declaration.provider.name || origin).slice(0, 100), String(c.description || c.name || c.actionName).slice(0, 300), c.actionName, c.watch.feed_url, c.watch.item_key, JSON.stringify(c.watch.safe_fields), c.watch.min_poll_interval_seconds, got.sha256 ?? null, now, now, now),
  );
  await db.batch([...statements, ...endStatements(db, origin, now, mine ? "declaration_changed" : "declaration_invalid", caps.map((c) => c.actionName))]);
  return caps.length;
}

// Daily: every listed origin, and every origin that still has open feeds (so an unlisted one ends).
export async function syncEventFeeds(db, env, now, { max } = {}) {
  const origins = (
    await db
      .prepare(
        "SELECT o.origin FROM (SELECT origin FROM listings WHERE status='listed' AND ops_hidden_at IS NULL UNION SELECT origin FROM event_feeds WHERE ended_at IS NULL) o " +
          "ORDER BY (SELECT MAX(synced_at) FROM event_feeds f WHERE f.origin=o.origin) IS NOT NULL, (SELECT MAX(synced_at) FROM event_feeds f WHERE f.origin=o.origin)",
      )
      .all()
  ).results.map((r) => r.origin);
  let done = 0;
  for (const origin of origins.slice(0, max ?? limit(env, "EVENT_SYNC_PER_DAY", 10))) {
    try {
      await syncFeedsForOrigin(db, env, origin, now);
      done++;
    } catch (e) {
      console.error("event feed sync stopped:", String(e?.message || e).slice(0, 200));
      break;
    }
  }
  return done;
}

// A poll keeps the feed read for 15 minutes; the write happens at most once a minute.
export async function listen(db, feedId, now) {
  const until = iso(Date.parse(now) + LISTEN_MS);
  const r = await db.prepare("UPDATE event_feeds SET listen_until=? WHERE id=? AND ended_at IS NULL AND (listen_until IS NULL OR listen_until<?)").bind(until, feedId, iso(Date.parse(now) + LISTEN_MS - MIN)).run();
  return r.meta.changes === 1;
}

// A poll reads the site itself when the feed is due (never sooner than the site's own min_poll),
// so a change made while nobody listened shows on the first ask, not a minute later.
export async function readIfDue(db, env, f, now, fetchImpl) {
  if (f.ended_at || !(f.due_at <= now)) return false;
  try {
    return (await runOne(db, env, f, now, fetchImpl)) === 1;
  } catch (e) {
    console.error("event feed read on poll stopped:", f.id, String(e?.message || e).slice(0, 200));
    return false;
  }
}

async function snapshots(index, feed) {
  const safe = JSON.parse(feed.safe_fields_json);
  const out = new Map();
  for (const [key, item] of index.byKey) if (key.length <= 100) out.set(key, await itemSnapshot(item, safe));
  return out;
}

async function runOne(db, env, f, now, fetchImpl) {
  const nowMs = Date.parse(now);
  // Claim the feed first: an overlapping run that picked it too finds it taken.
  const claim = await db.prepare("UPDATE event_feeds SET due_at=? WHERE id=? AND due_at=?").bind(nextDue(nowMs, f.min_poll, 0), f.id, f.due_at).run();
  if (claim.meta.changes !== 1) return 0;
  const got = await fetchFeed(f.feed_url, env, fetchImpl ? { fetchImpl } : {});
  const index = got.ok ? indexFeed(got.text, f.item_key) : { ok: false, reason: got.reason || "fetch_failed" };
  if (!index.ok) {
    const failures = Number(f.failures) + 1;
    await db.prepare("UPDATE event_feeds SET failures=?, last_error=?, due_at=? WHERE id=?").bind(failures, String(index.reason).slice(0, 60), nextDue(nowMs, f.min_poll, failures), f.id).run();
    return 1;
  }
  const next = await snapshots(index, f);
  const prevRows = (await db.prepare("SELECT item_key, hash, values_json FROM event_items WHERE feed_id=?").bind(f.id).all()).results;
  const prev = new Map(prevRows.map((r) => [r.item_key, { hash: r.hash, values: JSON.parse(r.values_json) }]));
  const changes = diffFeed(prev, next);
  // A feed that suddenly drops most of its items is believed only when the next fetch agrees.
  const removed = changes.filter((c) => c.kind === "item.removed").length;
  if (f.baseline_done && prev.size >= 2 && removed * 2 > prev.size && f.last_error !== "removal_unconfirmed") {
    await db.prepare("UPDATE event_feeds SET last_error='removal_unconfirmed' WHERE id=?").bind(f.id).run();
    return 1;
  }
  const statements = [];
  const subs = f.baseline_done && changes.length
    ? (await db.prepare("SELECT id, params_json FROM event_subscriptions WHERE feed_id=? AND ended_reason IS NULL AND expires_at>?").bind(f.id, now).all()).results
    : [];
  let seq = Number(f.next_seq);
  // Bounded writes per fetch: a huge feed or a mass change is applied over several runs (the
  // next run diffs what's left), so one batch never grows past D1's limits or a day's budget.
  const maxChanges = limit(env, "EVENT_CHANGES_PER_FETCH", 200);
  const maxStatements = limit(env, "EVENT_STATEMENTS_PER_FETCH", 1000);
  let applied = 0;
  for (const c of changes) {
    if (applied >= maxChanges || statements.length + 2 + subs.length > maxStatements) break;
    applied++;
    if (c.kind === "item.removed") statements.push(db.prepare("DELETE FROM event_items WHERE feed_id=? AND item_key=?").bind(f.id, c.key));
    else statements.push(db.prepare("INSERT INTO event_items(feed_id, item_key, hash, values_json) VALUES(?,?,?,?) ON CONFLICT(feed_id, item_key) DO UPDATE SET hash=excluded.hash, values_json=excluded.values_json").bind(f.id, c.key, next.get(c.key).hash, JSON.stringify(c.values)));
    if (!f.baseline_done) continue;
    const data = { kind: c.kind, site: f.origin, action: f.action_name, item: c.key, fields: c.values, previous: c.previous, revision: c.values.revision ?? null, source_time: null, declaration_sha256: f.declaration_sha256, verify: CHECK_URL(f.origin) };
    statements.push(db.prepare("INSERT INTO feed_events(feed_id, seq, event_id, kind, item_key, data_json, created_at) VALUES(?,?,?,?,?,?,?)").bind(f.id, seq, "fev_" + hex(8), c.kind, c.key, JSON.stringify(data), now));
    for (const s of subs) {
      let params = {};
      try {
        params = JSON.parse(s.params_json);
      } catch {}
      if (matchesParams(params, c)) statements.push(db.prepare("INSERT OR IGNORE INTO webhook_deliveries(subscription_id, feed_id, seq, event_created_at) VALUES(?,?,?,?)").bind(s.id, f.id, seq, now));
    }
    seq++;
  }
  const complete = applied === changes.length;
  // next_seq only moves forward from what this run read, never back over another run's events.
  statements.push(db.prepare("UPDATE event_feeds SET next_seq=? WHERE id=? AND next_seq=?").bind(seq, f.id, Number(f.next_seq)));
  statements.push(db.prepare("UPDATE event_feeds SET baseline_done=?, failures=0, last_error=NULL, last_ok_at=? WHERE id=?").bind(f.baseline_done || complete ? 1 : 0, now, f.id));
  await db.batch(statements);
  return 1;
}

export async function runEventFeeds(db, env, now, { fetchImpl } = {}) {
  const due = (
    await db
      .prepare(
        "SELECT * FROM event_feeds f WHERE ended_at IS NULL AND due_at<=? AND (listen_until>? OR EXISTS (SELECT 1 FROM event_subscriptions s WHERE s.feed_id=f.id AND s.ended_reason IS NULL AND s.expires_at>?)) ORDER BY due_at LIMIT ?",
      )
      .bind(now, now, now, limit(env, "EVENT_FEEDS_PER_RUN", 10))
      .all()
  ).results;
  let n = 0;
  for (const f of due) {
    try {
      n += await runOne(db, env, f, now, fetchImpl);
    } catch (e) {
      console.error("event feed stopped:", f.id, String(e?.message || e).slice(0, 200));
    }
  }
  return n;
}

// Expired, or ended (shown in Settings as "Ended") for a week.
const GONE = "expires_at<? OR (ended_reason IS NOT NULL AND feed_id IN (SELECT id FROM event_feeds WHERE ended_at<?))";

export async function pruneEvents(db, now) {
  const weekAgo = iso(Date.parse(now) - KEEP_MS);
  await db.batch([
    db.prepare("DELETE FROM feed_events WHERE created_at<?").bind(weekAgo),
    db.prepare("DELETE FROM webhook_deliveries WHERE done_at IS NOT NULL AND done_at<?").bind(weekAgo),
    db.prepare(`DELETE FROM webhook_deliveries WHERE subscription_id IN (SELECT id FROM event_subscriptions WHERE ${GONE})`).bind(now, weekAgo),
    db.prepare(`DELETE FROM event_subscriptions WHERE ${GONE}`).bind(now, weekAgo),
    db.prepare("DELETE FROM oauth_clients WHERE created_at<? AND last_used_at IS NULL").bind(weekAgo),
    db.prepare("DELETE FROM oauth_codes WHERE expires_at<?").bind(now),
  ]);
}
