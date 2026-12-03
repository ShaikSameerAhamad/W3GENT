// O3: the Export kit's server side. The kit itself is built in the owner's browser; the Worker keeps
// the call hook's report key (verified sites only) and which network file the last kit was made from.
import { json, err } from "./http.js";
import { base64url } from "./crypto.js";
import { bump } from "./stats.js";
import { hit, utcDay } from "./limits.js";
import { safeFetchText } from "./safe-fetch.js";
import { parseDeclaration } from "./declaration.js";
import { loopback } from "./capabilities.js";

const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
const newKey = () => "w3rk_" + base64url(crypto.getRandomValues(new Uint8Array(32)));

export const removeKit = (db, ws, siteId) => ["kits", "hook_keys"].map((t) => db.prepare(`DELETE FROM ${t} WHERE workspace_id=? AND site_id=?`).bind(ws.id, siteId));
export const forgetKits = (db, ws) => ["kits", "hook_keys"].map((t) => db.prepare(`DELETE FROM ${t} WHERE workspace_id=?`).bind(ws.id));

async function answer(db, ws, site, verified) {
  const kit = await db.prepare("SELECT network_hash, made_at FROM kits WHERE workspace_id=? AND site_id=?").bind(ws.id, site.id).first();
  const k = verified ? await db.prepare("SELECT report_key, last_report_at FROM hook_keys WHERE workspace_id=? AND site_id=? AND base=?").bind(ws.id, site.id, baseOf(site.network_url)).first() : null;
  return json({ ok: true, madeAt: kit?.made_at ?? null, changed: Boolean(kit && kit.network_hash !== site.network_hash), verified, key: k?.report_key ?? null, lastReportAt: k?.last_report_at ?? null });
}

const FEED_BYTES = 262144;
const FIELD = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// What a watch block could use: a key is a text field every item has with a different value; a safe
// field is a number every item has.
function feedFields(text) {
  let feed;
  try {
    feed = JSON.parse(text);
  } catch {
    return null;
  }
  const items = (Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : []).filter(isObj);
  if (!items.length) return null;
  const names = Object.keys(items[0]).filter((n) => FIELD.test(n));
  return {
    items: items.length,
    keys: names.filter((n) => items.every((it) => typeof it[n] === "string") && new Set(items.map((it) => it[n])).size === items.length),
    numericFields: names.filter((n) => items.every((it) => Number.isFinite(it[n]))),
  };
}

// The feed is read only from the site's own origin, through the safe fetch.
async function checkFeed(db, ws, site, body, now, env) {
  let url;
  try {
    url = new URL(String(body.url));
  } catch {
    url = null;
  }
  if (!url || url.origin !== site.origin || url.username || url.password || url.href.length > 2048) return json({ ok: false, reason: "off_origin" });
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `kitfeed:${day}`, ws.id, 20, day)).ok) return err("rate_limited", 429);
  const got = await safeFetchText(url.href, { maxBytes: FEED_BYTES, allowLoopback: loopback(env), headers: { origin: "https://w3gent.vercel.app", accept: "application/json" } });
  if (!got.ok) return json({ ok: false, reason: got.reason });
  const fields = feedFields(got.text);
  return json(fields ? { ok: true, ...fields } : { ok: false, reason: "not_a_feed" });
}

function validate(site, body, env) {
  const r = parseDeclaration(body.declaration, { allowLoopback: loopback(env) });
  if (!r.ok) return json({ ok: false, reason: r.reason });
  return json(r.declaration.provider.origin === site.origin ? { ok: true } : { ok: false, reason: "other_site" });
}

export async function kitRoute(db, ws, request, path, now, env = {}) {
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/kit(\/feed|\/validate)?$/);
  if (!m || !(request.method === "POST" || (request.method === "GET" && !m[2]))) return null;
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(m[1], ws.id).first();
  if (!site) return err("not_found", 404);
  if (m[2]) {
    const body = (await request.json().catch(() => null)) ?? {};
    return m[2] === "/feed" ? checkFeed(db, ws, site, body, now, env) : validate(site, body, env);
  }
  const base = baseOf(site.network_url);
  const v = await db.prepare("SELECT status, base FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(site.id, ws.id).first();
  const verified = Boolean(v && v.status === "verified" && v.base === base);
  if (request.method === "GET") return answer(db, ws, site, verified);
  const b = (await request.json().catch(() => null)) ?? {};
  await db
    .prepare("INSERT INTO kits(workspace_id, site_id, network_hash, made_at) VALUES(?,?,?,?) ON CONFLICT(workspace_id, site_id) DO UPDATE SET network_hash=excluded.network_hash, made_at=excluded.made_at")
    .bind(ws.id, site.id, site.network_hash, now)
    .run();
  if (verified) {
    // A key made for another base (the network moved) is replaced with it.
    const old = await db.prepare("SELECT base FROM hook_keys WHERE workspace_id=? AND site_id=?").bind(ws.id, site.id).first();
    if (!old || old.base !== base || b.replaceKey === true) {
      await db
        .prepare("INSERT OR REPLACE INTO hook_keys(workspace_id, site_id, base, report_key, created_at) VALUES(?,?,?,?,?)")
        .bind(ws.id, site.id, base, newKey(), now)
        .run();
    }
  }
  await bump(db, now, b.downloaded === true ? "kit_downloaded" : "kit_generated");
  return answer(db, ws, site, verified);
}
