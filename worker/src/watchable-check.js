// "Test my feed" (differentiator 5): what stands between a site and being watchable, in order,
// stopping at the first failure. Uses W3GENT's own declaration parser and feed rules, so a pass
// means W3GENT can watch it. Never returns a feed's values. Also served as community/watchable/.
import { safeFetchText } from "./safe-fetch.js";
import { fetchDeclaration } from "./declaration.js";
import { feedItems } from "./watch-core.js";

const FEED_BYTES = 262144;
// Up to four reads in one check, inside the 25 s W3GENT's page waits.
const TIMEOUT_MS = 5000;
const MAX_FEEDS = 3;
const ORIGIN = "https://w3gent.vercel.app";
const FIELD = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function fetchPublicFeed(url, { allowLoopback = false, fetchImpl, timeoutMs } = {}) {
  return safeFetchText(url, { maxBytes: FEED_BYTES, allowLoopback, headers: { origin: ORIGIN, accept: "application/json" }, ...(fetchImpl ? { fetchImpl } : {}), ...(timeoutMs ? { timeoutMs } : {}) });
}

function parseItems(text) {
  let feed;
  try {
    feed = JSON.parse(text);
  } catch {
    return null;
  }
  const items = feedItems(feed)?.items.filter(isObj);
  return items?.length ? items : null;
}

// What a watch block could use: a key is a text field every item has with a different value; a safe
// field is a number every item has.
export function feedFields(text) {
  const items = parseItems(text);
  if (!items) return null;
  const names = Object.keys(items[0]).filter((n) => FIELD.test(n));
  return {
    items: items.length,
    keys: names.filter((n) => items.every((it) => typeof it[n] === "string") && new Set(items.map((it) => it[n])).size === items.length),
    numericFields: names.filter((n) => items.every((it) => Number.isFinite(it[n]))),
  };
}

const UNREAD = {
  not_found: "There is nothing at that address (404).",
  redirects: "It redirects. Use the file's final address.",
  too_large: "It is over the size limit.",
  unsafe_url: "It isn't a public https address.",
};

export async function checkWatchable(origin, { allowLoopback = false, fetchImpl } = {}) {
  const checks = [];
  const step = (id, label, pass, fix, action) => {
    checks.push({ id, label, pass, ...(pass ? {} : { fix }), ...(action ? { action } : {}) });
    return pass;
  };
  let skipped = 0;
  const done = () => ({ ok: checks.every((c) => c.pass), checks, ...(skipped ? { skipped } : {}) });

  const got = await fetchDeclaration(origin, { allowLoopback, timeoutMs: TIMEOUT_MS, ...(fetchImpl ? { fetchImpl } : {}) });
  const why = got.status === "none" ? "Publish a file at /.well-known/w3gent.json." : got.status === "unavailable" ? "It couldn't be read just now. Check the site is up and try again." : `It isn't a valid declaration (${got.reason}). ${UNREAD[got.reason] ?? "Make one with the generator."}`;
  if (!step("declaration", "A valid /.well-known/w3gent.json", got.status === "declared", why)) return done();
  const d = got.declaration;
  if (!step("provider", "It names this site", d.provider.origin === origin, `Set provider.origin to ${origin}.`)) return done();
  const watchable = Object.values(d.capabilities).filter((c) => c.effect === "read" && c.watch);
  if (!step("watch", "A read action with a watch block", watchable.length > 0, "Add a watch block to one of your read actions.")) return done();

  skipped = Math.max(0, watchable.length - MAX_FEEDS);
  for (const c of watchable.slice(0, MAX_FEEDS)) {
    const w = c.watch;
    const at = (id, label, pass, fix) => step(id, label, pass, fix, c.actionName);
    const read = await fetchPublicFeed(w.feed_url, { allowLoopback, fetchImpl, timeoutMs: TIMEOUT_MS });
    if (!at("feed", "The feed can be read (at most 256 KB, no redirect)", read.ok, UNREAD[read.reason] ?? "It couldn't be read just now.")) break;
    if (!at("cors", "The feed is open to browsers (CORS *)", read.headers?.get?.("access-control-allow-origin") === "*", "Serve it with Access-Control-Allow-Origin: *")) break;
    const items = parseItems(read.text);
    if (!at("shape", "JSON with at least one item", Boolean(items), 'Serve a JSON array, { "items": [...] }, or a JSON Feed.')) break;
    const keys = items.map((it) => it[w.item_key]);
    const named = keys.every((k) => (typeof k === "string" && k.length > 0 && k.length <= 100) || Number.isFinite(k)) && new Set(keys.map(String)).size === keys.length;
    if (!at("keys", `Every item has its own "${w.item_key}"`, named, `Give every item a "${w.item_key}" that no other item has.`)) break;
    const numeric = w.safe_fields.filter((f) => f.type === "integer" || f.type === "number").map((f) => f.name);
    // A field may be missing from some items, but it must be a number wherever it is, and be somewhere.
    const bad = numeric.filter((n) => !items.some((it) => it[n] !== undefined) || items.some((it) => it[n] !== undefined && !Number.isFinite(it[n])));
    if (!at("numbers", "The watched fields are numbers", numeric.length > 0 && !bad.length, numeric.length ? `Not a number in the feed: ${bad.join(", ")}.` : "Declare at least one integer or number field.")) break;
  }
  return done();
}
