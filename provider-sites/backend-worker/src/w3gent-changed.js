// The instant alert: after a change to this shop's public feed is saved (stock, a reservation, a
// booking, a blocked slot), tell W3GENT which feed changed, so it reads that feed now instead of at
// its next minute's check. Only the feed's address is sent; W3GENT reads the values from the feed
// itself. It runs in the background and never fails the shop's own request.
const FEEDS = { a: "/api/public/availability.json", b: "/api/public/slots.json" };
const WRITES = {
  a: ["/api/demo-owner/stock", "/api/reservations", "/admin/stock"],
  b: ["/api/appointments", "/admin/slots"],
};

export const changesFeed = (mode, method, path) => method === "POST" && (WRITES[mode] || []).includes(path);

export async function tellW3gent(request, env, ctx, res) {
  const mode = env.MODE;
  if (!env.SITE_ORIGIN || !FEEDS[mode] || !res.ok || !changesFeed(mode, request.method, new URL(request.url).pathname)) return res;
  const body = await res.clone().json().catch(() => null);
  // A repeat of a request already done changed nothing.
  if (!body?.ok || body.alreadyProcessed) return res;
  const ping = fetch(`${env.W3GENT_ORIGIN || "https://w3gent.vercel.app"}/api/public/changed`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ feed: env.SITE_ORIGIN + FEEDS[mode] }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (ctx?.waitUntil) ctx.waitUntil(ping);
  return res;
}
