// Fixed-window counters in D1. hit() increments atomically and says whether the limit holds.
export function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export async function hit(db, bucket, key, limit, day) {
  const row = await db
    .prepare("INSERT INTO rate_limits(bucket,key,count,day) VALUES(?,?,1,?) ON CONFLICT(bucket,key) DO UPDATE SET count=count+1 RETURNING count")
    .bind(bucket, key, day)
    .first();
  const count = Number(row?.count ?? 0);
  return { ok: count <= limit, count };
}

// Drops counters older than two days. Cheap; called once per request that counts.
export async function purgeOld(db, nowMs) {
  await db.prepare("DELETE FROM rate_limits WHERE day < ?").bind(utcDay(nowMs - 2 * 86400000)).run();
}
