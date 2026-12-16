// The judge's read-only example (refine design §5.4): VoltParts' real public dashboard, chosen by a
// build setting. No token, a bad token, or a dashboard that is off means no example at all.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function exampleToken(env) {
  const t = env?.NEXT_PUBLIC_EXAMPLE_DASHBOARD;
  return typeof t === "string" && TOKEN.test(t) ? t : null;
}

// `result` is what server/dashboard.js fetchPublicDashboard returns.
export function exampleSite(result) {
  const d = result?.status === "ok" ? result.data : null;
  if (!d?.ok || !d.site || !d.health || !d.analytics) return null;
  return {
    name: d.site.name,
    origin: d.site.origin,
    description: d.site.description ?? "",
    health: d.health.checks.every((c) => c.status === "passed") ? "healthy" : "failing",
    checks: d.health.checks,
    checkedAt: d.health.checkedAt,
    verified: Boolean(d.health.verified),
    listed: Boolean(d.health.listed),
    analytics: d.analytics,
  };
}

// The example for this build, or null. `fetcher(token)` is server/dashboard.js fetchPublicDashboard.
export async function exampleFor(env, fetcher) {
  const token = exampleToken(env);
  return token ? exampleSite(await fetcher(token)) : null;
}
