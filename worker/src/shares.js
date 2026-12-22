// Shares: a public link (and embed) for one capability. The provider's declaration is re-read
// whenever a share is made and whenever its embed loads; the share's owner, or the site's
// verified owner, can pause or revoke it. The token identifies a public share, not a credential.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { base64url, hashId } from "./crypto.js";
import { exactOrigin, fetchDeclaration, reuseFor, frameAncestorsFor } from "./declaration.js";
import { loopback } from "./capabilities.js";
import { countCall, W3GENT_CALLER } from "./calls.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
// requested_from is set only by the embed, from the host it observed; it is never preset.
const SENSITIVE_ARG = /key|token|secret|password|auth|cookie|email|phone|proof|name|requested_from/i;
// A write needs a declared write; a read needs read reuse (fail closed on anything else).
export const reusableAs = (effect, allowed) => (effect === "read" ? allowed.reuse !== "none" : allowed.reuse === "write");
const REFERENCE = /^[A-Za-z0-9_-]{1,64}$/;
const ATTEMPT_STATUSES = ["confirmed", "cancelled", "failed", "unknown"];
const limit = (env, name, fallback) => Number(env?.[name] || fallback);
const EVIDENCE_KEYS = ["value", "revision", "sourceTime", "declarationHash"];
const evidenceValue = (v) => v === null || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= 100);
const validEvidence = (e) => isObj(e) && Object.keys(e).length === EVIDENCE_KEYS.length && EVIDENCE_KEYS.every((k) => Object.hasOwn(e, k) && evidenceValue(e[k]));

// A provider's receipt check link is kept only on the attempt's own origin, over HTTPS (or loopback
// HTTP in tests), with no credentials or fragment; anything else is dropped and the receipt kept.
export function keepVerifyUrl(raw, origin, env) {
  if (typeof raw !== "string" || raw.length > 500) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const loopbackOk = env?.VERIFY_ALLOW_LOOPBACK === "1" && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  if (!(u.protocol === "https:" || loopbackOk) || u.username || u.password || u.hash || raw.includes("#")) return null;
  return u.origin === origin ? u.href : null;
}

export const toShare = (r, { withToken = true } = {}) => ({
  id: r.id,
  ...(withToken ? { token: r.token } : {}),
  capabilityId: r.capability_id,
  actionName: r.action_name,
  effect: r.effect,
  provider: { name: r.provider_name, origin: r.origin, networkUrl: r.network_url },
  embedOrigins: JSON.parse(r.embed_origins),
  args: JSON.parse(r.args),
  status: r.status,
  pausedBy: r.paused_by,
  createdAt: r.created_at,
  revokedAt: r.revoked_at,
  counts: { opened: Number(r.opened), writeOpened: Number(r.write_opened), confirmed: Number(r.confirmed), cancelled: Number(r.cancelled), unknown: Number(r.unknown) },
});

export function parseOrigins(v, env) {
  if (v === "*") return "*";
  if (!Array.isArray(v) || v.length > 20) return null;
  const out = [];
  for (const o of v) {
    if (!exactOrigin(o, { allowLoopback: loopback(env) })) return null;
    if (!out.includes(o)) out.push(o);
  }
  return out;
}

export function parseArgs(v) {
  if (!isObj(v)) return null;
  const text = JSON.stringify(v);
  if (new TextEncoder().encode(text).length > 1024) return null;
  for (const [k, x] of Object.entries(v)) {
    if (SENSITIVE_ARG.test(k)) return null;
    if (!(x === null || ["string", "number", "boolean"].includes(typeof x))) return null;
  }
  return text;
}

async function create(db, ws, capId, request, now, env) {
  const cap = await db.prepare("SELECT * FROM capabilities WHERE id=? AND workspace_id=?").bind(capId, ws.id).first();
  if (!cap) return err("capability_not_found", 404);
  const b = await request.json().catch(() => null);
  const origins = isObj(b) ? parseOrigins(b.embedOrigins, env) : null;
  const args = isObj(b) ? parseArgs(b.args) : null;
  if (origins === null || args === null) return err("invalid_share", 400);
  const made = await makeShare(db, ws, cap, { origins, args }, now, env);
  return made.error ? err(made.error, made.status) : json({ ok: true, share: toShare(made.row) });
}

// One share of one capability, after the provider's file is re-read: { row } or { error, status }.
// `args` is the checked JSON text from parseArgs; `fetched` may be passed when already read.
export async function makeShare(db, ws, cap, { origins, args, fetched: given = null }, now, env) {
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wsharecap:${day}`, ws.id, limit(env, "WS_SHARE_WRITES_DAY", 50), day)).ok) return { error: "rate_limited", status: 429 };
  const open = await db.prepare("SELECT COUNT(*) AS n FROM shares WHERE workspace_id=? AND status!='revoked'").bind(ws.id).first();
  if (Number(open.n) >= limit(env, "WS_MAX_SHARES", 100)) return { error: "too_many_shares", status: 409 };
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(cap.site_id, ws.id).first();
  if (!site) return { error: "capability_not_found", status: 404 };
  // Re-read now: what the provider allowed when the capability was read may have changed.
  const fetched = given ?? (await fetchDeclaration(site.origin, { allowLoopback: loopback(env) }));
  const allowed = reuseFor({ actionName: cap.action_name, effect: cap.effect }, fetched, site.network_url);
  if (!reusableAs(cap.effect, allowed)) return { error: "reuse_not_allowed", status: 409 };
  // What the embed shows as the provider's words comes from the provider's own file, never from
  // the browser that posted the catalog: its declared name and description, else the network name.
  const declared = allowed.basis === "declared" ? fetched.declaration : null;
  const providerName = declared ? declared.provider.name : site.network_name;
  const description = declared?.capabilities[cap.action_name]?.description ?? "";
  const write = cap.effect !== "read";
  if (origins === "*") {
    if (write || allowed.embedOrigins !== "*") return { error: "origin_not_allowed", status: 422 };
  } else {
    if (write && !origins.length) return { error: "origin_not_allowed", status: 422 };
    if (allowed.embedOrigins !== "*" && !origins.every((o) => allowed.embedOrigins.includes(o))) return { error: "origin_not_allowed", status: 422 };
  }
  const id = "shr_" + hex(6);
  await db
    .prepare(
      "INSERT INTO shares(id, token, workspace_id, capability_id, site_id, site_base, network_url, origin, provider_name, action_name, description, effect, input_schema, bridge_url, embed_origins, args, status, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(id, base64url(crypto.getRandomValues(new Uint8Array(32))), ws.id, cap.id, site.id, baseOf(site.network_url), site.network_url, site.origin, providerName, cap.action_name, description, cap.effect, cap.input_schema, cap.bridge_url, JSON.stringify(origins), args, "active", now)
    .run();
  await recordActivity(db, ws.id, "share.published", { action: cap.action_name, origin: site.origin, effect: cap.effect }, now);
  return { row: await db.prepare("SELECT * FROM shares WHERE id=?").bind(id).first() };
}

async function verifiedFor(db, ws, base) {
  const v = await db.prepare("SELECT 1 AS ok FROM site_verifications WHERE workspace_id=? AND base=? AND status='verified' LIMIT 1").bind(ws.id, base).first();
  return Boolean(v);
}

async function act(db, ws, shareId, verb, now, env) {
  const row = await db.prepare("SELECT * FROM shares WHERE id=?").bind(shareId).first();
  if (!row) return err("share_not_found", 404);
  const owner = row.workspace_id === ws.id;
  const siteOwner = await verifiedFor(db, ws, row.site_base);
  if (!owner && !siteOwner) return err("not_share_owner", 403);
  if (row.status === "revoked") return err("share_revoked", 409);
  const changes = verb === "revoke" || (verb === "pause" && row.status === "active") || (verb === "resume" && row.status === "paused");
  // A control that changes nothing records nothing; one that does counts against a daily allowance.
  if (!changes) return json({ ok: true, share: toShare(row, { withToken: owner }) });
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wshare:${day}`, ws.id, limit(env, "WS_SHARE_CONTROLS_DAY", 200), day)).ok) return err("rate_limited", 429);
  if (verb === "pause" && row.status === "active") {
    await db.prepare("UPDATE shares SET status='paused', paused_by=? WHERE id=?").bind(owner ? "owner" : "site_owner", shareId).run();
  } else if (verb === "resume" && row.status === "paused") {
    // A pause is lifted only by the party that made it: the site owner's by the site owner,
    // the share owner's by the share owner (verification adds the power to stop, not to restart).
    if (row.paused_by === "site_owner" && !siteOwner) return err("not_share_owner", 403);
    if (row.paused_by === "owner" && !owner) return err("not_share_owner", 403);
    await db.prepare("UPDATE shares SET status='active', paused_by=NULL WHERE id=?").bind(shareId).run();
  } else if (verb === "revoke") {
    await db.prepare("UPDATE shares SET status='revoked', revoked_at=? WHERE id=?").bind(now, shareId).run();
  }
  const kind = { pause: "share.paused", resume: "share.resumed", revoke: "share.revoked" }[verb];
  await recordActivity(db, ws.id, kind, { action: row.action_name, origin: row.origin, by: owner ? "owner" : "site_owner" }, now);
  return json({ ok: true, share: toShare(await db.prepare("SELECT * FROM shares WHERE id=?").bind(shareId).first(), { withToken: owner }) });
}

async function siteShares(db, ws, siteId) {
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return err("not_found", 404);
  const base = baseOf(site.network_url);
  const v = await db.prepare("SELECT status, base FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!v || v.status !== "verified" || v.base !== base) return err("not_verified", 403);
  const rows = await db.prepare("SELECT * FROM shares WHERE site_base=? ORDER BY created_at DESC LIMIT 200").bind(base).all();
  return json({ ok: true, shares: rows.results.map((r) => toShare(r, { withToken: false })) });
}

const PARTNERS = new Set(["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"]);

async function chatAttempt(db, ws, b, now, env) {
  let origin = null;
  try {
    const u = new URL(b.origin);
    if (u.origin === b.origin && /^https?:$/.test(u.protocol)) origin = u.origin;
  } catch {}
  const verifyUrl = origin ? keepVerifyUrl(b.verifyUrl, origin, env) : null;
  const valid =
    verifyUrl && b.status === "confirmed" && typeof b.action === "string" && /^[A-Za-z][\w-]{0,79}$/.test(b.action) &&
    typeof b.providerReference === "string" && REFERENCE.test(b.providerReference) &&
    (b.summary === undefined || (typeof b.summary === "string" && b.summary.length <= 200));
  if (!valid) return err("invalid_attempt", 400);
  // Only a shop this workspace added, or one of W3GENT's two built-in partners.
  if (!PARTNERS.has(origin) && !(await db.prepare("SELECT 1 AS x FROM sites WHERE workspace_id=? AND origin=? LIMIT 1").bind(ws.id, origin).first())) return err("unknown_site", 403);
  const prior = await db.prepare("SELECT 1 AS x FROM action_attempts WHERE workspace_id=? AND origin=? AND provider_reference=? LIMIT 1").bind(ws.id, origin, b.providerReference).first();
  if (prior) return err("already_attempted", 409);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wattempt:${day}`, ws.id, limit(env, "WS_ATTEMPTS_DAY", 200), day)).ok) return err("rate_limited", 429);
  const id = "att_" + hex(6);
  await db
    .prepare("INSERT INTO action_attempts(id, workspace_id, share_id, watch_event_id, origin, action_name, status, provider_reference, summary, created_at, verify_url) VALUES(?,?,NULL,NULL,?,?,'confirmed',?,?,?,?)")
    .bind(id, ws.id, origin, b.action, b.providerReference, b.summary ?? null, now, verifyUrl)
    .run();
  await recordActivity(db, ws.id, "action.attempt", { action: b.action, origin, status: "confirmed", via: "chat", reference: b.providerReference }, now);
  return json({ ok: true, attempt: { id, origin, status: "confirmed", providerReference: b.providerReference } });
}

async function attempt(db, ws, request, now, env) {
  const b = await request.json().catch(() => null);
  // An outcome comes from a share (embed or full-page) or from a watch alert of this workspace: exactly one.
  const fromShare = isObj(b) && b.shareToken !== undefined;
  const fromWatch = isObj(b) && b.watchEventId !== undefined;
  // A booking made in W3GENT's own chat: kept only with the shop's own check link, which proves it later.
  if (isObj(b) && b.chat === true) return chatAttempt(db, ws, b, now, env);
  const valid =
    isObj(b) &&
    fromShare !== fromWatch &&
    (fromShare ? typeof b.shareToken === "string" && TOKEN.test(b.shareToken) : typeof b.watchEventId === "string" && /^wev_[0-9a-f]{12}$/.test(b.watchEventId)) &&
    ATTEMPT_STATUSES.includes(b.status) &&
    (b.providerReference === undefined || (typeof b.providerReference === "string" && REFERENCE.test(b.providerReference))) &&
    (b.summary === undefined || (typeof b.summary === "string" && b.summary.length <= 200)) &&
    // Evidence is what the visitor's browser saw on an alert when they confirmed (design 7.15).
    (b.evidence === undefined || (fromWatch && validEvidence(b.evidence)));
  let share = null;
  let event = null;
  if (valid && fromShare) share = await db.prepare("SELECT id, origin, action_name FROM shares WHERE token=?").bind(b.shareToken).first();
  if (valid && fromWatch)
    event = await db
      .prepare("SELECT e.id, w.origin, w.followup_action AS action_name FROM watch_events e JOIN watches w ON w.id=e.watch_id WHERE e.id=? AND e.workspace_id=? AND w.workspace_id=?")
      .bind(b.watchEventId, ws.id, ws.id)
      .first();
  const source = share ?? (event?.action_name ? event : null);
  if (!source) return err("invalid_attempt", 400);
  // An alert whose action was confirmed, or whose outcome is unknown, is never offered again.
  if (event) {
    const prior = await db.prepare("SELECT 1 AS x FROM action_attempts WHERE watch_event_id=? AND workspace_id=? AND status IN ('confirmed','unknown') LIMIT 1").bind(event.id, ws.id).first();
    if (prior) return err("already_attempted", 409);
  }
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wattempt:${day}`, ws.id, limit(env, "WS_ATTEMPTS_DAY", 200), day)).ok) return err("rate_limited", 429);
  const id = "att_" + hex(6);
  await db
    .prepare("INSERT INTO action_attempts(id, workspace_id, share_id, watch_event_id, origin, action_name, status, provider_reference, summary, created_at, verify_url, evidence) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, ws.id, share?.id ?? null, event?.id ?? null, source.origin, source.action_name, b.status, b.providerReference ?? null, b.summary ?? null, now, keepVerifyUrl(b.verifyUrl, source.origin, env), b.evidence ? JSON.stringify(b.evidence) : null)
    .run();
  // The front door's waits (the Pixel battery, the trip's screen) have done their job once the
  // reservation is confirmed: a later restock must not alert this person again.
  if (event && b.status === "confirmed") await db.prepare("UPDATE watches SET status='paused' WHERE id=(SELECT watch_id FROM watch_events WHERE id=?) AND workspace_id=? AND item_value IN ('BAT-PXL7A-01','SCR-PXL7A-01')").bind(event.id, ws.id).run();
  // An alert's write outcome is a call through W3GENT; a share's is counted by its embed event already.
  if (event && b.status !== "failed") await countCall(db, { base: source.origin, caller: W3GENT_CALLER, actionName: source.action_name, channel: "alert", outcome: b.status }, now);
  await recordActivity(db, ws.id, "action.attempt", { action: source.action_name, origin: source.origin, status: b.status, via: share ? "share" : "watch", ...(b.providerReference ? { reference: b.providerReference } : {}) }, now);
  return json({ ok: true, attempt: { id, actionName: source.action_name, origin: source.origin, status: b.status, providerReference: b.providerReference ?? null, summary: b.summary ?? null, createdAt: now } });
}

// Removing a site ends its links (the embed then says "revoked"); forgetting the workspace deletes them.
export const revokeSiteShares = (db, ws, siteId, now) => db.prepare("UPDATE shares SET status='revoked', revoked_at=? WHERE workspace_id=? AND site_id=? AND status!='revoked'").bind(now, ws.id, siteId);
export const forgetShares = (db, ws) => ["shares", "action_attempts"].map((t) => db.prepare(`DELETE FROM ${t} WHERE workspace_id=?`).bind(ws.id));

export async function capabilitySharesRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/shares" && m === "GET") {
    const rows = await db.prepare("SELECT * FROM shares WHERE workspace_id=? ORDER BY created_at DESC").bind(ws.id).all();
    return json({ ok: true, shares: rows.results.map((r) => toShare(r)) });
  }
  const c = path.match(/^\/capabilities\/(cap_[0-9a-f]{12})\/shares$/);
  if (c && m === "POST") return create(db, ws, c[1], request, now, env);
  const a = path.match(/^\/shares\/(shr_[0-9a-f]{12})\/(pause|resume|revoke)$/);
  if (a && m === "POST") return act(db, ws, a[1], a[2], now, env);
  const s = path.match(/^\/sites\/(site_[0-9a-f]{12})\/site-shares$/);
  if (s && m === "GET") return siteShares(db, ws, s[1]);
  if (path === "/action-attempts" && m === "POST") return attempt(db, ws, request, now, env);
  return null;
}

// ---- Public embed view (no workspace; only W3GENT's own proxy, with the backend key, may ask) ----

const EVENT_COLUMNS = { write_opened: "write_opened", confirmed: "confirmed", cancelled: "cancelled", unknown: "unknown" };

// What /embed/:token may show right now. The declaration is re-read on every view: a provider
// withdraws reuse by editing its own file, and an unreadable file means off.
export async function embedViewRoute(db, token, now, env = {}) {
  if (!TOKEN.test(token)) return err("share_not_found", 404);
  const row = await db.prepare("SELECT * FROM shares WHERE token=?").bind(token).first();
  if (!row) return err("share_not_found", 404);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `embedload:${day}`, row.id, limit(env, "EMBED_LOADS_TOKEN_DAY", 5000), day)).ok) return err("rate_limited", 429);
  await db.prepare("UPDATE shares SET opened=opened+1 WHERE id=?").bind(row.id).run();
  const shareOrigins = JSON.parse(row.embed_origins);
  const provider = { name: row.provider_name, origin: row.origin, networkUrl: row.network_url };
  const bare = (status, reuseBasis = null) => json({ ok: true, embed: { status, provider, frameAncestors: shareOrigins, reuseBasis } });
  if (row.status === "revoked") return bare("revoked");
  if (row.status === "paused") return bare("paused");
  const fetched = await fetchDeclaration(row.origin, { allowLoopback: loopback(env) });
  if (fetched.status === "unavailable") return bare("unavailable", "declaration_unavailable");
  const allowed = reuseFor({ actionName: row.action_name, effect: row.effect }, fetched, row.network_url);
  if (!reusableAs(row.effect, allowed)) return bare("withdrawn", allowed.basis);
  return json({
    ok: true,
    embed: {
      status: "active",
      provider,
      capability: { actionName: row.action_name, description: row.description, effect: row.effect, inputSchema: JSON.parse(row.input_schema), bridgeUrl: row.bridge_url },
      args: JSON.parse(row.args),
      frameAncestors: frameAncestorsFor(shareOrigins, allowed.embedOrigins),
      reuseBasis: allowed.basis,
    },
  });
}

// Counts the embed reports from the viewer's browser: write windows opened and their outcomes.
export async function embedEventRoute(db, token, request, now, env = {}) {
  if (!TOKEN.test(token)) return err("share_not_found", 404);
  const b = await request.json().catch(() => null);
  const kind = b && typeof b.kind === "string" ? b.kind : null;
  const column = kind && Object.hasOwn(EVENT_COLUMNS, kind) ? EVENT_COLUMNS[kind] : null;
  const via = b?.via === undefined ? "embed" : b.via;
  if ((!column && kind !== "read_ran") || !["embed", "link"].includes(via)) return err("invalid_event", 400);
  const row = await db.prepare("SELECT id, status, effect, site_base, action_name FROM shares WHERE token=?").bind(token).first();
  if (!row) return err("share_not_found", 404);
  // A read share has no write window and a write share runs no read: such events can only be made up.
  if ((row.effect === "read") !== (kind === "read_ran")) return err("invalid_event", 400);
  const day = utcDay(Date.parse(now));
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  if (!(await hit(db, `embedev:${day}`, `${row.id}:${ip}`, limit(env, "EMBED_EVENTS_IP_DAY", 100), day)).ok) return err("rate_limited", 429);
  await countShareEvent(db, row, kind, via, now, env);
  return json({ ok: true });
}

// One embed event on an active share (row: id, status, site_base, action_name). Also used by widgets.
export async function countShareEvent(db, row, kind, via, now, env = {}) {
  if (row.status !== "active") return;
  const day = utcDay(Date.parse(now));
  const column = Object.hasOwn(EVENT_COLUMNS, kind) ? EVENT_COLUMNS[kind] : null;
  if (column) await db.prepare(`UPDATE shares SET ${column}=${column}+1 WHERE id=?`).bind(row.id).run();
  // A call through W3GENT (design 7.15): a read run or a write outcome; opening the window isn't one.
  // Anyone holding a share link can send these, so counted calls are capped per share and per site
  // each day; past a cap the event is still accepted, and not counted.
  if (kind !== "write_opened") {
    const counted = (await hit(db, `embedcall:${day}`, row.id, limit(env, "EMBED_CALLS_SHARE_DAY", 200), day)).ok && (await hit(db, `basecall:${day}`, row.site_base, limit(env, "CALLS_BASE_DAY", 2000), day)).ok;
    if (counted) await countCall(db, { base: row.site_base, caller: W3GENT_CALLER, actionName: row.action_name, channel: via, outcome: kind === "read_ran" ? "ok" : kind }, now);
  }
}
