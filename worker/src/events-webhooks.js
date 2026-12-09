// W3GENT Events: webhook delivery (SEP-3415 with the Standard Webhooks profile). A signed-in caller
// subscribes an https address it controls; W3GENT checks it with a signed challenge first, keeps
// the address and secret sealed, and POSTs each matching change once, signed, never following a
// redirect. A failed send is retried with backoff, at most 5 tries over about 8 minutes; 410 ends
// the subscription and 413 stops that delivery.
import { unsafeHost } from "./safe-fetch.js";
import { sealText, unsealText, hashId } from "./crypto.js";
import { signCursor, eventTypeName } from "./events-core.js";
import { E, feedByName, readArguments, feedCursor } from "./events-mcp.js";
import { bump } from "./stats.js";
import { hit, utcDay } from "./limits.js";

const MAX_SUBS = 10;
const MAX_TTL_MS = 30 * 86400000;
const MAX_TRIES = 5;
const CLAIM_MS = 120000;
const SECRET = /^whsec_([A-Za-z0-9+/]+={0,2})$/;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const limit = (env, name, fallback) => (env?.[name] !== undefined && env?.[name] !== "" && Number.isFinite(Number(env[name])) ? Number(env[name]) : fallback);
const fail = (code, message, data) => ({ error: { code, message, ...(data === undefined ? {} : { data }) } });

function secretBytes(secret) {
  const m = typeof secret === "string" ? secret.match(SECRET) : null;
  if (!m) return null;
  try {
    const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
    return bytes.length >= 24 && bytes.length <= 64 ? bytes : null;
  } catch {
    return null;
  }
}

export async function standardSignature(secret, id, timestamp, body) {
  const key = await crypto.subtle.importKey("raw", secretBytes(secret) ?? new Uint8Array(0), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)));
  return "v1," + btoa(String.fromCharCode(...sig));
}

function hookUrl(raw, env) {
  if (typeof raw !== "string" || raw.length > 500) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const local = env?.VERIFY_ALLOW_LOOPBACK === "1" && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  if ((u.protocol !== "https:" && !local) || u.username || u.password || u.hash) return null;
  if (!local && unsafeHost(u.hostname)) return null;
  return u;
}

// One signed POST. Returns { status } or { reason } (timeout, connection_refused).
async function post(env, url, secret, subscriptionId, id, body, fetchImpl) {
  const u = hookUrl(url, env);
  if (!u) return { reason: "connection_refused" };
  const ts = Math.floor(Date.now() / 1000);
  const headers = {
    "content-type": "application/json",
    "webhook-id": id,
    "webhook-timestamp": String(ts),
    "webhook-signature": await standardSignature(secret, id, ts, body),
    "x-mcp-subscription-id": subscriptionId,
  };
  try {
    const r = await fetchImpl(u.toString(), { method: "POST", redirect: "manual", headers, body, signal: AbortSignal.timeout(limit(env, "WEBHOOK_TIMEOUT_MS", 5000)) });
    return { status: r.status, response: r };
  } catch (e) {
    return { reason: e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "connection_refused" };
  }
}

const reasonOf = (r) => r.reason ?? (r.status >= 500 ? "http_5xx" : r.status >= 300 && r.status < 400 ? "redirect_refused" : "http_4xx");

async function challenge(env, url, secret, subscriptionId, fetchImpl) {
  const nonce = hex(16);
  const r = await post(env, url, secret, subscriptionId, "verify_" + hex(8), JSON.stringify({ type: "verification", challenge: nonce }), fetchImpl);
  if (!(r.status >= 200 && r.status < 300)) return reasonOf(r);
  const text = await readCapped(r.response, 4096);
  let answer = null;
  try {
    answer = text === null ? null : JSON.parse(text);
  } catch {}
  return answer?.challenge === nonce ? null : "challenge_failed";
}

// At most `max` bytes of a response body, or null when it is longer (the rest is never read).
async function readCapped(response, max) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) all.set(p, (at += p.byteLength) - p.byteLength);
  return new TextDecoder().decode(all);
}

// Each new subscription sends a challenge to an address the caller names: limited per workspace
// and per caller IP each day, so W3GENT can't be used to send signed POSTs at someone.
async function allowedChallenge(ctx, principal) {
  const day = utcDay(Date.parse(ctx.now));
  const ws = await hit(ctx.db, "evsub:" + day, principal.workspaceId, limit(ctx.env, "EVENTS_SUBSCRIBE_DAY", 20), day);
  if (!ws.ok) return false;
  const ip = await hashId(ctx.env.BACKEND_KEY ?? "", ctx.ip || "unknown");
  return (await hit(ctx.db, "evsubip:" + day, ip, limit(ctx.env, "EVENTS_SUBSCRIBE_IP_DAY", 50), day)).ok;
}

async function readDelivery(params, ctx, { needSecret }) {
  if (!isObj(params) || typeof params.name !== "string") return fail(E.invalid, "name is required");
  const d = params.delivery;
  if (!isObj(d)) return fail(E.invalid, "delivery is required");
  if (needSecret && d.mode !== "webhook") return fail(E.unsupported, "Only webhook delivery can be subscribed", { feature: "deliveryMode", value: String(d.mode ?? "") });
  const u = hookUrl(d.url, ctx.env);
  if (!u) return fail(E.invalid, "delivery.url must be a public https address");
  if (needSecret && !secretBytes(d.secret)) return fail(E.invalid, "delivery.secret must be whsec_ and 24-64 bytes of base64");
  const f = await feedByName(ctx.db, params.name);
  if (!f) return fail(E.notFound, "Unknown event", { kind: "event" });
  const args = readArguments(params.arguments, f);
  if (!args) return fail(E.invalid, "Invalid arguments");
  return { f, args, url: u.toString(), urlHash: await hashId(String(ctx.env.EVENTS_STORE_KEY), u.toString()) };
}

export async function subscribe(params, ctx, principal, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const { db, env, now } = ctx;
  if (!env.EVENTS_STORE_KEY) return fail(E.unsupported, "Webhooks aren't available", { feature: "deliveryMode", value: "webhook" });
  const r = await readDelivery(params, ctx, { needSecret: true });
  if (r.error) return r;
  if (params.ttlMs !== undefined && params.ttlMs !== null && !(Number.isInteger(params.ttlMs) && params.ttlMs > 0)) return fail(E.invalid, "ttlMs must be a positive integer or null");
  const ttl = Math.min(Math.max(params.ttlMs ?? MAX_TTL_MS, 60000), MAX_TTL_MS);
  const expires = new Date(Date.parse(now) + ttl).toISOString();
  const paramsJson = JSON.stringify(r.args);
  const find = () => db.prepare("SELECT id, ended_reason FROM event_subscriptions WHERE workspace_id=? AND url_hash=? AND name=? AND params_json=?").bind(principal.workspaceId, r.urlHash, params.name, paramsJson).first();
  const existing = await find();
  let id = existing?.id ?? "sub_" + hex(6);
  const secretEnc = await sealText(env.EVENTS_STORE_KEY, params.delivery.secret);
  if (existing && !existing.ended_reason) {
    // A renewal: the subscription keeps the key or app that made it (revoking that still ends it).
    await db.prepare("UPDATE event_subscriptions SET expires_at=?, feed_id=?, secret_enc=? WHERE id=?").bind(expires, r.f.id, secretEnc, id).run();
  } else {
    // New, or reviving an ended one: it counts toward the cap and is challenged again.
    const n = await db.prepare("SELECT COUNT(*) AS n FROM event_subscriptions WHERE workspace_id=? AND ended_reason IS NULL").bind(principal.workspaceId).first();
    if (Number(n.n) >= MAX_SUBS) return fail(E.exhausted, "Too many webhooks for this workspace", { limit: "subscriptions", max: MAX_SUBS });
    if (!(await allowedChallenge(ctx, principal))) return fail(E.exhausted, "Too many new webhooks today; try again tomorrow", { limit: "subscribe_attempts" });
    const bad = await challenge(env, r.url, params.delivery.secret, id, fetchImpl);
    if (bad) return fail(E.callback, "The webhook address didn't answer the challenge", { reason: bad });
    if (existing) {
      await db
        .prepare("UPDATE event_subscriptions SET expires_at=?, credential_id=?, feed_id=?, secret_enc=?, ended_reason=NULL, last_result='verified', last_at=? WHERE id=?")
        .bind(expires, principal.credentialId, r.f.id, secretEnc, now, id)
        .run();
    } else {
      try {
        await db
          .prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at, last_result, last_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
          .bind(id, principal.workspaceId, principal.credentialId, r.f.id, params.name, paramsJson, await sealText(env.EVENTS_STORE_KEY, r.url), r.urlHash, new URL(r.url).host, secretEnc, now, expires, "verified", now)
          .run();
        await bump(db, now, "events_subscribed");
      } catch (e) {
        // The same subscription made a moment ago by a parallel call: answer with that one.
        const made = await find();
        if (!made) throw e;
        id = made.id;
        await db.prepare("UPDATE event_subscriptions SET expires_at=?, secret_enc=? WHERE id=?").bind(expires, secretEnc, id).run();
      }
    }
  }
  return { result: { resultType: "complete", id, refreshBefore: expires, cursor: await feedCursor(env, db, r.f), truncated: false } };
}

export async function unsubscribe(params, ctx, principal) {
  const r = await readDelivery(params, ctx, { needSecret: false });
  if (r.error) return r;
  const row = await ctx.db.prepare("SELECT id FROM event_subscriptions WHERE workspace_id=? AND url_hash=? AND name=? AND params_json=?").bind(principal.workspaceId, r.urlHash, params.name, JSON.stringify(r.args)).first();
  if (!row) return fail(E.notFound, "No such subscription", { kind: "subscription" });
  await ctx.db.batch([ctx.db.prepare("DELETE FROM webhook_deliveries WHERE subscription_id=?").bind(row.id), ctx.db.prepare("DELETE FROM event_subscriptions WHERE id=?").bind(row.id)]);
  return { result: { resultType: "complete" } };
}

export const webhookHandlers = { subscribe: (p, ctx, who) => subscribe(p, ctx, who), unsubscribe };

export async function sendWebhooks(db, env, now, { fetchImpl = (...a) => fetch(...a) } = {}) {
  if (!env.EVENTS_STORE_KEY) return 0;
  const due = (
    await db
      .prepare(
        "SELECT d.subscription_id, d.seq, d.attempts, s.url_enc, s.secret_enc, s.expires_at, s.ended_reason, e.event_id, e.data_json, e.created_at AS e_created, f.id AS feed_id, f.origin, f.action_name " +
          "FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY subscription_id ORDER BY seq) AS n FROM webhook_deliveries WHERE done_at IS NULL AND (next_at IS NULL OR next_at<=?) AND (claimed_at IS NULL OR claimed_at<?)) d " +
          "LEFT JOIN event_subscriptions s ON s.id=d.subscription_id LEFT JOIN feed_events e ON e.feed_id=d.feed_id AND e.seq=d.seq LEFT JOIN event_feeds f ON f.id=d.feed_id " +
          // A few per subscription each run, so one backlog never holds back the others.
          "WHERE d.n<=? ORDER BY d.attempts, d.event_created_at LIMIT ?",
      )
      .bind(now, now, limit(env, "WEBHOOKS_PER_SUB_PER_RUN", 3), limit(env, "WEBHOOKS_PER_RUN", 20))
      .all()
  ).results;
  const claimUntil = new Date(Date.parse(now) + CLAIM_MS).toISOString();
  let sent = 0;
  for (const d of due) {
    const key = [d.subscription_id, d.seq];
    const claim = await db.prepare("UPDATE webhook_deliveries SET claimed_at=? WHERE subscription_id=? AND seq=? AND done_at IS NULL AND (claimed_at IS NULL OR claimed_at<?)").bind(claimUntil, ...key, now).run();
    if (claim.meta.changes !== 1) continue;
    const finish = () => db.prepare("UPDATE webhook_deliveries SET done_at=?, claimed_at=NULL WHERE subscription_id=? AND seq=?").bind(now, ...key).run();
    if (!d.url_enc || d.ended_reason || d.expires_at <= now || !d.event_id) {
      await finish();
      continue;
    }
    let body, url, secret;
    try {
      body = JSON.stringify({ eventId: d.event_id, name: eventTypeName(d.origin, d.action_name), timestamp: d.e_created, data: JSON.parse(d.data_json), cursor: await signCursor(env, d.feed_id, d.seq) });
      url = await unsealText(env.EVENTS_STORE_KEY, d.url_enc);
      secret = await unsealText(env.EVENTS_STORE_KEY, d.secret_enc);
    } catch {
      // One row that can't be read (a rotated key, a broken event) never stops the others.
      await db.batch([
        db.prepare("UPDATE event_subscriptions SET ended_reason='secret_unreadable', last_result='secret_unreadable', last_at=? WHERE id=?").bind(now, d.subscription_id),
        db.prepare("DELETE FROM webhook_deliveries WHERE subscription_id=? AND done_at IS NULL").bind(d.subscription_id),
      ]);
      continue;
    }
    const r = await post(env, url, secret, d.subscription_id, d.event_id, body, fetchImpl);
    // Only the status matters; the receiver's body is never read.
    await r.response?.body?.cancel().catch(() => {});
    await db.prepare("UPDATE event_subscriptions SET last_result=?, last_at=? WHERE id=?").bind(r.status ? String(r.status) : r.reason, now, d.subscription_id).run();
    if (r.status >= 200 && r.status < 300) {
      sent++;
      await finish();
      await bump(db, now, "webhook_delivered");
    } else if (r.status === 410) {
      await db.batch([db.prepare("DELETE FROM webhook_deliveries WHERE subscription_id=?").bind(d.subscription_id), db.prepare("DELETE FROM event_subscriptions WHERE id=?").bind(d.subscription_id)]);
    } else if (r.status === 413 || Number(d.attempts) + 1 >= MAX_TRIES) {
      await db.prepare("UPDATE webhook_deliveries SET attempts=attempts+1, done_at=?, claimed_at=NULL WHERE subscription_id=? AND seq=?").bind(now, ...key).run();
    } else {
      const attempts = Number(d.attempts) + 1;
      const next = new Date(Date.parse(now) + 30000 * 2 ** (attempts - 1)).toISOString();
      await db.prepare("UPDATE webhook_deliveries SET attempts=?, next_at=?, claimed_at=NULL WHERE subscription_id=? AND seq=?").bind(attempts, next, ...key).run();
    }
  }
  return sent;
}
