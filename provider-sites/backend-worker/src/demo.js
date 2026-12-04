// Demo parts for W3GENT's waiting front door: real rows, real reservations. Out of stock until a
// restock is asked for, and back to 0 ten minutes later (applied on the next read; no cron).
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { safeEqual } from "./crypto.js";

const SKU = /^DEMO-PXL7A-(0[1-9]|10)$/;
const WINDOW_MS = 10 * 60000;

export async function expireDemo(db, now = Date.now()) {
  const cut = new Date(now - WINDOW_MS).toISOString();
  const { meta } = await db.prepare("UPDATE parts SET stock=0, revision=revision+1, updated_at=? WHERE category='Demo' AND stock>0 AND updated_at<?").bind(new Date(now).toISOString(), cut).run();
  if (meta.changes) await bumpInventory(db);
}

const bumpInventory = (db) => db.prepare("UPDATE meta SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='inventory_revision'").run();

export async function demoRestock(request, env) {
  // Only W3GENT holds this key; with none configured, nobody may restock.
  const given = request.headers.get("x-w3gent-demo");
  if (!env.DEMO_RESTOCK_KEY || !given || !(await safeEqual(given, env.DEMO_RESTOCK_KEY))) return err("Not allowed.", 403);
  const sku = (await request.json().catch(() => null))?.sku;
  if (typeof sku !== "string" || !SKU.test(sku)) return err("Only demo parts can be restocked.", 400);
  const now = Date.now();
  await expireDemo(env.DB, now);
  const part = await env.DB.prepare("SELECT stock FROM parts WHERE sku=?").bind(sku).first();
  if (!part) return err("Unknown demo part.", 404);
  if (part.stock > 0) return err("That demo part is already in stock.", 409);
  const day = utcDay(now);
  if (!(await hit(env.DB, "demosku:" + day, sku + "@" + new Date(now).getUTCHours(), 3, day)).ok) return err("That demo part has been restocked enough for now.", 429);
  if (!(await hit(env.DB, "demo:" + day, "all", Number(env.DEMO_RESTOCKS_DAY || 500), day)).ok) return err("The demo has been used up for today.", 429);
  await env.DB.prepare("UPDATE parts SET stock=3, revision=revision+1, updated_at=? WHERE sku=?").bind(new Date(now).toISOString(), sku).run();
  await bumpInventory(env.DB);
  return json({ ok: true, sku, stock: 3, demo: true });
}
