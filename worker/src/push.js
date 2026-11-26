// Push subscriptions, per workspace. A subscription's endpoint is a capability URL and its keys
// decrypt the user's notifications, so both are stored encrypted (AES-GCM under PUSH_STORE_KEY);
// only the endpoint's keyed hash is in the clear, to find a browser subscribing again.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { hashId } from "./crypto.js";
import { allowedEndpoint, sendPush, b64uDecode, b64uEncode } from "./webpush.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => Number(env?.[name] || fallback);
const loopback = (env) => env?.VERIFY_ALLOW_LOOPBACK === "1";
export const pushReady = (env) => Boolean(env?.VAPID_PUBLIC_KEY && env?.VAPID_PRIVATE_JWK && env?.PUSH_STORE_KEY);

async function storeKey(env) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(env.PUSH_STORE_KEY)));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await storeKey(env), new TextEncoder().encode(text));
  return b64uEncode(iv) + "." + b64uEncode(ct);
}
async function unseal(env, sealed) {
  const [iv, ct] = String(sealed).split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64uDecode(iv) }, await storeKey(env), b64uDecode(ct)));
}

// The browser's key must be a real P-256 point: a key that can't be imported would fail every
// send later (and used to sit at the head of the push queue).
const validKeys = async (k) => {
  try {
    const p = b64uDecode(k?.p256dh ?? "");
    const a = b64uDecode(k?.auth ?? "");
    if (p.length !== 65 || p[0] !== 4 || a.length !== 16) return false;
    await crypto.subtle.importKey("raw", p, { name: "ECDH", namedCurve: "P-256" }, false, []);
    return true;
  } catch {
    return false;
  }
};

async function subscribe(db, ws, request, now, env) {
  if (!pushReady(env)) return err("push_unavailable", 503);
  const b = await request.json().catch(() => null);
  if (!b || typeof b.endpoint !== "string" || b.endpoint.length > 2048 || !(await validKeys(b.keys))) return err("invalid_subscription", 400);
  if (!allowedEndpoint(b.endpoint, { allowLoopback: loopback(env) })) return err("push_endpoint_not_allowed", 422);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wpush:${day}`, ws.id, limit(env, "WS_PUSH_WRITES_DAY", 20), day)).ok) return err("rate_limited", 429);
  const endpointHash = await hashId(env.PUSH_STORE_KEY, b.endpoint);
  const existing = await db.prepare("SELECT id FROM push_subscriptions WHERE endpoint_hash=?").bind(endpointHash).first();
  if (!existing) {
    const n = await db.prepare("SELECT COUNT(*) AS n FROM push_subscriptions WHERE workspace_id=?").bind(ws.id).first();
    if (Number(n.n) >= limit(env, "WS_PUSH_SUBS_MAX", 5)) return err("too_many_subscriptions", 409);
  }
  const id = existing?.id ?? "psb_" + hex(6);
  const endpointEnc = await seal(env, b.endpoint);
  const keysEnc = await seal(env, JSON.stringify({ p256dh: b.keys.p256dh, auth: b.keys.auth }));
  // The same browser may subscribe again (for example under a new workspace): it replaces its row.
  await db
    .prepare(
      "INSERT INTO push_subscriptions(id, workspace_id, endpoint_hash, endpoint_enc, keys_enc, created_at) VALUES(?,?,?,?,?,?) " +
        "ON CONFLICT(endpoint_hash) DO UPDATE SET workspace_id=excluded.workspace_id, endpoint_enc=excluded.endpoint_enc, keys_enc=excluded.keys_enc, created_at=excluded.created_at",
    )
    .bind(id, ws.id, endpointHash, endpointEnc, keysEnc, now)
    .run();
  await recordActivity(db, ws.id, "push.subscribed", { host: new URL(b.endpoint).host }, now);
  return json({ ok: true, subscription: { id } });
}

// This workspace's subscriptions with their endpoint and keys decrypted (for sending only).
export async function subscriptionsFor(db, env, workspaceId) {
  const rows = (await db.prepare("SELECT * FROM push_subscriptions WHERE workspace_id=? ORDER BY created_at").bind(workspaceId).all()).results;
  const out = [];
  for (const r of rows) {
    try {
      out.push({ id: r.id, endpoint: await unseal(env, r.endpoint_enc), ...JSON.parse(await unseal(env, r.keys_enc)), createdAt: r.created_at, lastOkAt: r.last_ok_at });
    } catch {
      // A row sealed under an older key can't be used: drop it.
      await db.prepare("DELETE FROM push_subscriptions WHERE id=?").bind(r.id).run();
    }
  }
  return out;
}

// Sends one payload to every subscription of a workspace; gone ones are deleted.
export async function sendToWorkspace(db, env, workspaceId, payload, now, { fetchImpl } = {}) {
  let sent = 0;
  let failed = 0;
  for (const s of await subscriptionsFor(db, env, workspaceId)) {
    const r = await sendPush(s, payload, env, { allowLoopback: loopback(env), ...(fetchImpl ? { fetchImpl } : {}) });
    if (r.ok) {
      sent++;
      await db.prepare("UPDATE push_subscriptions SET last_ok_at=? WHERE id=?").bind(now, s.id).run();
    } else {
      failed++;
      if (r.gone) await db.prepare("DELETE FROM push_subscriptions WHERE id=?").bind(s.id).run();
    }
  }
  return { sent, failed };
}

export const forgetPush = (db, ws) => db.prepare("DELETE FROM push_subscriptions WHERE workspace_id=?").bind(ws.id);

export function pushKeyRoute(env) {
  return pushReady(env) ? json({ ok: true, publicKey: env.VAPID_PUBLIC_KEY }) : err("push_unavailable", 503);
}

export async function pushRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/push/subscriptions" && m === "POST") return subscribe(db, ws, request, now, env);
  if (path === "/push/subscriptions" && m === "GET") {
    if (!pushReady(env)) return json({ ok: true, subscriptions: [] });
    const subs = await subscriptionsFor(db, env, ws.id);
    return json({ ok: true, subscriptions: subs.map((s) => ({ id: s.id, host: new URL(s.endpoint).host, createdAt: s.createdAt, lastOkAt: s.lastOkAt })) });
  }
  const del = path.match(/^\/push\/subscriptions\/(psb_[0-9a-f]{12})$/);
  if (del && m === "DELETE") {
    const r = await db.prepare("DELETE FROM push_subscriptions WHERE id=? AND workspace_id=?").bind(del[1], ws.id).run();
    if (!r.meta.changes) return err("not_found", 404);
    await recordActivity(db, ws.id, "push.removed", {}, now);
    return json({ ok: true });
  }
  if (path === "/push/test" && m === "POST") {
    if (!pushReady(env)) return err("push_unavailable", 503);
    const day = utcDay(Date.parse(now));
    if (!(await hit(db, `wpush:${day}`, ws.id, limit(env, "WS_PUSH_WRITES_DAY", 20), day)).ok) return err("rate_limited", 429);
    const r = await sendToWorkspace(db, env, ws.id, { title: "W3GENT", body: "W3GENT notifications are on.", url: "/app/watches", tag: "w3gent-test" }, now);
    return json({ ok: true, ...r });
  }
  return null;
}
