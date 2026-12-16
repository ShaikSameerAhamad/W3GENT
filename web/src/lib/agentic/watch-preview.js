// Previewing a provider's declared watchable feed in this browser (after consent), so the person
// picks a real item and sees its current values. Only the declared safe fields are shown.
import { feedItems } from "./feed.js";

export const PREVIEW_PURPOSE = "read its public feed to show what can be watched";
const MAX_BYTES = 262144;
const MAX_ITEMS = 200;

export async function previewFeed(watchDecl, { ask, fetchImpl = (...a) => fetch(...a) }) {
  const origin = new URL(watchDecl.feed_url).origin;
  if (!(await ask(origin, PREVIEW_PURPOSE))) return { ok: false, reason: "consent_denied" };
  let text;
  try {
    const r = await fetchImpl(watchDecl.feed_url, { credentials: "omit", cache: "no-store" });
    if (!r.ok) return { ok: false, reason: "feed_unavailable" };
    text = await r.text();
  } catch {
    return { ok: false, reason: "feed_unavailable" };
  }
  if (new TextEncoder().encode(text).length > MAX_BYTES) return { ok: false, reason: "invalid_feed" };
  let feed;
  try {
    feed = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid_feed" };
  }
  const parsed = feedItems(feed);
  const items = parsed?.items;
  if (!items) return { ok: false, reason: "invalid_feed" };
  // Only the feed's own currency code and update time leave its top level (Compare's Price row).
  const top = {};
  if (typeof parsed.top?.currency === "string" && /^[A-Z]{3}$/.test(parsed.top.currency)) top.currency = parsed.top.currency;
  if (typeof parsed.top?.updatedAt === "string" && !Number.isNaN(Date.parse(parsed.top.updatedAt))) top.updatedAt = parsed.top.updatedAt;
  const safe = (watchDecl.safe_fields || []).map((f) => f.name);
  const out = [];
  for (const it of items) {
    if (out.length >= MAX_ITEMS) break;
    if (!it || typeof it !== "object" || it[watchDecl.item_key] === undefined || it[watchDecl.item_key] === null) continue;
    const values = {};
    for (const name of safe) if (["number", "string", "boolean"].includes(typeof it[name])) values[name] = it[name];
    out.push({ key: String(it[watchDecl.item_key]).slice(0, 100), values });
  }
  return { ok: true, items: out, top };
}
