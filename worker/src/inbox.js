// One inbox (design 7.15): what W3GENT's background agents found — alerts, the alerts still waiting
// on the person, and provider receipts — in one read. "Not now" only takes an alert out of waiting.
import { json, err } from "./http.js";
import { rowTitle } from "./plain-words.js";
import { watchDescribe } from "./watches.js";
import { listReceipts } from "./receipts.js";
import { bump } from "./stats.js";

const WAIT_DAYS = 7;
const hostOf = (origin) => {
  try {
    return origin ? new URL(origin).host : null;
  } catch {
    return null;
  }
};

export async function inboxFor(db, ws, nowIso) {
  const since = new Date(Date.parse(nowIso) - WAIT_DAYS * 86400000).toISOString();
  const rows = (
    await db
      .prepare(
        "SELECT e.id, e.watch_id, e.observed, e.created_at, e.seen_at, e.dismissed_at, w.provider_name, w.item_value, w.field, w.op, w.value, w.source, w.item_name, w.currency, w.minor_unit, w.followup_action, w.requested_by, " +
          "(SELECT COUNT(DISTINCT a.watch_event_id) FROM action_attempts a WHERE a.watch_event_id IN (e.id, e.pair_event) AND a.workspace_id=e.workspace_id AND a.status IN ('confirmed','unknown')) >= (CASE WHEN e.pair_event IS NULL THEN 1 ELSE 2 END) AS acted " +
          "FROM watch_events e JOIN watches w ON w.id=e.watch_id WHERE e.workspace_id=? AND w.workspace_id=? AND e.pair_secondary=0 ORDER BY e.created_at DESC, e.rowid DESC LIMIT 60",
      )
      .bind(ws.id, ws.id)
      .all()
  ).results;
  const alerts = rows.map((r) => ({
    kind: "alert",
    id: r.id,
    watchId: r.watch_id,
    title: r.source === "woocommerce" ? watchDescribe(r).title : rowTitle(r),
    provider: r.provider_name,
    field: r.field,
    observed: r.observed,
    startedFrom: hostOf(r.requested_by),
    createdAt: r.created_at,
    seen: Boolean(r.seen_at),
    waiting: Boolean(r.followup_action) && r.created_at >= since && !r.dismissed_at && !Number(r.acted),
    url: `/app/waits/${r.watch_id}/alert/${r.id}`,
  }));
  const receipts = (await listReceipts(db, ws, 30)).map((x) => ({ kind: "receipt", id: x.id, provider: x.provider, summary: x.summary, reference: x.reference, status: x.status, createdAt: x.createdAt, url: "/app/receipts#" + x.id }));
  const latest = [...alerts, ...receipts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)).slice(0, 30);
  const unread = await db.prepare("SELECT COUNT(*) AS n FROM watch_events WHERE workspace_id=? AND seen_at IS NULL").bind(ws.id).first();
  return { ok: true, unread: Number(unread.n), waiting: alerts.filter((a) => a.waiting).slice(0, 20), latest };
}

export async function inboxRoute(db, ws, request, path, now) {
  if (path === "/inbox" && request.method === "GET") {
    await bump(db, now, "inbox_opened");
    return json(await inboxFor(db, ws, now));
  }
  if (path === "/inbox/dismiss" && request.method === "POST") {
    const b = await request.json().catch(() => null);
    if (!b || typeof b.eventId !== "string" || !/^wev_[0-9a-f]{12}$/.test(b.eventId)) return err("invalid_event", 400);
    const row = await db.prepare("SELECT id FROM watch_events WHERE id=? AND workspace_id=?").bind(b.eventId, ws.id).first();
    if (!row) return err("not_found", 404);
    await db.prepare("UPDATE watch_events SET dismissed_at=COALESCE(dismissed_at, ?) WHERE id=?").bind(now, row.id).run();
    return json({ ok: true });
  }
  // "Mark all as seen": clears the bell. Alerts stay waiting until acted on or dismissed.
  if (path === "/inbox/seen" && request.method === "POST") {
    const r = await db.prepare("UPDATE watch_events SET seen_at=? WHERE workspace_id=? AND seen_at IS NULL").bind(now, ws.id).run();
    return json({ ok: true, marked: Number(r.meta?.changes ?? 0) });
  }
  return null;
}
