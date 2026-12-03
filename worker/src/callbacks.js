// Differentiator 3: tell the site that started a watch that it fired. One signed event per alert,
// with W3GENT's random reference and public numbers only. The endpoint is the one that site declared
// on its own origin when the visitor ticked it. Signed Ed25519 over the RFC 8785 canonical body;
// the public key is served at https://w3gent.vercel.app/events.pub.pem.
import { jcs } from "./jcs.js";
import { importSigningKey, keyFingerprint } from "./signed-index.js";

const TIMEOUT_MS = 5000;
const MAX_ATTEMPTS = 5;
const CLAIM_MS = 120000;
const DAY_MS = 86400000;
const limit = (env, name, fallback) => (env[name] !== undefined && env[name] !== "" && Number.isFinite(Number(env[name])) ? Number(env[name]) : fallback);

async function post(url, body, headers, env, fetchImpl) {
  const u = new URL(url);
  const loopback = env.VERIFY_ALLOW_LOOPBACK === "1" && ["127.0.0.1", "localhost"].includes(u.hostname);
  if (u.protocol !== "https:" && !loopback) return 0;
  try {
    // A redirect is a failure: the event goes only where the site declared.
    const r = await fetchImpl(url, { method: "POST", redirect: "manual", headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return r.status;
  } catch {
    return 0;
  }
}

export async function sendCallbacks(db, env, now, { fetchImpl = (...a) => fetch(...a) } = {}) {
  if (!env.CALLBACK_SIGNING_JWK) return 0;
  const nowMs = Date.parse(now);
  const due = (
    await db
      .prepare(
        "SELECT e.id AS e_id, e.observed, e.callback_attempts, w.id AS w_id, w.origin, w.action_name, w.item_value, w.field, w.op, w.value, w.followup_action, w.callback_url, w.callback_ref " +
          "FROM watch_events e JOIN watches w ON w.id=e.watch_id WHERE e.callback_done_at IS NULL AND e.created_at>=? AND (e.callback_next_at IS NULL OR e.callback_next_at<=?) AND w.callback_url IS NOT NULL ORDER BY e.created_at LIMIT ?",
      )
      .bind(new Date(nowMs - DAY_MS).toISOString(), now, limit(env, "EVENTS_PER_RUN", 3))
      .all()
  ).results;
  if (!due.length) return 0;
  const key = await importSigningKey(env.CALLBACK_SIGNING_JWK);
  const fingerprint = await keyFingerprint(key.raw);
  let sent = 0;
  for (const ev of due) {
    // Claimed before sending, so an overlapping run doesn't send it too.
    const claim = await db
      .prepare("UPDATE watch_events SET callback_next_at=? WHERE id=? AND callback_done_at IS NULL AND (callback_next_at IS NULL OR callback_next_at<=?) AND EXISTS(SELECT 1 FROM watches WHERE id=? AND callback_url=?)")
      .bind(new Date(nowMs + CLAIM_MS).toISOString(), ev.e_id, now, ev.w_id, ev.callback_url)
      .run();
    if (claim.meta.changes !== 1) continue;
    const body = jcs({ type: "w3gent.watch.matched", id: ev.e_id, ref: ev.callback_ref, sentAt: now, provider: ev.origin, actionName: ev.action_name, item: ev.item_value, field: ev.field, op: ev.op, value: ev.value, observed: ev.observed, followupAction: ev.followup_action ?? null });
    const signature = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key.privateKey, new TextEncoder().encode(body)))));
    const status = await post(ev.callback_url, body, { "content-type": "application/json", "w3gent-signature": signature, "w3gent-key": fingerprint }, env, fetchImpl);
    const attempts = Number(ev.callback_attempts) + 1;
    const ok = status >= 200 && status < 300;
    const done = ok || status === 410 || attempts >= MAX_ATTEMPTS;
    if (ok) sent++;
    await db
      .prepare("UPDATE watch_events SET callback_attempts=?, callback_done_at=?, callback_next_at=? WHERE id=?")
      .bind(attempts, done ? now : null, done ? null : new Date(nowMs + 60000 * 2 ** (attempts - 1)).toISOString(), ev.e_id)
      .run();
    // 410: that site doesn't want these any more.
    if (status === 410) {
      await db.batch([
        db.prepare("UPDATE watches SET callback_url=NULL, callback_ref=NULL WHERE id=?").bind(ev.w_id),
        db.prepare("UPDATE watch_events SET callback_done_at=? WHERE watch_id=? AND callback_done_at IS NULL").bind(now, ev.w_id),
      ]);
    }
  }
  return sent;
}
