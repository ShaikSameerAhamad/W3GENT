// The waiting front door. Two small routes: restock the demo item behind the visitor's own watch
// (the demo shop decides; W3GENT only asks), and count how far people get, as daily totals.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { bump } from "./stats.js";

const DEMO_SHOP = "https://voltparts-agentic.vercel.app";
const DEMO_ITEM = /^DEMO-[A-Z0-9-]{1,40}$/;
export const STEPS = ["door", "pick", "start", "alert", "confirm"];

const within = async (db, env, bucket, key, name, fallback, now) => {
  const day = utcDay(Date.parse(now));
  return (await hit(db, `${bucket}:${day}`, key, Number(env[name] || fallback), day)).ok;
};

async function restock(db, ws, id, now, env) {
  const w = await db.prepare("SELECT origin, item_value, status FROM watches WHERE id=? AND workspace_id=?").bind(id, ws.id).first();
  if (!w) return err("watch_not_found", 404);
  const shops = String(env.DEMO_ORIGINS || DEMO_SHOP).split(",");
  if (!shops.includes(w.origin) || !DEMO_ITEM.test(w.item_value) || w.status !== "active") return err("not_a_demo", 409);
  if (!(await within(db, env, "wdemo", ws.id, "WS_DEMO_RESTOCKS_DAY", 20, now))) return err("rate_limited", 429);
  let res;
  try {
    // The origin is one of the configured demo shops, never an address a visitor chose.
    res = await fetch(w.origin + "/api/public/demo-restock", { method: "POST", headers: { "content-type": "application/json", "x-w3gent-demo": env.DEMO_RESTOCK_KEY || "" }, body: JSON.stringify({ sku: w.item_value }), redirect: "manual", signal: AbortSignal.timeout(10000) });
  } catch {
    return err("demo_unavailable", 502);
  }
  if (res.status === 429) return err("demo_used_up", 429);
  if (!res.ok && res.status !== 409) return err("demo_unavailable", 502);
  // Restocked now, or already (409). The next every-minute pass looks at it and treats stock as
  // news, even if this wait happened to start while the part was in stock.
  await db.prepare("UPDATE watches SET due_at=?, last_match=0 WHERE id=? AND workspace_id=?").bind(now, id, ws.id).run();
  return json(res.status === 409 ? { ok: true, already: true } : { ok: true });
}

export async function waitDoorRoute(db, ws, request, path, now, env = {}) {
  if (request.method !== "POST") return null;
  const m = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/demo-restock$/);
  if (m) return restock(db, ws, m[1], now, env);
  if (path !== "/stats/step") return null;
  const step = (await request.json().catch(() => null))?.step;
  if (!STEPS.includes(step)) return err("invalid_step", 400);
  if (!(await within(db, env, "wstep", ws.id, "WS_STEPS_DAY", 100, now))) return err("rate_limited", 429);
  await bump(db, now, "wait_" + step);
  return json({ ok: true });
}
