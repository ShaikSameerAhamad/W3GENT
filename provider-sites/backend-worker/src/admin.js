// Owner admin: password login (rate-limited), 2-hour signed tokens, VoltParts stock edits
// and Mendwell slot blocking. Reached only through the Vercel /api/admin function.
import { json, err } from "./http.js";
import { safeEqual, hmac, hashId, base64url } from "./crypto.js";
import { hit, purgeOld, utcDay } from "./limits.js";
import { dates, allowedTimes } from "./catalog.js";

const SESSION_MS = 7200000;
const LOGIN_WINDOW_MS = 900000;
const LOGIN_LIMIT = 5;

function encode(obj) {
  return base64url(new TextEncoder().encode(JSON.stringify(obj)));
}

function decode(part) {
  const s = atob(part.replaceAll("-", "+").replaceAll("_", "/"));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))));
}

export async function issueToken(env, nowMs) {
  const expiresAt = nowMs + SESSION_MS;
  const payload = encode({ site: env.MODE, exp: expiresAt });
  return { token: `${payload}.${await hmac(env.ADMIN_SESSION_KEY, payload)}`, expiresAt };
}

export async function verifyToken(env, token, nowMs) {
  if (typeof token !== "string" || !env.ADMIN_SESSION_KEY) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;
  if (!(await safeEqual(signature, await hmac(env.ADMIN_SESSION_KEY, payload)))) return false;
  try {
    const { site, exp } = decode(payload);
    return site === env.MODE && Number.isFinite(exp) && exp > nowMs;
  } catch {
    return false;
  }
}

function maskEmail(email) {
  const [user, domain] = String(email || "").split("@");
  return domain ? `${user.slice(0, 1)}***@${domain}` : "***";
}

async function login(request, env, now) {
  const t = now();
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  await purgeOld(env.DB, t);
  const allowed = await hit(env.DB, "login15m:" + Math.floor(t / LOGIN_WINDOW_MS), ip, LOGIN_LIMIT, utcDay(t));
  if (!allowed.ok) return err("Too many attempts. Try again in 15 minutes.", 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return err("Enter the admin password.", 400);
  }
  if (!(await safeEqual(String(body?.password ?? ""), env.ADMIN_PASSWORD))) return err("Wrong password.", 401);
  return json({ ok: true, ...(await issueToken(env, t)) });
}

async function inventory(db) {
  const [parts, events, reservations] = await Promise.all([
    db.prepare("SELECT sku,name,stock,revision FROM parts ORDER BY sku").all(),
    db.prepare("SELECT sku,previous_stock,next_stock,changed_at,source FROM stock_events ORDER BY id DESC LIMIT 50").all(),
    db.prepare("SELECT id,sku,quantity,created_at,contact_email FROM reservations ORDER BY created_at DESC LIMIT 50").all(),
  ]);
  return json({
    ok: true,
    parts: parts.results,
    events: events.results,
    reservations: reservations.results.map((r) => ({ reference: r.id, sku: r.sku, quantity: r.quantity, created_at: r.created_at, email: maskEmail(r.contact_email) })),
  });
}

async function saveStock(db, body) {
  const { sku, stock, expectedRevision } = body || {};
  if (typeof sku !== "string" || !Number.isInteger(stock) || stock < 0 || stock > 99 || !Number.isInteger(expectedRevision)) {
    return err("Stock must be a whole number from 0 to 99.", 400);
  }
  const row = await db.prepare("SELECT stock,revision FROM parts WHERE sku=?").bind(sku).first();
  if (!row) return err("Unknown product SKU.", 404);
  const stale = () => err("Stock changed since you loaded this page. Reload and try again.", 409);
  if (row.revision !== expectedRevision) return stale();
  const now = new Date().toISOString();
  const next = expectedRevision + 1;
  const result = await db.batch([
    db.prepare("UPDATE parts SET stock=?,revision=revision+1,updated_at=? WHERE sku=? AND revision=?").bind(stock, now, sku, expectedRevision),
    db.prepare("INSERT INTO stock_events(sku,previous_stock,next_stock,changed_at,source) SELECT ?,?,?,?,'admin' WHERE (SELECT revision FROM parts WHERE sku=?)=?").bind(sku, row.stock, stock, now, sku, next),
    db.prepare("UPDATE meta SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='inventory_revision' AND (SELECT revision FROM parts WHERE sku=?)=?").bind(sku, next),
  ]);
  if (result[0].meta.changes !== 1) return stale();
  return json({ ok: true, sku, stock, revision: next });
}

async function schedule(db) {
  const valid = dates();
  const from = valid[0] + "T00:00:00";
  const [appointments, blocked] = await Promise.all([
    db.prepare("SELECT id AS reference,service_id AS serviceId,device_id AS deviceId,slot_at AS slotAt FROM appointments WHERE slot_at>=? ORDER BY slot_at").bind(from).all(),
    db.prepare("SELECT slot_at FROM blocked_slots WHERE slot_at>=? ORDER BY slot_at").bind(from).all(),
  ]);
  return json({ ok: true, dates: valid, times: allowedTimes, appointments: appointments.results, blocked: blocked.results.map((b) => b.slot_at) });
}

async function setSlot(db, body) {
  const { date, time, blocked } = body || {};
  if (!dates().includes(date) || !allowedTimes.includes(time) || typeof blocked !== "boolean") {
    return err("Choose one of the next 10 days and a listed time.", 400);
  }
  const slotAt = `${date}T${time}:00`;
  if (blocked) {
    const booked = await db.prepare("SELECT 1 AS x FROM appointments WHERE slot_at=?").bind(slotAt).first();
    if (booked) return err("That slot has an appointment and can't be blocked.", 409);
    await db.prepare("INSERT OR IGNORE INTO blocked_slots(slot_at,created_at) VALUES(?,?)").bind(slotAt, new Date().toISOString()).run();
  } else {
    await db.prepare("DELETE FROM blocked_slots WHERE slot_at=?").bind(slotAt).run();
  }
  return json({ ok: true, slotAt, blocked });
}

// Who's waiting on W3GENT (design 7.15): read server-side from W3GENT's public demand route with
// this site's demand key, a Worker secret. The key goes only to W3GENT's origin.
async function demand(env, fetchImpl) {
  if (!env.W3GENT_DEMAND_KEY || !env.SITE_ORIGIN) return json({ ok: true, configured: false });
  const url = `${env.W3GENT_ORIGIN || "https://w3gent.vercel.app"}/api/public/demand?origin=${encodeURIComponent(env.SITE_ORIGIN)}`;
  try {
    const r = await fetchImpl(url, { headers: { authorization: "Bearer " + env.W3GENT_DEMAND_KEY, accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (r.status === 401) return json({ ok: false, reason: "W3GENT refused this key. Create a new one on W3GENT." });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data?.ok || !Array.isArray(data.items)) throw new Error("bad answer");
    return json({ ok: true, configured: true, demand: data });
  } catch {
    return json({ ok: false, reason: "W3GENT is unavailable. Try again later." });
  }
}

// Returns a Response for /admin/* paths, or null for any other path.
export async function handleAdmin(request, env, { now = Date.now } = {}) {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith("/admin/")) return null;
  if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_KEY) return err("Admin is not set up.", 503);
  const method = request.method;
  if (pathname === "/admin/login" && method === "POST") return login(request, env, now);
  if (!(await verifyToken(env, request.headers.get("x-admin-token"), now()))) return err("Please sign in again.", 401);
  const db = env.DB;
  if (pathname === "/admin/demand" && method === "GET") return demand(env, (...a) => fetch(...a));
  if (env.MODE === "a" && pathname === "/admin/inventory" && method === "GET") return inventory(db);
  if (env.MODE === "a" && pathname === "/admin/stock" && method === "POST") return saveStock(db, await request.json().catch(() => null));
  if (env.MODE === "b" && pathname === "/admin/schedule" && method === "GET") return schedule(db);
  if (env.MODE === "b" && pathname === "/admin/slots" && method === "POST") return setSlot(db, await request.json().catch(() => null));
  return err("Unknown admin endpoint.", 404);
}
