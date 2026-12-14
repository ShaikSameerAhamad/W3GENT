// The waiting front door: count how far people get, as daily totals. There is no demo restock:
// a shop's stock changes only in the shop's own admin.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { bump } from "./stats.js";

export const STEPS = ["door", "pick", "start", "alert", "confirm"];

const within = async (db, env, bucket, key, name, fallback, now) => {
  const day = utcDay(Date.parse(now));
  return (await hit(db, `${bucket}:${day}`, key, Number(env[name] || fallback), day)).ok;
};

export async function waitDoorRoute(db, ws, request, path, now, env = {}) {
  if (request.method !== "POST") return null;
  if (path !== "/stats/step") return null;
  const step = (await request.json().catch(() => null))?.step;
  if (!STEPS.includes(step)) return err("invalid_step", 400);
  if (!(await within(db, env, "wstep", ws.id, "WS_STEPS_DAY", 100, now))) return err("rate_limited", 429);
  await bump(db, now, "wait_" + step);
  return json({ ok: true });
}
