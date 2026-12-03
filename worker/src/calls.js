// Calls through W3GENT (design 7.15, owner design §16.4) and the owner analytics answer. A call is
// one run of one of a site's actions by a caller: a share link or embed run of a read, or a write
// outcome from a share link, an embed or an alert. Calls are kept as daily totals, never one row each.
import { json, err } from "./http.js";
import { demandFor, DEMAND_MIN_GROUP } from "./demand.js";

export const W3GENT_CALLER = "w3gent.vercel.app";
const DAY_MS = 86400000;
const KEEP_DAYS = 90;
const CHANNELS = ["embed", "link", "alert"];
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
const floor = (n) => (n >= DEMAND_MIN_GROUP ? n : null);
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// A site event: what owner alerts bundle and "Since your last visit" lists. True when it's new.
export async function recordSiteEvent(db, base, kind, detail, dedupe, nowIso) {
  const r = await db.prepare("INSERT OR IGNORE INTO site_events(id, base, kind, detail, dedupe, at) VALUES(?,?,?,?,?,?)").bind("sev_" + hex(6), base, kind, JSON.stringify(detail), String(dedupe), nowIso).run();
  return r.meta.changes === 1;
}

export async function countCall(db, { base, caller, actionName, channel, outcome }, nowIso) {
  await db
    .prepare("INSERT INTO call_totals(base, day, caller, action_name, channel, outcome, n) VALUES(?,?,?,?,?,?,1) ON CONFLICT(base, day, caller, action_name, channel, outcome) DO UPDATE SET n=n+1")
    .bind(base, nowIso.slice(0, 10), caller, actionName, channel, outcome)
    .run();
  // A caller is news once it has made 3 calls: below that it's folded away like any small group.
  const c = await db.prepare("INSERT INTO site_callers(base, caller, first_seen, calls) VALUES(?,?,?,1) ON CONFLICT(base, caller) DO UPDATE SET calls=calls+1 RETURNING calls").bind(base, caller, nowIso).first();
  if (caller !== W3GENT_CALLER && Number(c?.calls) === DEMAND_MIN_GROUP) await recordSiteEvent(db, base, "new_caller", { caller }, caller, nowIso);
}

export async function dropOldCalls(db, nowIso) {
  const cut = dayOf(Date.parse(nowIso) - KEEP_DAYS * DAY_MS);
  await db.batch(["call_totals", "hook_drops"].map((t) => db.prepare(`DELETE FROM ${t} WHERE day < ?`).bind(cut)));
}

const label = (caller) => (caller === W3GENT_CALLER ? "W3GENT" : caller);

async function hookPart(db, base, today) {
  const k = await db.prepare("SELECT MAX(last_report_at) AS last FROM hook_keys WHERE base=?").bind(base).first();
  const d = await db.prepare("SELECT 1 AS x FROM hook_drops WHERE base=? AND day=?").bind(base, today).first();
  return { installed: Boolean(k?.last) || Boolean(await db.prepare("SELECT 1 AS x FROM call_totals WHERE base=? AND channel='hook' LIMIT 1").bind(base).first()), lastReportAt: k?.last ?? null, droppedToday: Boolean(d) };
}

async function callsPart(db, base, days, nowMs) {
  const from = dayOf(nowMs - (days - 1) * DAY_MS);
  const prevFrom = dayOf(nowMs - (2 * days - 1) * DAY_MS);
  const rows = (await db.prepare("SELECT day, caller, action_name, channel, outcome, n FROM call_totals WHERE base=? AND day>=?").bind(base, prevFrom).all()).results;
  // A call W3GENT made can be seen twice: by W3GENT and by the site's hook. Per day and action the
  // larger count is shown (the hook's, when it saw them all), so a part install, a lost report or a
  // forged one never erases what W3GENT itself counted. W3GENT's rows still say how each was made.
  const seen = new Map();
  for (const r of rows) {
    if (r.caller !== W3GENT_CALLER) continue;
    const k = r.day + " " + r.action_name;
    const t = seen.get(k) ?? { hook: 0, own: 0 };
    t[r.channel === "hook" ? "hook" : "own"] += Number(r.n);
    seen.set(k, t);
  }
  const counts = (r) => {
    if (r.caller !== W3GENT_CALLER) return true;
    const t = seen.get(r.day + " " + r.action_name);
    return (r.channel === "hook") === (t.hook >= t.own);
  };
  const all = rows.filter((r) => r.day >= from);
  const cur = all.filter(counts);
  const previousTotal = rows.filter((r) => r.day < from && counts(r)).reduce((a, r) => a + Number(r.n), 0);
  const byCaller = new Map();
  for (const r of all) {
    if (!byCaller.has(r.caller)) byCaller.set(r.caller, { caller: r.caller, label: label(r.caller), source: "w3gent", calls: 0, lastSeen: r.day, channels: { embed: 0, link: 0, alert: 0 }, byAction: new Map() });
    const c = byCaller.get(r.caller);
    const n = Number(r.n);
    const counted = counts(r) ? n : 0;
    c.calls += counted;
    if (r.channel === "hook") c.source = "hook";
    if (r.day > c.lastSeen) c.lastSeen = r.day;
    if (CHANNELS.includes(r.channel)) c.channels[r.channel] += n;
    if (!c.byAction.has(r.action_name)) c.byAction.set(r.action_name, { actionName: r.action_name, calls: 0, confirmed: 0, cancelled: 0, unknown: 0 });
    const a = c.byAction.get(r.action_name);
    a.calls += counted;
    if (["confirmed", "cancelled", "unknown"].includes(r.outcome)) a[r.outcome] += n;
  }
  // A caller with fewer than 3 calls in the period is folded into "Other sites" (it could name a person's site).
  const shown = [];
  const other = { calls: 0, callers: 0 };
  const folded = new Set();
  for (const c of byCaller.values()) {
    if (c.calls >= DEMAND_MIN_GROUP) {
      const { byAction, ...rest } = c;
      shown.push({ ...rest, actions: [...byAction.values()].sort((x, y) => y.calls - x.calls || x.actionName.localeCompare(y.actionName)) });
    } else {
      other.calls += c.calls;
      other.callers++;
      folded.add(c.caller);
    }
  }
  shown.sort((a, b) => b.calls - a.calls || a.caller.localeCompare(b.caller));
  const byDay = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayOf(nowMs - i * DAY_MS);
    const parts = new Map();
    for (const r of cur) {
      if (r.day !== day) continue;
      const k = folded.has(r.caller) ? "other" : r.caller;
      parts.set(k, (parts.get(k) ?? 0) + Number(r.n));
    }
    byDay.push({ day, parts: [...parts].map(([caller, n]) => ({ caller, n })) });
  }
  return { total: cur.reduce((a, r) => a + Number(r.n), 0), previousTotal, callers: shown, other, byDay, hook: await hookPart(db, base, dayOf(nowMs)) };
}

async function waitingPart(db, site, base, nowIso) {
  if (base !== site.origin) return { rootOnly: true, watching: null, joinedToday: null, items: [], hiddenItems: 0 };
  const d = await demandFor(db, site.origin, nowIso);
  // The big number counts people waiting on the items that are shown (each has 3 or more), once each.
  const shown = new Set(d.items.map((i) => i.actionName + "\u0000" + i.item));
  const rows = (await db.prepare("SELECT workspace_id, action_name, item_value, created_at FROM watches WHERE origin=? AND status='active'").bind(site.origin).all()).results;
  const first = new Map();
  for (const r of rows) if (shown.has(r.action_name + "\u0000" + r.item_value) && (!first.has(r.workspace_id) || r.created_at < first.get(r.workspace_id))) first.set(r.workspace_id, r.created_at);
  const today = nowIso.slice(0, 10);
  return { rootOnly: false, watching: floor(first.size), joinedToday: floor([...first.values()].filter((at) => String(at).slice(0, 10) === today).length), items: d.items, hiddenItems: d.hiddenItems };
}

async function alertsPart(db, site, base, nowMs) {
  if (base !== site.origin) return { alerts: null, receipts: null };
  const since = new Date(nowMs - 30 * DAY_MS).toISOString();
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS alerts, (SELECT COUNT(DISTINCT a.watch_event_id) FROM action_attempts a JOIN watch_events e2 ON e2.id=a.watch_event_id JOIN watches w2 ON w2.id=e2.watch_id WHERE w2.origin=? AND e2.created_at>=? AND a.status='confirmed') AS receipts " +
        "FROM watch_events e JOIN watches w ON w.id=e.watch_id WHERE w.origin=? AND e.created_at>=?",
    )
    .bind(site.origin, since, site.origin, since)
    .first();
  return { alerts: floor(Number(row.alerts)), receipts: floor(Number(row.receipts)) };
}

export async function siteEvents(db, base, limit = 20) {
  const rows = (await db.prepare("SELECT kind, detail, at FROM site_events WHERE base=? ORDER BY at DESC, rowid DESC LIMIT ?").bind(base, limit).all()).results;
  return rows.map((r) => ({ kind: r.kind, detail: JSON.parse(r.detail), at: r.at }));
}

// The one analytics answer for a site row (any workspace's: analytics are per site base).
export async function ownerAnalytics(db, site, { days = 7, nowIso, env = {}, withEvents = true }) {
  const base = baseOf(site.network_url);
  const nowMs = Date.parse(nowIso);
  const answer = {
    ok: true,
    base,
    days,
    countingSince: env.CALLS_COUNTING_SINCE || null,
    generatedAt: nowIso,
    waiting: await waitingPart(db, site, base, nowIso),
    calls: await callsPart(db, base, days, nowMs),
    alerts: await alertsPart(db, site, base, nowMs),
  };
  if (withEvents) answer.events = await siteEvents(db, base);
  return answer;
}

export async function analyticsRoute(db, ws, request, path, now, env = {}) {
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/analytics$/);
  if (!m || request.method !== "GET") return null;
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(m[1], ws.id).first();
  if (!site) return err("not_found", 404);
  const v = await db.prepare("SELECT status, base FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(site.id, ws.id).first();
  if (!(v && v.status === "verified" && v.base === baseOf(site.network_url))) return err("not_verified", 403);
  const asked = Number(new URL(request.url).searchParams.get("days"));
  const days = [1, 7, 30].includes(asked) ? asked : 7;
  return json(await ownerAnalytics(db, site, { days, nowIso: now, env }));
}
