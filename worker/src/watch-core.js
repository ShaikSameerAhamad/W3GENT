// Watches, the pure parts: the condition subset (one numeric field, five comparisons), reading one
// item from a provider's declared feed, cadence, backoff, staleness and the dedupe key. Shared by
// the Worker's drafts and every-minute checks, and by the browser's recheck (same rules).
export const OPS = { gt: ">", gte: ">=", equals: "==", lte: "<=", lt: "<" };
export const CADENCES = [60, 300, 900, 3600];
const NUMERIC = new Set(["integer", "number"]);
const MAX_BACKOFF_S = 3600;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function parseCondition(value, watchDecl) {
  const bad = { ok: false, reason: "invalid_watch" };
  if (!isObj(value) || Object.keys(value).some((k) => !["field", "op", "value"].includes(k))) return bad;
  if (typeof value.field !== "string" || !Object.hasOwn(OPS, value.op) || typeof value.value !== "number" || !Number.isFinite(value.value)) return bad;
  const field = (watchDecl?.safe_fields || []).find((f) => f.name === value.field);
  if (!field || !NUMERIC.has(field.type)) return { ok: false, reason: "field_not_watchable" };
  return { ok: true, condition: { field: value.field, op: value.op, value: value.value } };
}

export function evaluate(condition, observed) {
  const v = condition.value;
  switch (condition.op) {
    case "gt":
      return observed > v;
    case "gte":
      return observed >= v;
    case "equals":
      return observed === v;
    case "lte":
      return observed <= v;
    case "lt":
      return observed < v;
    default:
      return false;
  }
}

const text = (v) => (v === undefined || v === null ? null : String(v).slice(0, 100));

// A feed is an array of items, { items: [...] }, or a JSON Feed (jsonfeed.org): there an item is
// named by its `id`, its numbers are in `_w3gent` (the format's custom extension) and
// date_modified is the source time. Nothing else of a JSON Feed item is read.
export function feedItems(feed) {
  const items = Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : null;
  if (!items) return null;
  if (!(typeof feed.version === "string" && feed.version.startsWith("https://jsonfeed.org/version/"))) return { items, top: Array.isArray(feed) ? {} : feed };
  return {
    top: {},
    items: items.filter(isObj).map((it) => {
      const own = isObj(it._w3gent) ? it._w3gent : {};
      return { ...own, id: it.id, ...(it.date_modified === undefined ? {} : { updatedAt: it.date_modified }) };
    }),
  };
}

// A plain feed may carry revision and updatedAt for all its items. Parsed once and indexed
// by item key, so many watches on one feed cost one parse.
export function indexFeed(feedText, itemKey) {
  let feed;
  try {
    feed = JSON.parse(feedText);
  } catch {
    return { ok: false, reason: "invalid_feed" };
  }
  const list = feedItems(feed);
  if (!list) return { ok: false, reason: "invalid_feed" };
  const byKey = new Map();
  for (const it of list.items) {
    if (isObj(it) && it[itemKey] !== undefined && !byKey.has(String(it[itemKey]))) byKey.set(String(it[itemKey]), it);
  }
  return { ok: true, top: list.top, byKey };
}

export function readFeedItem(feedText, itemKey, itemValue, field) {
  return itemFrom(indexFeed(feedText, itemKey), itemValue, field);
}

export function itemFrom(index, itemValue, field) {
  if (!index.ok) return index;
  const item = index.byKey.get(String(itemValue));
  if (!item) return { ok: false, reason: "item_not_found" };
  const value = item[field];
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, reason: "field_missing" };
  const top = index.top;
  const time = item.updatedAt ?? top.updatedAt;
  return { ok: true, value, revision: text(item.revision ?? top.revision), sourceTime: typeof time === "string" ? time.slice(0, 40) : null };
}

export const validCadence = (seconds, minPoll) => CADENCES.includes(seconds) && seconds >= Number(minPoll || 60);

export function nextDue(nowMs, cadence, failures) {
  const delay = failures > 0 ? Math.min(cadence * 2 ** Math.min(failures, 5), Math.max(cadence, MAX_BACKOFF_S)) : cadence;
  return new Date(nowMs + delay * 1000).toISOString();
}

// W3GENT can't vouch for the current value when it hasn't had a good read for three cadences.
export const isStale = (lastOkAt, cadence, nowMs) => !lastOkAt || nowMs - Date.parse(lastOkAt) > 3 * cadence * 1000;

export const dedupeKey = ({ revision, sourceTime, checkedAt }) => (revision != null ? "rev:" + revision : sourceTime != null ? "time:" + sourceTime : "check:" + checkedAt);

export function describe({ providerName, itemValue, field, op, value }) {
  const condition = `${field} ${OPS[op] ?? op} ${value}`;
  return { title: `${providerName}: ${itemValue} ${condition}`, condition };
}
