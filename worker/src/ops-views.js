// The ops console's read-only views (design 7.15): growth from product_stats, system health and
// abuse counts. Only counts, public addresses and ids appear here: never a secret, a token, a push
// endpoint, share arguments, attempt summaries or anything a person typed.
import { readStats, median } from "./stats.js";

const DAY_MS = 86400000;
const h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const num = (n) => Number(n).toLocaleString("en-US");
const ago = (iso, nowMs) => {
  if (!iso) return "never";
  const s = Math.max(0, (nowMs - Date.parse(iso)) / 1000);
  return s < 120 ? `${Math.round(s)} s ago` : s < 7200 ? `${Math.round(s / 60)} min ago` : s < 172800 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
};
// Each rate-limit bucket prefix with its Worker var and default (the limits the routes apply).
const LIMITS = {
  wsnew: ["WS_NEW_IP_DAY", 50],
  ip10m: ["LLM_IP_10MIN", 40],
  ipday: ["LLM_IP_DAY", 300],
  siteday: ["LLM_SITE_DAY", 3000],
  ipwatchable: ["IP_WATCHABLE_READS_DAY", 300],
  ipcheck: ["IP_WATCHABLE_CHECKS_DAY", 60],
  ipdashboard: ["IP_DASHBOARD_READS_DAY", 600],
  ipdemand: ["IP_DEMAND_READS_DAY", 300],
  demandkey: ["DEMAND_READS_DAY", 500],
  wdraft: ["WS_WATCH_DRAFTS_DAY", 100],
  wwatch: ["WS_WATCH_WRITES_DAY", 50],
  wsharecap: ["WS_SHARE_WRITES_DAY", 50],
  wshare: ["WS_SHARE_CONTROLS_DAY", 200],
  wattempt: ["WS_ATTEMPTS_DAY", 200],
  wrcheck: ["WS_RECEIPT_CHECKS_DAY", 100],
  wfcheck: ["WS_FILE_CHECKS_DAY", 100],
  wverify: ["WS_VERIFY_CHECKS_DAY", 50],
  wlisting: ["WS_LISTING_WRITES_DAY", 20],
  wpush: ["WS_PUSH_WRITES_DAY", 20],
  wsites: ["WS_SITE_WRITES_DAY", 100],
  wtests: ["WS_TEST_WRITES_DAY", 300],
  wconnections: ["WS_CONNECTION_WRITES_DAY", 200],
  wcompare: ["WS_COMPARE_RUNS_DAY", 30],
  wcapread: ["WS_CAPABILITY_READS_DAY", 100],
  wpkg: ["WS_PACKAGE_CHECKS_DAY", 30],
  embedload: ["EMBED_LOADS_TOKEN_DAY", 5000],
  embedev: ["EMBED_EVENTS_IP_DAY", 100],
  embedcall: ["EMBED_CALLS_SHARE_DAY", 200],
  basecall: ["CALLS_BASE_DAY", 2000],
};
const limitFor = (prefix, env) => {
  const [name, fallback] = LIMITS[prefix] ?? [null, Infinity];
  const v = Number(env?.[name]);
  return name && Number.isFinite(v) && env[name] !== "" ? v : fallback;
};

async function d1Writes(env, day) {
  if (!env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID) return { text: "Set CF_ANALYTICS_TOKEN to see D1 writes" };
  try {
    const query = "query($accountTag:String!,$date:Date!){viewer{accounts(filter:{accountTag:$accountTag}){d1AnalyticsAdaptiveGroups(limit:100,filter:{date:$date}){sum{rowsWritten}}}}}";
    const r = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { authorization: "Bearer " + env.CF_ANALYTICS_TOKEN, "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { accountTag: env.CF_ACCOUNT_ID, date: day } }),
      signal: AbortSignal.timeout(5000),
    });
    const groups = (await r.json())?.data?.viewer?.accounts?.[0]?.d1AnalyticsAdaptiveGroups;
    if (!Array.isArray(groups)) throw new Error("no data");
    const rows = groups.reduce((a, g) => a + Number(g?.sum?.rowsWritten ?? 0), 0);
    return { text: `${num(rows)} of 100,000 rows written today`, warn: rows > 80000 };
  } catch {
    return { text: "Couldn't read D1 analytics right now" };
  }
}

const table = (head, rows, empty) =>
  `<table><thead><tr>${head.map((x) => `<th>${h(x)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.join("") : `<tr><td colspan="${head.length}">${h(empty)}</td></tr>`}</tbody></table>`;
const tr = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
const form = (action, fields, label) => `<form method="post" action="${action}">${fields}<button type="submit">${h(label)}</button></form>`;

export async function renderConsole(db, env, { nowMs = Date.now(), email = "", done = "" } = {}) {
  const today = dayOf(nowMs);
  const since30 = dayOf(nowMs - 29 * DAY_MS);
  const since7 = dayOf(nowMs - 6 * DAY_MS);
  // Growth.
  const stats = await readStats(db, since30);
  const metrics = new Map();
  for (const s of stats) {
    if (!metrics.has(s.metric)) metrics.set(s.metric, { today: 0, d7: 0, d30: 0 });
    const m = metrics.get(s.metric);
    m.d30 += s.value;
    if (s.day >= since7) m.d7 += s.value;
    if (s.day === today) m.today += s.value;
  }
  const growth = [...metrics].sort((a, b) => a[0].localeCompare(b[0])).map(([k, m]) => tr([h(k), num(m.today), num(m.d7), num(m.d30)]));
  const firstNumber = await median(db, "first_number_ms", since30);
  growth.push(tr(["first_number_ms (median, 30 days)", h(firstNumber ?? "—"), "", ""]));
  // System health.
  const state = async (key) => {
    const r = await db.prepare("SELECT value FROM ops_state WHERE key=?").bind(key).first();
    try {
      return r ? JSON.parse(r.value) : null;
    } catch {
      return null;
    }
  };
  const watch = await state("watch_run");
  const owner = await state("owner_pass");
  const queue = await db.prepare("SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM watch_events WHERE pushed_at IS NULL").first();
  const listings = await db.prepare("SELECT COUNT(*) AS n FROM listings WHERE checked_at>=?").bind(today).first();
  const verified = await db
    .prepare("SELECT COUNT(DISTINCT s.network_url) AS n, MIN(s.files_checked_at) AS oldest FROM sites s JOIN site_verifications v ON v.site_id=s.id AND v.workspace_id=s.workspace_id AND v.status='verified'")
    .first();
  const verifiedToday = await db.prepare("SELECT COUNT(DISTINCT s.network_url) AS n FROM sites s JOIN site_verifications v ON v.site_id=s.id AND v.workspace_id=s.workspace_id AND v.status='verified' WHERE s.files_checked_at>=?").bind(today).first();
  const writes = await d1Writes(env, today);
  // W3GENT Events: counts only (never an address, secret or token).
  const nowIso = new Date(nowMs).toISOString();
  const ev = await db
    .prepare(
      "SELECT (SELECT COUNT(*) FROM event_feeds WHERE ended_at IS NULL AND listen_until>?) AS feeds, (SELECT COUNT(*) FROM feed_events WHERE created_at>=?) AS events, " +
        "(SELECT COUNT(*) FROM event_subscriptions WHERE ended_reason IS NULL AND expires_at>?) AS subs, (SELECT COUNT(*) FROM webhook_deliveries WHERE done_at IS NULL) AS waiting, " +
        "(SELECT COUNT(*) FROM webhook_deliveries WHERE done_at IS NULL AND attempts>0) AS retrying, (SELECT COUNT(*) FROM event_credentials WHERE kind='key' AND revoked_at IS NULL) AS keys, " +
        "(SELECT COUNT(*) FROM event_credentials WHERE kind='oauth' AND revoked_at IS NULL) AS apps",
    )
    .bind(nowIso, today, nowIso)
    .first();
  const health = [
    tr(["Every-minute pass", h(watch ? `${ago(watch.at, nowMs)} · ${watch.checked} checked, ${watch.events} alerts, ${watch.pushed} pushed${watch.stoppedAt ? " · stopped: " + watch.stoppedAt : ""}` : "no run recorded yet")]),
    tr(["Owner pass (hourly, :47)", h(owner ? `${ago(owner.at, nowMs)} · ${owner.rechecked} sites rechecked, ${owner.events} events, ${owner.pushed} owner pushes` : "no run recorded yet")]),
    tr(["Push queue", h(`${num(queue.n)} waiting${queue.n ? ", oldest " + ago(queue.oldest, nowMs) : ""}`)]),
    tr(["Rechecks today", h(`${num(listings.n)} listings · ${num(verifiedToday.n)} of ${num(verified.n)} verified sites · oldest verified check ${ago(verified.oldest, nowMs)}`)]),
    tr(["Events", h(`${num(ev.feeds)} feeds listened to · ${num(ev.events)} events today · ${num(ev.subs)} webhooks · ${num(ev.waiting)} deliveries waiting (${num(ev.retrying)} retrying) · ${num(ev.keys)} keys · ${num(ev.apps)} apps`)]),
    tr(["D1 writes", `${writes.warn ? "<strong>" : ""}${h(writes.text)}${writes.warn ? "</strong>" : ""}`]),
  ];
  // Abuse: today's rate-limit rows over their limit.
  const limited = (await db.prepare("SELECT bucket, key, count FROM rate_limits WHERE day=? ORDER BY count DESC LIMIT 500").bind(today).all()).results
    .map((r) => ({ prefix: String(r.bucket).split(":")[0], key: String(r.key).slice(0, 12), count: Number(r.count) }))
    .filter((r) => r.count > limitFor(r.prefix, env))
    .slice(0, 10)
    .map((r) => tr([h(r.prefix), `<code>${h(r.key)}</code>`, num(r.count), num(limitFor(r.prefix, env))]));
  const drops = (await db.prepare("SELECT base, day FROM hook_drops ORDER BY day DESC, base LIMIT 20").all()).results.map((d) => tr([h(d.base), h(d.day)]));
  // What the actions act on: public listings and dashboards (by public address only).
  const listed = (await db.prepare("SELECT id, name, base, status FROM listings ORDER BY created_at DESC LIMIT 50").all()).results.map((l) =>
    tr([h(l.name), h(l.base), h(l.status), l.status === "hidden" ? "" : form("/actions/hide-listing", `<input type="hidden" name="listingId" value="${h(l.id)}">`, "Hide")]),
  );
  const dashboards = (await db.prepare("SELECT DISTINCT s.origin FROM dashboard_tokens d JOIN sites s ON s.id=d.site_id AND s.workspace_id=d.workspace_id ORDER BY s.origin LIMIT 50").all()).results.map((d) =>
    tr([h(d.origin), form("/actions/revoke-dashboard", `<input type="hidden" name="origin" value="${h(d.origin)}">`, "Revoke")]),
  );
  const pauses = (await db.prepare("SELECT base, at FROM hook_pauses ORDER BY at DESC LIMIT 50").all()).results.map((p) => tr([h(p.base), h(p.at)]));
  const recent = (await db.prepare("SELECT at, actor, action, target FROM ops_actions ORDER BY at DESC, rowid DESC LIMIT 20").all()).results.map((a) => tr([h(a.at), h(a.actor), h(a.action), h(a.target)]));

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>W3GENT ops</title><style>
body{margin:0;background:#050608;color:#f4efe6;font:14px/1.5 Inter,system-ui,sans-serif}main{max-width:1100px;margin:0 auto;padding:24px;display:grid;gap:16px}
h1{font-size:20px;margin:0}h2{font-size:15px;margin:0 0 10px}section{background:linear-gradient(180deg,#14171d,#101318);border:1px solid rgba(255,255,255,.06);border-radius:18px;padding:18px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px 8px;border-top:1px solid rgba(255,255,255,.06);vertical-align:middle}th{color:#7d838d;font-weight:500;border-top:0}
code{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:12px}p{color:#9aa0aa;margin:0}form{display:inline-flex;gap:8px;margin:0}input{background:#0b0d11;border:1px solid rgba(255,255,255,.1);border-radius:9px;color:#f4efe6;padding:6px 9px;font:inherit}
button{background:#171a20;color:#f4efe6;border:1px solid rgba(255,255,255,.1);border-radius:9px;padding:6px 11px;font:inherit;cursor:pointer}button:hover{border-color:#e8592c}.done{color:#47c98e}.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(320px,1fr))}
</style></head><body><main>
<header><h1>W3GENT ops</h1><p>Signed in through Cloudflare Access as ${h(email)}. Read-only views; every action is recorded.</p>${done ? `<p class="done" role="status">${h(done)}</p>` : ""}</header>
<section><h2>Growth</h2>${table(["Metric", "Today", "7 days", "30 days"], growth, "No measurements yet.")}</section>
<section><h2>System health</h2>${table(["", ""], health, "")}</section>
<section><h2>Abuse</h2>${table(["Limit", "Key", "Count", "Limit"], limited, "No limit was exceeded today.")}<h2>Dropped hook reports</h2>${table(["Base", "Day"], drops, "No hook reports were dropped.")}</section>
<div class="grid">
<section><h2>Listings</h2>${table(["Name", "Base", "Status", ""], listed, "No listings.")}</section>
<section><h2>Public dashboards</h2>${table(["Site", ""], dashboards, "No public dashboards.")}</section>
</div>
<div class="grid">
<section><h2>Pause a site's call hook</h2>${form("/actions/pause-hook", '<input name="base" placeholder="https://site.example" required>', "Pause hook")}${table(["Base", "Paused at"], pauses, "No hooks paused.")}</section>
<section><h2>Revoke a share</h2>${form("/actions/revoke-share", '<input name="shareId" placeholder="shr_…" pattern="shr_[0-9a-f]{12}" required>', "Revoke share")}</section>
</div>
<section><h2>Recent actions</h2>${table(["When", "Who", "Action", "Target"], recent, "None yet.")}</section>
</main></body></html>`;
}
