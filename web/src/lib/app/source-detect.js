// New wait's one address box: what an address is, asked of W3GENT's server before anything is set up.
// A site that declares a feed; else a WooCommerce product page; else neither, with the reason.
import { originOf } from "./wait.js";

const json = (r) => r.json().catch(() => null);

export async function detectSource(input, fetchImpl = (...a) => fetch(...a)) {
  const origin = originOf(input);
  if (!origin) return { kind: "none", reason: "address" };
  const text = String(input).trim();
  let d = null;
  try {
    const r = await fetchImpl("/api/public/watchable?origin=" + encodeURIComponent(origin) + "&items=1");
    d = r.ok ? await json(r) : null;
  } catch {
    d = null;
  }
  if (!d?.ok) return { kind: "none", reason: "unavailable" };
  if (d.feeds?.length) return { kind: "feed", provider: d.provider, feeds: d.feeds, items: d.feeds[0].items ?? [] };
  // Only an address with a path can be a product page.
  const url = /^https?:\/\//i.test(text) ? text : "https://" + text;
  if (new URL(url).pathname.length > 1) {
    try {
      const r = await fetchImpl("/api/watches/shop/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, field: "in_stock", op: "equals", value: 1, cadence: 900 }) });
      const s = r.ok ? await json(r) : null;
      if (s?.ok && s.draft) return { kind: "woo", url, product: s.draft };
    } catch {}
  }
  return { kind: "none", reason: "not_watchable" };
}
