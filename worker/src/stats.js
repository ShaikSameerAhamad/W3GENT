// Product measurement (design 7.15): daily totals written by the routes that see each event, and
// capped samples for medians. No third-party analytics and no public route; the ops console reads them.
const MAX_SAMPLES_DAY = 500;
const dayOf = (nowIso) => String(nowIso).slice(0, 10);

export async function bump(db, nowIso, metric, by = 1) {
  await db.prepare("INSERT INTO product_stats(day, metric, value) VALUES(?,?,?) ON CONFLICT(day, metric) DO UPDATE SET value=value+excluded.value").bind(dayOf(nowIso), metric, by).run();
}

export async function sample(db, nowIso, metric, value) {
  await db
    .prepare("INSERT INTO product_samples(day, metric, value) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM product_samples WHERE day=? AND metric=?) < ?")
    .bind(dayOf(nowIso), metric, Math.round(value), dayOf(nowIso), metric, MAX_SAMPLES_DAY)
    .run();
}

export async function readStats(db, sinceDay) {
  return (await db.prepare("SELECT day, metric, value FROM product_stats WHERE day>=? ORDER BY day DESC, metric").bind(sinceDay).all()).results.map((r) => ({ day: r.day, metric: r.metric, value: Number(r.value) }));
}

export async function median(db, metric, sinceDay) {
  const v = (await db.prepare("SELECT value FROM product_samples WHERE metric=? AND day>=? ORDER BY value").bind(metric, sinceDay).all()).results.map((r) => Number(r.value));
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}
