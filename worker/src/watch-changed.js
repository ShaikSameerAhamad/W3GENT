// POST /public/changed: a provider tells W3GENT the moment its feed changed, so a watch alerts in
// seconds instead of at the next minute's check. The ping carries only the feed's address: W3GENT
// reads the provider's own feed, as it does every minute, so a ping can't fake an alert. Only feeds
// someone already watches are read, each at most once in a 10-second window; pings are capped per address.
// The every-minute check stays, so a provider that never pings loses nothing.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { loopback } from "./capabilities.js";
import { runWatches } from "./watch-run.js";

const MAX_BODY = 1024;
const MAX_URL = 300;
const limit = (env, name, fallback) => (env[name] !== undefined && env[name] !== "" && Number.isFinite(Number(env[name])) ? Number(env[name]) : fallback);

function feedOf(text, env) {
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    return null;
  }
  if (!b || typeof b !== "object" || Array.isArray(b) || Object.keys(b).length !== 1 || typeof b.feed !== "string" || b.feed.length > MAX_URL) return null;
  let u;
  try {
    u = new URL(b.feed);
  } catch {
    return null;
  }
  return u.protocol === "https:" || (u.protocol === "http:" && loopback(env)) ? b.feed : null;
}

export async function changedRoute(db, request, env, now, { fetchImpl, waitUntil } = {}) {
  const text = await request.text().catch(() => "");
  const feed = text.length <= MAX_BODY ? feedOf(text, env) : null;
  if (!feed) return err("invalid_ping", 400);
  const day = utcDay(Date.parse(now));
  const ip = request.headers.get("x-client-ip") || "unknown";
  if (!(await hit(db, `chgip:${day}`, ip, limit(env, "CHANGE_PINGS_IP_DAY", 2000), day)).ok) return err("rate_limited", 429);
  const watched = await db.prepare("SELECT 1 AS y FROM watches WHERE status='active' AND feed_url=? LIMIT 1").bind(feed).first();
  if (!watched) return json({ ok: true, checked: 0, events: 0, pushed: 0 });
  // One read per feed in each 10-second window; a later change is read by the next ping or minute.
  const windowS = limit(env, "CHANGE_WINDOW_S", 10);
  if (!(await hit(db, `chgfeed:${Math.floor(Date.parse(now) / (windowS * 1000))}`, feed, 1, day)).ok) return json({ ok: true, checked: 0, events: 0, pushed: 0 });
  const run = runWatches(db, env, now, { feed, ...(fetchImpl ? { fetchImpl } : {}) });
  // Answered at once; the read, the alert and its notification finish in the background. A caller
  // that hangs up (a shop's own time limit) would otherwise stop the work before the notification.
  if (waitUntil) {
    waitUntil(run.catch((e) => console.error("change ping:", String(e?.message || e).slice(0, 200))));
    return json({ ok: true, accepted: true }, 202);
  }
  const r = await run;
  return json({ ok: true, checked: r.checked, events: r.events, pushed: r.pushed });
}
