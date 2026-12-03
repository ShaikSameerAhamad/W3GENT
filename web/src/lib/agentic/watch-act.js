// Acting on a watch alert, in the browser: recheck the provider's public feed (after consent)
// before offering anything, and prefill the provider's follow-up action with the watched item.
// readFeedItem/evaluate are the browser's copies of the Worker's watch-core rules; a test
// keeps them identical on the same feeds.
export const RECHECK_PURPOSE = "recheck its public feed before anything is offered";
const MAX_BYTES = 262144;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v) => (v === undefined || v === null ? null : String(v).slice(0, 100));

export function readFeedItem(feedText, itemKey, itemValue, field) {
  let feed;
  try {
    feed = JSON.parse(feedText);
  } catch {
    return { ok: false, reason: "invalid_feed" };
  }
  const items = Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : null;
  if (!items) return { ok: false, reason: "invalid_feed" };
  const item = items.find((it) => isObj(it) && it[itemKey] !== undefined && String(it[itemKey]) === String(itemValue));
  if (!item) return { ok: false, reason: "item_not_found" };
  const value = item[field];
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, reason: "field_missing" };
  const top = Array.isArray(feed) ? {} : feed;
  const time = item.updatedAt ?? top.updatedAt;
  return { ok: true, value, revision: text(item.revision ?? top.revision), sourceTime: typeof time === "string" ? time.slice(0, 40) : null };
}

export function evaluate({ op, value: v }, observed) {
  return op === "gt" ? observed > v : op === "gte" ? observed >= v : op === "equals" ? observed === v : op === "lte" ? observed <= v : op === "lt" ? observed < v : false;
}

export async function recheck(watch, { ask, fetchImpl = (...a) => fetch(...a) }) {
  if (!(await ask(new URL(watch.feedUrl).origin, RECHECK_PURPOSE))) return { ok: false, reason: "consent_denied" };
  let body;
  try {
    const r = await fetchImpl(watch.feedUrl, { credentials: "omit", cache: "no-store" });
    if (!r.ok) return { ok: false, reason: "feed_unavailable" };
    body = await r.text();
  } catch {
    return { ok: false, reason: "feed_unavailable" };
  }
  if (new TextEncoder().encode(body).length > MAX_BYTES) return { ok: false, reason: "invalid_feed" };
  const item = readFeedItem(body, watch.itemKey, watch.itemValue, watch.field);
  if (!item.ok) return item;
  return { ok: true, value: item.value, trueNow: evaluate(watch, item.value), sourceTime: item.sourceTime, revision: item.revision };
}

export function prefillArgs(schema, watch) {
  return schema?.properties && Object.hasOwn(schema.properties, watch.itemKey) ? { [watch.itemKey]: watch.itemValue } : {};
}
