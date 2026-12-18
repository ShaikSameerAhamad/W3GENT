// Shop owner (demo), 18 Dec 2026: anyone may play VoltParts' owner and set a listed sample part's
// stock (0 to 99), so one person can see a watch fire. Stock only; the admin page keeps its password.
// Logged in stock_events as "demo-owner". Limited per visitor and per day for the whole site.
import { json, err } from "./http.js";
import { hit, purgeOld, utcDay } from "./limits.js";
import { hashId } from "./crypto.js";

const PER_10_MIN = 30;
const PER_DAY = 200;
const SITE_DAY = 3000;

export async function demoOwnerStock(request, env, now = Date.now()) {
  const db = env.DB;
  let body = null;
  try { body = await request.json(); } catch {}
  const { sku, stock } = body || {};
  if (typeof sku !== "string" || !Number.isInteger(stock) || stock < 0 || stock > 99) return err("Choose a listed part and a stock from 0 to 99.", 400);
  const row = await db.prepare("SELECT stock,revision FROM parts WHERE sku=? AND category<>'Demo'").bind(sku).first();
  if (!row) return err("Unknown product SKU.", 404);

  const day = utcDay(now);
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  await purgeOld(db, now);
  for (const [bucket, key, limit] of [["owner10m:" + Math.floor(now / 600000), ip, PER_10_MIN], ["ownerday:" + day, ip, PER_DAY], ["ownersite:" + day, "voltparts", SITE_DAY]]) {
    if (!(await hit(db, bucket, key, limit, day)).ok) return err("Too many stock changes. Try again in a few minutes.", 429);
  }

  const at = new Date(now).toISOString();
  const next = row.revision + 1;
  const result = await db.batch([
    db.prepare("UPDATE parts SET stock=?,revision=revision+1,updated_at=? WHERE sku=? AND revision=?").bind(stock, at, sku, row.revision),
    db.prepare("INSERT INTO stock_events(sku,previous_stock,next_stock,changed_at,source) SELECT ?,?,?,?,'demo-owner' WHERE (SELECT revision FROM parts WHERE sku=?)=?").bind(sku, row.stock, stock, at, sku, next),
    db.prepare("UPDATE meta SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='inventory_revision' AND (SELECT revision FROM parts WHERE sku=?)=?").bind(sku, next),
  ]);
  if (result[0].meta.changes !== 1) return err("Stock changed at the same moment. Try again.", 409);
  return json({ ok: true, sku, stock, revision: next });
}
