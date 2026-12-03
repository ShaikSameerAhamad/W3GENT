// O3: POST /public/calls, the call hook's batched reports (owner design 10.5). The key is public, so
// a report is only as true as the site's own browsers: it is accepted from the key's own origin
// alone, clamped, capped per site and across all sites, and labelled "hook" wherever it is shown.
// Nothing about a call's arguments or results arrives or is kept.
import { err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { recordSiteEvent, W3GENT_CALLER } from "./calls.js";
import { DEMAND_MIN_GROUP } from "./demand.js";
import { bump } from "./stats.js";

const MAX_BODY = 16384;
const MAX_ENTRIES = 50;
const MAX_N = 100;
const NEWS_PER_REPORT = 5;
const KEY = /^w3rk_[A-Za-z0-9_-]{43}$/;
const ACTION = /^[a-z][a-z0-9_]{0,63}$/;
const OUTCOMES = ["ok", "refused", "error"];
const limit = (env, name, fallback) => (env[name] !== undefined && env[name] !== "" && Number.isFinite(Number(env[name])) ? Number(env[name]) : fallback);

const hostOf = (v) => {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" && u.host.length <= 200 ? u.host : null;
  } catch {
    return null;
  }
};

// One total per (caller, action, outcome); junk entries are skipped.
function totalsOf(calls) {
  const out = new Map();
  for (const c of calls) {
    const caller = c && hostOf(c.caller);
    if (!caller || typeof c.action !== "string" || !ACTION.test(c.action) || !OUTCOMES.includes(c.outcome) || !Number.isInteger(c.n) || c.n < 1) continue;
    const k = caller + " " + c.action + " " + c.outcome;
    const t = out.get(k) ?? { caller, action: c.action, outcome: c.outcome, n: 0 };
    t.n = Math.min(MAX_N, t.n + Math.min(MAX_N, c.n));
    out.set(k, t);
  }
  return [...out.values()];
}

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// Multi-row statements: the free plan allows about 50 queries an invocation, and D1 100 parameters.
async function store(db, base, totals, now) {
  const day = now.slice(0, 10);
  const statements = chunks(totals, 16).map((part) =>
    db
      .prepare(`INSERT INTO call_totals(base, day, caller, action_name, channel, outcome, n) VALUES ${part.map(() => "(?,?,?,?,'hook',?,?)").join(",")} ON CONFLICT(base, day, caller, action_name, channel, outcome) DO UPDATE SET n=n+excluded.n`)
      .bind(...part.flatMap((t) => [base, day, t.caller, t.action, t.outcome, t.n])),
  );
  await db.batch(statements);
  const added = new Map();
  for (const t of totals) added.set(t.caller, (added.get(t.caller) ?? 0) + t.n);
  const news = [];
  for (const part of chunks([...added], 20)) {
    const rows = await db
      .prepare(`INSERT INTO site_callers(base, caller, first_seen, calls) VALUES ${part.map(() => "(?,?,?,?)").join(",")} ON CONFLICT(base, caller) DO UPDATE SET calls=calls+excluded.calls RETURNING caller, calls`)
      .bind(...part.flatMap(([caller, n]) => [base, caller, now, n]))
      .all();
    // A caller is news when this report takes it to 3 calls or more. W3GENT is never news.
    for (const r of rows.results) if (r.caller !== W3GENT_CALLER && Number(r.calls) >= DEMAND_MIN_GROUP && Number(r.calls) - added.get(r.caller) < DEMAND_MIN_GROUP) news.push(r.caller);
  }
  for (const caller of news.slice(0, NEWS_PER_REPORT)) await recordSiteEvent(db, base, "new_caller", { caller }, caller, now);
}

export async function hookReportRoute(db, request, env, now) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return err("invalid_report", 400);
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    return err("invalid_report", 400);
  }
  if (!b || !Array.isArray(b.calls) || b.calls.length > MAX_ENTRIES) return err("invalid_report", 400);
  const key = typeof b.key === "string" && KEY.test(b.key) ? await db.prepare("SELECT workspace_id, site_id, base, first_report_at FROM hook_keys WHERE report_key=?").bind(b.key).first() : null;
  if (!key || request.headers.get("origin") !== new URL(key.base).origin) return err("unknown_key", 403);
  const done = new Response(null, { status: 204 });
  if (await db.prepare("SELECT 1 AS x FROM hook_pauses WHERE base=?").bind(key.base).first()) return done;
  const totals = totalsOf(b.calls);
  if (!totals.length) return done;
  const day = utcDay(Date.parse(now));
  const dropped = async () => {
    await db.prepare("INSERT OR IGNORE INTO hook_drops(base, day) VALUES(?,?)").bind(key.base, day).run();
    return done;
  };
  if (!(await hit(db, `hookbatch:${day}`, key.base, limit(env, "HOOK_BATCHES_DAY", 500), day)).ok) return dropped();
  // Each total writes two rows (the day's total and the caller's count). A site has its own daily
  // share, checked first, so one site can't use up the rows every other site's hook needs.
  const mine = await db
    .prepare("INSERT INTO rate_limits(bucket,key,count,day) VALUES(?,?,?,?) ON CONFLICT(bucket,key) DO UPDATE SET count=count+excluded.count RETURNING count")
    .bind(`hooksite:${day}`, key.base, totals.length * 2, day)
    .first();
  if (Number(mine.count) > limit(env, "HOOK_ROWS_SITE_DAY", 2000)) return dropped();
  const rows = await db
    .prepare("INSERT INTO rate_limits(bucket,key,count,day) VALUES(?,'all',?,?) ON CONFLICT(bucket,key) DO UPDATE SET count=count+excluded.count RETURNING count")
    .bind(`hookrows:${day}`, totals.length * 2, day)
    .first();
  if (Number(rows.count) > limit(env, "HOOK_ROWS_DAY", 20000)) return dropped();
  await store(db, key.base, totals, now);
  // "Sites whose hook reported for the first time": counted once per base, whoever's key it was.
  const seen = key.first_report_at || (await db.prepare("SELECT 1 AS x FROM hook_keys WHERE base=? AND first_report_at IS NOT NULL").bind(key.base).first());
  await db.prepare("UPDATE hook_keys SET first_report_at=COALESCE(first_report_at, ?), last_report_at=? WHERE workspace_id=? AND site_id=?").bind(now, now, key.workspace_id, key.site_id).run();
  if (!seen) await bump(db, now, "hook_first_report");
  return done;
}
