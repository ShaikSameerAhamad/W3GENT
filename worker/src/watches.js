// Watches on providers' declared public feeds, per workspace. A draft and an activation both
// re-read the provider's declaration and the feed itself (the feed URL comes only from the
// declaration); activation records the current truth as the baseline, so only a later
// false→true transition alerts. The every-minute checks are in watch-run.js.
import { base64url } from "./crypto.js";
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { safeFetchText } from "./safe-fetch.js";
import { feedItems } from "./watch-core.js";
import { fetchDeclaration, reuseFor, exactOrigin } from "./declaration.js";
import { hashId } from "./crypto.js";
import { loopback } from "./capabilities.js";
import { checkSiteFiles } from "./site-check.js";
import { newPairId, pairPartner } from "./watch-pairs.js";
import { parseCondition, evaluate, readFeedItem, validCadence, isStale, describe, CADENCES, OPS } from "./watch-core.js";
import { parseShopUrl, shopFeedUrl, shopFeed, shopDescribe } from "./watch-sources.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => Number(env?.[name] || fallback);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const FEED_MAX_BYTES = 262144;
const ORIGIN = "https://w3gent.vercel.app";
const BODY_KEYS = ["capabilityId", "itemValue", "field", "op", "value", "cadence"];
const EXTERNAL_KEYS = ["provider", "actionName", "item", "field", "op", "value", "cadence", "requestedBy", "tell"];
const ACTION = /^[a-z][a-z0-9_]{0,63}$/;
const hostOf = (origin) => (origin ? new URL(origin).host : null);

export async function fetchFeed(url, env, { fetchImpl } = {}) {
  return safeFetchText(url, { maxBytes: FEED_MAX_BYTES, allowLoopback: loopback(env), headers: { origin: ORIGIN, accept: "application/json" }, ...(fetchImpl ? { fetchImpl } : {}) });
}

export function toWatch(r, nowMs = Date.now()) {
  return {
    id: r.id,
    siteId: r.site_id || null,
    capabilityId: r.capability_id || null,
    requestedBy: hostOf(r.requested_by),
    pairId: r.pair_id ?? null,
    // The site that is told when this fires, if the visitor ticked it.
    tells: hostOf(r.callback_url),
    provider: { name: r.provider_name, origin: r.origin },
    actionName: r.action_name,
    followupAction: r.followup_action,
    feedUrl: r.feed_url,
    itemKey: r.item_key,
    itemValue: r.item_value,
    field: r.field,
    op: r.op,
    value: r.value,
    cadence: r.cadence,
    status: r.status,
    lastMatch: Boolean(r.last_match),
    lastValue: r.last_value,
    lastRevision: r.last_revision,
    lastSourceTime: r.last_source_time,
    lastCheckedAt: r.last_checked_at,
    lastOkAt: r.last_ok_at,
    failures: Number(r.failures),
    lastError: r.last_error,
    stale: r.status === "active" && isStale(r.last_ok_at, r.cadence, nowMs),
    dueAt: r.due_at,
    createdAt: r.created_at,
    // 'declared' (the provider's own file) or 'woocommerce' (a shop that published nothing).
    source: r.source || "declared",
    pageUrl: r.page_url ?? null,
    itemName: r.item_name ?? null,
    currency: r.currency ?? null,
    minorUnit: r.minor_unit ?? null,
    describe: watchDescribe(r),
  };
}

// The words for a watch row: a shop watch in plain words with its currency, others as declared.
export const watchDescribe = (r) =>
  r.source === "woocommerce"
    ? shopDescribe({ providerName: r.provider_name, itemName: r.item_name || r.item_value, field: r.field, op: r.op, value: r.value, currency: r.currency ?? null, unit: r.minor_unit ?? null })
    : describe({ providerName: r.provider_name, itemValue: r.item_value, field: r.field, op: r.op, value: r.value });

// Open 3: shops that published no W3GENT file, read from WooCommerce's public Store API.
export const SHOP_LABEL = "Not declared by this shop";
export const SHOP_RECEIPT = "No receipt: you finish on the shop's page.";
const SHOP_KEYS = ["url", "field", "op", "value", "cadence"];
const SHOP_CADENCES = [900, 3600];
export const SHOP_ACTION = "woocommerce_product";
const shopFields = { safe_fields: [{ name: "price", type: "number" }, { name: "in_stock", type: "integer" }] };
const wwwToggle = (origin) => {
  const u = new URL(origin);
  u.hostname = u.hostname.startsWith("www.") ? u.hostname.slice(4) : "www." + u.hostname;
  return u.origin;
};
// Shops that asked not to be watched: exact origins, comma-separated, in env BLOCKED_SHOP_ORIGINS.
export const blockedShop = (env, origin) =>
  String(env?.BLOCKED_SHOP_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean)
    .some((o) => o === origin || o === wwwToggle(origin));

function shopBody(b) {
  if (!isObj(b) || Object.keys(b).some((k) => !SHOP_KEYS.includes(k))) return null;
  if (typeof b.url !== "string" || b.url.length > 2000 || !["price", "in_stock"].includes(b.field) || !Object.hasOwn(OPS, b.op)) return null;
  if (typeof b.value !== "number" || !Number.isFinite(b.value) || b.value < 0 || !SHOP_CADENCES.includes(b.cadence)) return null;
  // Stock is in stock (1) or not (0), nothing in between.
  if (b.field === "in_stock" && !(b.op === "equals" && (b.value === 0 || b.value === 1))) return null;
  return b;
}

// Reads the product now. The shop's own declaration wins if it has one. A shop whose address
// redirects to (or from) www is read there instead, once; no other redirect is followed.
async function resolveShop(b, env) {
  const page = parseShopUrl(b.url, { allowLoopback: loopback(env) });
  if (!page) return err("not_a_product_page", 422);
  if (blockedShop(env, page.origin)) return err("blocked", 403);
  let origin = page.origin;
  let got = await fetchFeed(shopFeedUrl({ origin, slug: page.slug }), env);
  if (!got.ok && got.reason === "redirects" && !loopback(env)) {
    const other = wwwToggle(origin);
    const again = await fetchFeed(shopFeedUrl({ origin: other, slug: page.slug }), env);
    if (again.ok) [origin, got] = [other, again];
  }
  const fetched = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
  if (fetched.status === "declared" && fetched.declaration.provider.origin === origin) return err("declared", 409);
  if (!got.ok) return err("not_readable", 502);
  const read = shopFeed(got.text, page.slug, origin);
  if (!read.ok) return read.reason === "price_range" ? err("price_range", 422) : read.reason === "not_found" ? err("product_not_found", 422) : err("not_readable", 502);
  const cond = parseCondition({ field: b.field, op: b.op, value: b.value }, shopFields);
  if (!cond.ok) return err("invalid_watch", 400);
  const item = readFeedItem(read.feed, "slug", page.slug, b.field);
  if (!item.ok) return err("not_readable", 502);
  const providerName = new URL(origin).host;
  const trueNow = evaluate(cond.condition, item.value);
  return {
    draft: {
      provider: { name: providerName, origin },
      item: page.slug,
      itemName: read.name,
      pageUrl: read.pageUrl,
      currency: read.currency,
      field: cond.condition.field,
      op: cond.condition.op,
      value: cond.condition.value,
      cadence: b.cadence,
      current: { value: item.value, revision: null, sourceTime: null },
      trueNow,
      followupAction: null,
      source: "woocommerce",
      label: SHOP_LABEL,
      receipt: SHOP_RECEIPT,
      unit: read.unit,
      describe: shopDescribe({ providerName, itemName: read.name, ...cond.condition, currency: read.currency, unit: read.unit }),
    },
    row: { origin, slug: page.slug, cond: cond.condition, item, trueNow, providerName, read, cadence: b.cadence },
  };
}

async function shopDraft(db, ws, request, now, env) {
  const b = shopBody(await request.json().catch(() => null));
  if (!b) return err("invalid_watch", 400);
  if (!(await draftAllowed(db, ws, now, env))) return err("rate_limited", 429);
  const r = await resolveShop(b, env);
  return r instanceof Response ? r : json({ ok: true, draft: r.draft });
}

async function shopCreate(db, ws, request, now, env) {
  const b = shopBody(await request.json().catch(() => null));
  if (!b) return err("invalid_watch", 400);
  if (!(await draftAllowed(db, ws, now, env))) return err("rate_limited", 429);
  const r = await resolveShop(b, env);
  if (r instanceof Response) return r;
  const { origin, slug, cond, item, trueNow, providerName, read, cadence } = r.row;
  const same = await db
    .prepare("SELECT * FROM watches WHERE workspace_id=? AND source='woocommerce' AND origin=? AND item_value=? AND field=? AND op=? AND value=? AND status IN ('active','paused') ORDER BY created_at LIMIT 1")
    .bind(ws.id, origin, slug, cond.field, cond.op, cond.value)
    .first();
  if (same) {
    if (same.status === "paused") {
      await db.prepare("UPDATE watches SET status='active', due_at=? WHERE id=?").bind(now, same.id).run();
      await recordActivity(db, ws.id, "watch.resumed", { watch: same.id }, now);
    }
    return json({ ok: true, existing: true, ...(same.status === "paused" ? { resumed: true } : {}), watch: toWatch(await own(db, ws, same.id), Date.parse(now)) });
  }
  const shops = await db.prepare("SELECT COUNT(*) AS n FROM watches WHERE workspace_id=? AND source='woocommerce'").bind(ws.id).first();
  if (Number(shops.n) >= limit(env, "WS_MAX_SHOP_WATCHES", 5)) return err("too_many", 429);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM watches WHERE workspace_id=?").bind(ws.id).first();
  if (Number(n.n) >= limit(env, "WS_MAX_WATCHES", 20)) return err("too_many_watches", 409);
  if (!(await writeAllowed(db, ws, now, env))) return err("rate_limited", 429);
  const id = "wat_" + hex(6);
  const dueAt = new Date(Date.parse(now) + cadence * 1000).toISOString();
  await db
    .prepare(
      "INSERT INTO watches(id, workspace_id, site_id, capability_id, origin, provider_name, action_name, followup_action, feed_url, item_key, item_value, field, op, value, cadence, status, last_match, last_value, last_revision, last_source_time, last_checked_at, last_ok_at, failures, due_at, created_at, source, page_url, item_name, currency, minor_unit) " +
        "VALUES(?,?,'','',?,?,?,NULL,?,'slug',?,?,?,?,?,'active',?,?,NULL,NULL,?,?,0,?,?,'woocommerce',?,?,?,?)",
    )
    .bind(id, ws.id, origin, providerName, SHOP_ACTION, shopFeedUrl({ origin, slug }), slug, cond.field, cond.op, cond.value, cadence, trueNow ? 1 : 0, item.value, now, now, dueAt, now, read.pageUrl, read.name, read.currency, read.unit)
    .run();
  await recordActivity(db, ws.id, "watch.activated", { watch: id, origin, source: "woocommerce", condition: shopDescribe({ providerName, itemName: read.name, ...cond, currency: read.currency, unit: read.unit }).condition }, now);
  return json({ ok: true, watch: toWatch(await own(db, ws, id), Date.parse(now)) });
}
// The single watch and its alert carry Drift Guard's fingerprints; the list doesn't (snapshots are big).
const withDrift = (w, now) => {
  let drift = null;
  try {
    drift = w.drift ? JSON.parse(w.drift) : null;
  } catch {}
  return { ...toWatch(w, Date.parse(now)), drift };
};
const toEvent = (r) => ({ id: r.id, watchId: r.watch_id, observed: r.observed, revision: r.revision, sourceTime: r.source_time, createdAt: r.created_at, pushedAt: r.pushed_at, seenAt: r.seen_at, pairSecondary: Boolean(r.pair_secondary) });
// An alert with its latest outcome, so its page stays locked after a reload.
async function withAttempt(db, ws, e) {
  const a = await db.prepare("SELECT status, provider_reference FROM action_attempts WHERE watch_event_id=? AND workspace_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(e.id, ws.id).first();
  return { ...toEvent(e), latestAttempt: a ? { status: a.status, providerReference: a.provider_reference } : null };
}

// The declared watchable actions of a declaration: reads with a watch block.
const watchable = (declaration) => Object.values(declaration.capabilities).filter((c) => c.effect === "read" && c.watch);

// Everything a draft and an activation check, fresh from the provider: the declaration at origin
// (it must name origin itself), the action's watch block, the condition, the cadence and the
// feed's item. `actionName` null means "the provider's only watchable action". Returns
// { draft, row } or a Response.
async function resolveSource({ origin, actionName, networkUrl = null, effect = "read" }, b, env) {
  const fetched = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
  if (fetched.status === "unavailable") return err("declaration_unavailable", 503);
  if (fetched.status !== "declared" || fetched.declaration.provider.origin !== origin) return err("not_watchable", 409);
  let name = actionName;
  if (!name) {
    const all = watchable(fetched.declaration);
    if (all.length !== 1) return err("not_watchable", 422);
    name = all[0].actionName;
  }
  const allowed = reuseFor({ actionName: name, effect }, fetched, networkUrl ?? fetched.declaration.provider.networkUrl);
  const entry = allowed.basis === "declared" && effect === "read" ? fetched.declaration.capabilities[name] : null;
  if (!entry?.watch) return err("not_watchable", 409);
  const cond = parseCondition({ field: b.field, op: b.op, value: b.value }, entry.watch);
  if (!cond.ok) return err(cond.reason, cond.reason === "invalid_watch" ? 400 : 422);
  // No cadence asked for (a watch started from another site): as often as the provider allows.
  const cadence = b.cadence ?? CADENCES.find((c) => c >= Number(entry.watch.min_poll_interval_seconds || 60)) ?? CADENCES[CADENCES.length - 1];
  if (!validCadence(cadence, entry.watch.min_poll_interval_seconds)) return err("cadence_too_short", 422);
  const got = await fetchFeed(entry.watch.feed_url, env);
  if (!got.ok) return err("feed_unavailable", 502);
  const item = readFeedItem(got.text, entry.watch.item_key, b.itemValue, b.field);
  if (!item.ok) return item.reason === "item_not_found" ? err("item_not_found", 422) : item.reason === "field_missing" ? err("field_not_watchable", 422) : err("feed_unavailable", 502);
  const providerName = fetched.declaration.provider.name;
  const trueNow = evaluate(cond.condition, item.value);
  const d = describe({ providerName, itemValue: b.itemValue, ...cond.condition });
  return {
    draft: {
      provider: { name: providerName, origin },
      item: b.itemValue,
      field: cond.condition.field,
      op: cond.condition.op,
      value: cond.condition.value,
      cadence,
      current: { value: item.value, revision: item.revision, sourceTime: item.sourceTime },
      trueNow,
      followupAction: entry.watch.followup_action ?? null,
      describe: d,
    },
    row: { entry, actionName: name, cond: cond.condition, item, trueNow, providerName, cadence, itemValue: b.itemValue, declarationHash: fetched.sha256 ?? null, networkUrl: networkUrl ?? fetched.declaration.provider.networkUrl ?? null },
  };
}

const validItem = (v) => typeof v === "string" && v.length > 0 && v.length <= 100;

// A body from W3GENT's own app: a capability record of this workspace.
function appBody(b) {
  if (!isObj(b) || Object.keys(b).some((k) => !BODY_KEYS.includes(k)) || typeof b.capabilityId !== "string" || !validItem(b.itemValue) || !Number.isInteger(b.cadence)) return null;
  return b;
}

// A body from W3GENT's start_watch window: the provider's origin and who asked (both exact origins).
function externalBody(b, env) {
  const allowLoopback = loopback(env);
  if (!isObj(b) || Object.keys(b).some((k) => !EXTERNAL_KEYS.includes(k))) return null;
  if (!exactOrigin(b.provider, { allowLoopback })) return null;
  // No requestedBy: the visitor followed a <w3gent-watch> link. No caller is claimed or told.
  if (b.requestedBy === undefined ? b.tell !== undefined : !exactOrigin(b.requestedBy, { allowLoopback })) return null;
  if (b.actionName !== undefined && !(typeof b.actionName === "string" && ACTION.test(b.actionName))) return null;
  if (!validItem(b.item) || (b.cadence !== undefined && !Number.isInteger(b.cadence)) || (b.tell !== undefined && typeof b.tell !== "boolean")) return null;
  return { ...b, itemValue: b.item };
}

async function resolveApp(db, ws, b, env) {
  const cap = await db.prepare("SELECT * FROM capabilities WHERE id=? AND workspace_id=?").bind(b.capabilityId, ws.id).first();
  if (!cap) return err("capability_not_found", 404);
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(cap.site_id, ws.id).first();
  if (!site) return err("capability_not_found", 404);
  const r = await resolveSource({ origin: site.origin, actionName: cap.action_name, networkUrl: site.network_url, effect: cap.effect }, b, env);
  if (r instanceof Response) return r;
  return { ...r, link: { siteId: site.id, capabilityId: cap.id }, origin: site.origin, site };
}

// A watch started elsewhere links to this workspace's own records of the same provider network
// and action when they exist; otherwise it is unlinked ('' ids, null in the API).
async function resolveExternal(db, ws, b, env) {
  const r = await resolveSource({ origin: b.provider, actionName: b.actionName ?? null }, b, env);
  if (r instanceof Response) return r;
  const cap = await db
    .prepare("SELECT c.id AS cap_id, s.id AS site_id FROM capabilities c JOIN sites s ON s.id=c.site_id WHERE c.workspace_id=? AND s.workspace_id=? AND s.origin=? AND c.action_name=? ORDER BY c.rowid LIMIT 1")
    .bind(ws.id, ws.id, b.provider, r.row.actionName)
    .first();
  return { ...r, link: cap ? { siteId: cap.site_id, capabilityId: cap.cap_id } : { siteId: "", capabilityId: "" }, origin: b.provider, requestedBy: b.requestedBy };
}

// Where the calling site asks to hear that its watch fired, from its own declaration only. Any
// doubt (unreadable, invalid, another origin's file) means nobody is told.
async function callbackEndpoint(origin, env) {
  const fetched = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
  const d = fetched.declaration;
  return d && d.provider.origin === origin ? (d.events?.endpoint ?? null) : null;
}
const newRef = () => "cbr_" + base64url(crypto.getRandomValues(new Uint8Array(32)));

// Alerts still waiting to be sent belong to the callback that was ticked when they fired: when it
// is stopped or replaced they are dropped, never sent to someone else or under a new reference.
const dropPending = (db, watchId, now) => db.prepare("UPDATE watch_events SET callback_done_at=? WHERE watch_id=? AND callback_done_at IS NULL").bind(now, watchId);

const day = (now) => utcDay(Date.parse(now));
// Each draft or activation makes up to two outbound fetches, so both share a daily allowance.
const draftAllowed = async (db, ws, now, env) => (await hit(db, `wdraft:${day(now)}`, ws.id, limit(env, "WS_WATCH_DRAFTS_DAY", 100), day(now))).ok;
const writeAllowed = async (db, ws, now, env) => (await hit(db, `wwatch:${day(now)}`, ws.id, limit(env, "WS_WATCH_WRITES_DAY", 50), day(now))).ok;

async function draft(db, ws, request, now, env, external) {
  const raw = await request.json().catch(() => null);
  const b = external ? externalBody(raw, env) : appBody(raw);
  if (!b) return err("invalid_watch", 400);
  if (!(await draftAllowed(db, ws, now, env))) return err("rate_limited", 429);
  const r = external ? await resolveExternal(db, ws, b, env) : await resolveApp(db, ws, b, env);
  if (r instanceof Response) return r;
  if (!external) return json({ ok: true, draft: r.draft });
  const endpoint = b.requestedBy ? await callbackEndpoint(b.requestedBy, env) : null;
  return json({ ok: true, draft: { ...r.draft, tell: endpoint ? { host: new URL(b.requestedBy).host } : null } });
}

async function create(db, ws, request, now, env, external, retried = null, given = null) {
  const raw = given ?? retried ?? (await request.json().catch(() => null));
  const b = external ? externalBody(raw, env) : appBody(raw);
  if (!b) return err("invalid_watch", 400);
  if (!retried && !(await draftAllowed(db, ws, now, env))) return err("rate_limited", 429);
  const r = external ? await resolveExternal(db, ws, b, env) : await resolveApp(db, ws, b, env);
  if (r instanceof Response) return r;
  const { entry, actionName, cond, item, trueNow, providerName, cadence, itemValue } = r.row;
  const endpoint = external && b.requestedBy && b.tell === true ? await callbackEndpoint(b.requestedBy, env) : null;
  if (external) {
    const same = await db
      .prepare("SELECT * FROM watches WHERE workspace_id=? AND origin=? AND action_name=? AND item_value=? AND field=? AND op=? AND value=? AND status IN ('active','paused') AND pair_id IS NULL ORDER BY created_at LIMIT 1")
      .bind(ws.id, r.origin, actionName, itemValue, cond.field, cond.op, cond.value)
      .first();
    if (same) {
      // The visitor confirmed watching it in W3GENT's window, so a paused copy is resumed;
      // a withdrawn one doesn't count, and a fresh watch is started below.
      if (same.status === "paused") {
        await db.prepare("UPDATE watches SET status='active', due_at=? WHERE id=?").bind(now, same.id).run();
        await recordActivity(db, ws.id, "watch.resumed", { watch: same.id, ...(r.requestedBy ? { via: new URL(r.requestedBy).host } : {}) }, now);
      }
      // Ticking it now adds the callback; the same endpoint keeps its reference. Not ticking changes nothing.
      let callbackRef;
      if (endpoint) {
        callbackRef = same.callback_url === endpoint ? same.callback_ref : newRef();
        const update = db.prepare("UPDATE watches SET callback_url=?, callback_ref=? WHERE id=?").bind(endpoint, callbackRef, same.id);
        await db.batch(same.callback_url === endpoint ? [update] : [update, dropPending(db, same.id, now)]);
      }
      return json({ ok: true, existing: true, ...(same.status === "paused" ? { resumed: true } : {}), ...(callbackRef ? { callbackRef } : {}), watch: toWatch(await own(db, ws, same.id), Date.parse(now)) });
    }
  }
  const n = await db.prepare("SELECT COUNT(*) AS n FROM watches WHERE workspace_id=?").bind(ws.id).first();
  if (Number(n.n) >= limit(env, "WS_MAX_WATCHES", 20)) return err("too_many_watches", 409);
  if (!(await writeAllowed(db, ws, now, env))) return err("rate_limited", 429);
  const id = "wat_" + hex(6);
  const due = new Date(Date.parse(now) + cadence * 1000).toISOString();
  const drift = await driftAtStart(db, ws, r, env, now);
  const inserted = await db
    .prepare(
      "INSERT INTO watches(id, workspace_id, site_id, capability_id, origin, provider_name, action_name, followup_action, feed_url, item_key, item_value, field, op, value, cadence, status, last_match, last_value, last_revision, last_source_time, last_checked_at, last_ok_at, failures, due_at, created_at, requested_by, drift) " +
        "SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?" +
        // Another window may have made the same watch since the check above: then nothing is inserted.
        (external ? " WHERE NOT EXISTS(SELECT 1 FROM watches WHERE workspace_id=? AND origin=? AND action_name=? AND item_value=? AND field=? AND op=? AND value=? AND status IN ('active','paused') AND pair_id IS NULL)" : ""),
    )
    .bind(id, ws.id, r.link.siteId, r.link.capabilityId, r.origin, providerName, actionName, entry.watch.followup_action ?? null, entry.watch.feed_url, entry.watch.item_key, itemValue, cond.field, cond.op, cond.value, cadence, "active", trueNow ? 1 : 0, item.value, item.revision, item.sourceTime, now, now, due, now, r.requestedBy ?? null, drift, ...(external ? [ws.id, r.origin, actionName, itemValue, cond.field, cond.op, cond.value] : []))
    .run();
  // Beaten to it: answer as for a watch that already exists.
  if (!inserted.meta.changes) return retried ? err("watch_not_found", 404) : create(db, ws, request, now, env, external, raw);
  const callbackRef = endpoint ? newRef() : null;
  if (callbackRef) await db.prepare("UPDATE watches SET callback_url=?, callback_ref=? WHERE id=?").bind(endpoint, callbackRef, id).run();
  const via = r.requestedBy ? { via: new URL(r.requestedBy).host } : {};
  await recordActivity(db, ws.id, "watch.activated", { watch: id, origin: r.origin, condition: describe({ providerName, itemValue, ...cond }).condition, ...via }, now);
  return json({ ok: true, ...(callbackRef ? { callbackRef } : {}), watch: toWatch(await db.prepare("SELECT * FROM watches WHERE id=?").bind(id).first(), Date.parse(now)) });
}

// Drift Guard (design 7.15): the provider's file fingerprints when the watch starts. The two files are
// read by the server's files check; the declaration's hash is from the read the activation just made.
// A file that can't be read leaves no fingerprint, and never blocks the watch.
async function driftAtStart(db, ws, r, env, now) {
  const networkUrl = r.row.networkUrl;
  if (!networkUrl || !r.row.declarationHash) return null;
  const at = networkUrl.lastIndexOf("/");
  const files = await checkSiteFiles(networkUrl.slice(0, at), networkUrl.slice(at + 1), { allowLoopback: loopback(env) });
  if (!files.manifestHash) return null;
  const site = r.site ?? null;
  const same = site && site.network_url === networkUrl && site.manifest_hash === files.manifestHash && site.network_hash === files.networkHash;
  let snapshot = null;
  if (same) {
    try {
      snapshot = JSON.parse(site.snapshot);
    } catch {}
  }
  return JSON.stringify({ networkUrl, manifestHash: files.manifestHash, networkHash: files.networkHash, declarationHash: r.row.declarationHash, snapshot, savedAt: now });
}

const own = (db, ws, id) => db.prepare("SELECT * FROM watches WHERE id=? AND workspace_id=?").bind(id, ws.id).first();

// Pause and resume count as writes; one that changes nothing records nothing.
const pairSide = (v) => isObj(v) && Object.keys(v).every((k) => ["capabilityId", "itemValue", "field", "op", "value"].includes(k));

// Two watches on two providers, made like any watch and then tied together. All or nothing.
async function createPair(db, ws, request, now, env) {
  const b = await request.json().catch(() => null);
  if (!isObj(b) || Object.keys(b).some((k) => !["a", "b", "cadence"].includes(k)) || !pairSide(b.a) || !pairSide(b.b)) return err("invalid_watch", 400);
  const caps = [];
  for (const side of [b.a, b.b]) caps.push(await db.prepare("SELECT s.origin FROM capabilities c JOIN sites s ON s.id=c.site_id WHERE c.id=? AND c.workspace_id=?").bind(String(side.capabilityId), ws.id).first());
  if (caps.some((c) => !c)) return err("capability_not_found", 404);
  if (caps[0].origin === caps[1].origin) return err("same_provider", 422);
  const made = [];
  const undo = () => Promise.all(made.map((id) => db.prepare("DELETE FROM watches WHERE id=? AND workspace_id=?").bind(id, ws.id).run()));
  for (const side of [b.a, b.b]) {
    const res = await create(db, ws, request, now, env, false, null, { ...side, cadence: b.cadence });
    if (!res.ok) {
      await undo();
      return res;
    }
    made.push((await res.json()).watch.id);
  }
  const pairId = newPairId();
  // Already both true when created: alert the next time they become true together.
  const both = await db.prepare("SELECT COUNT(*) AS n FROM watches WHERE id IN (?,?) AND last_match=1").bind(...made).first();
  await db.prepare("UPDATE watches SET pair_id=?, pair_met=? WHERE id IN (?,?) AND workspace_id=?").bind(pairId, Number(both.n) === 2 ? 1 : 0, ...made, ws.id).run();
  const watches = [];
  for (const id of made) watches.push(toWatch(await own(db, ws, id), Date.parse(now)));
  return json({ ok: true, pair: { id: pairId, watches } });
}

// A watch and, when paired, the other one.
const withPair = async (db, ws, w) => (w.pair_id ? (await db.prepare("SELECT * FROM watches WHERE pair_id=? AND workspace_id=?").bind(w.pair_id, ws.id).all()).results : [w]);

async function act(db, ws, id, verb, now, env) {
  const w = await own(db, ws, id);
  if (!w) return err("watch_not_found", 404);
  if (verb === "resume" && w.status === "withdrawn") return err("not_watchable", 409);
  const changes = (verb === "pause" && w.status === "active") || (verb === "resume" && w.status === "paused");
  if (changes) {
    if (!(await writeAllowed(db, ws, now, env))) return err("rate_limited", 429);
    for (const x of await withPair(db, ws, w)) {
      if (verb === "pause") await db.prepare("UPDATE watches SET status='paused' WHERE id=? AND status='active'").bind(x.id).run();
      else await db.prepare("UPDATE watches SET status='active', due_at=? WHERE id=? AND status!='withdrawn'").bind(now, x.id).run();
    }
    await recordActivity(db, ws.id, verb === "pause" ? "watch.paused" : "watch.resumed", { watch: id }, now);
  }
  return json({ ok: true, watch: toWatch(await own(db, ws, id), Date.parse(now)) });
}

// What a provider lets people watch, from its public declaration only: no workspace, no feed read.
export async function publicWatchableRoute(db, request, env, now) {
  const origin = new URL(request.url).searchParams.get("origin");
  if (!exactOrigin(origin, { allowLoopback: loopback(env) })) return err("invalid_origin", 400);
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  if (!(await hit(db, `ipwatchable:${day(now)}`, ip, limit(env, "IP_WATCHABLE_READS_DAY", 300), day(now))).ok) return err("rate_limited", 429);
  const fetched = await fetchDeclaration(origin, { allowLoopback: loopback(env) });
  if (fetched.status === "unavailable") return err("declaration_unavailable", 503);
  const cached = (body) => {
    const res = json(body);
    res.headers.set("cache-control", "private, max-age=300");
    return res;
  };
  if (fetched.status !== "declared" || fetched.declaration.provider.origin !== origin) {
    return cached({ ok: true, provider: null, feeds: [], basis: fetched.status === "none" ? "none" : "declaration_invalid" });
  }
  const declared = watchable(fetched.declaration);
  const feeds = declared.map((c) => ({
    actionName: c.actionName,
    itemKey: c.watch.item_key,
    fields: c.watch.safe_fields.filter((f) => f.type === "integer" || f.type === "number").map((f) => f.name),
    cadences: CADENCES.filter((s) => s >= c.watch.min_poll_interval_seconds),
    followupAction: c.watch.followup_action ?? null,
  }));
  // ?items=1: each feed's items too (their keys and watchable numbers), read here, never by the browser.
  if (new URL(request.url).searchParams.get("items") === "1") {
    for (let i = 0; i < feeds.length && i < 3; i++) feeds[i].items = await listItems(declared[i].watch, feeds[i].fields, env);
  }
  return cached({ ok: true, provider: { name: fetched.declaration.provider.name, origin }, feeds, basis: "declared" });
}

async function listItems(watch, fields, env) {
  const got = await safeFetchText(watch.feed_url, { allowLoopback: loopback(env), maxBytes: 262144, accept: "application/json" });
  if (!got.ok) return [];
  let list = null;
  try {
    list = feedItems(JSON.parse(got.text))?.items;
  } catch {}
  return (list || [])
    .filter((it) => typeof it?.[watch.item_key] === "string" && it[watch.item_key].length <= 100)
    .slice(0, 60)
    .map((it) => Object.fromEntries([[watch.item_key, it[watch.item_key]], ...fields.filter((f) => Number.isFinite(it[f])).map((f) => [f, it[f]])]));
}

// A pair goes with either of its sites: half a pair could never alert.
const SITE_OR_PARTNER = "workspace_id=? AND (site_id=? OR pair_id IN (SELECT pair_id FROM watches WHERE workspace_id=? AND site_id=? AND pair_id IS NOT NULL))";
export const removeSiteWatches = (db, ws, siteId) => [
  db.prepare(`DELETE FROM watch_events WHERE workspace_id=? AND watch_id IN (SELECT id FROM watches WHERE ${SITE_OR_PARTNER})`).bind(ws.id, ws.id, siteId, ws.id, siteId),
  db.prepare(`DELETE FROM watches WHERE ${SITE_OR_PARTNER}`).bind(ws.id, siteId, ws.id, siteId),
];
export const forgetWatches = (db, ws) => ["watch_events", "watches"].map((t) => db.prepare(`DELETE FROM ${t} WHERE workspace_id=?`).bind(ws.id));

export async function watchesRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/watch-pairs" && m === "POST") return createPair(db, ws, request, now, env);
  if (path === "/watches/draft" && m === "POST") return draft(db, ws, request, now, env, false);
  if (path === "/watches/external/draft" && m === "POST") return draft(db, ws, request, now, env, true);
  if (path === "/watches" && m === "POST") return create(db, ws, request, now, env, false);
  if (path === "/watches/external" && m === "POST") return create(db, ws, request, now, env, true);
  if (path === "/watches/shop/draft" && m === "POST") return shopDraft(db, ws, request, now, env);
  if (path === "/watches/shop" && m === "POST") return shopCreate(db, ws, request, now, env);
  if (path === "/watches" && m === "GET") {
    const rows = (await db.prepare("SELECT * FROM watches WHERE workspace_id=? ORDER BY created_at DESC").bind(ws.id).all()).results;
    const unread = await db.prepare("SELECT COUNT(*) AS n FROM watch_events WHERE workspace_id=? AND seen_at IS NULL").bind(ws.id).first();
    return json({ ok: true, watches: rows.map((r) => toWatch(r, Date.parse(now))), unread: Number(unread.n) });
  }
  const one = path.match(/^\/watches\/(wat_[0-9a-f]{12})$/);
  if (one && m === "GET") {
    const w = await own(db, ws, one[1]);
    if (!w) return err("watch_not_found", 404);
    const events = (await db.prepare("SELECT * FROM watch_events WHERE watch_id=? AND workspace_id=? ORDER BY created_at DESC LIMIT 50").bind(w.id, ws.id).all()).results;
    const out = [];
    for (const e of events) out.push(await withAttempt(db, ws, e));
    return json({ ok: true, watch: withDrift(w, now), events: out });
  }
  const ev = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/events\/(wev_[0-9a-f]{12})$/);
  if (ev && m === "GET") {
    const w = await own(db, ws, ev[1]);
    const e = w && (await db.prepare("SELECT * FROM watch_events WHERE id=? AND watch_id=? AND workspace_id=?").bind(ev[2], w.id, ws.id).first());
    if (!e) return err("watch_not_found", 404);
    const other = await pairPartner(db, ws, w, e);
    return json({ ok: true, watch: withDrift(w, now), event: await withAttempt(db, ws, e), ...(other ? { partner: { watch: withDrift(other.watch, now), event: await withAttempt(db, ws, other.event) } } : {}) });
  }
  if (one && m === "DELETE") {
    const w = await own(db, ws, one[1]);
    if (!w) return err("watch_not_found", 404);
    if (!(await writeAllowed(db, ws, now, env))) return err("rate_limited", 429);
    await db.batch((await withPair(db, ws, w)).flatMap((x) => [db.prepare("DELETE FROM watch_events WHERE watch_id=? AND workspace_id=?").bind(x.id, ws.id), db.prepare("DELETE FROM watches WHERE id=?").bind(x.id)]));
    await recordActivity(db, ws.id, "watch.deleted", { watch: w.id }, now);
    return json({ ok: true });
  }
  const cb = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/callback$/);
  if (cb && m === "DELETE") {
    const w = await own(db, ws, cb[1]);
    if (!w) return err("watch_not_found", 404);
    const [r] = await db.batch([db.prepare("UPDATE watches SET callback_url=NULL, callback_ref=NULL WHERE id=? AND callback_url IS NOT NULL").bind(w.id), dropPending(db, w.id, now)]);
    if (r.meta.changes) await recordActivity(db, ws.id, "watch.callback_stopped", { watch: w.id }, now);
    return json({ ok: true });
  }
  const verb = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/(pause|resume)$/);
  if (verb && m === "POST") return act(db, ws, verb[1], verb[2], now, env);
  const seen = path.match(/^\/watches\/(wat_[0-9a-f]{12})\/events\/(wev_[0-9a-f]{12})\/seen$/);
  if (seen && m === "POST") {
    const r = await db.prepare("UPDATE watch_events SET seen_at=COALESCE(seen_at, ?) WHERE id=? AND watch_id=? AND workspace_id=?").bind(now, seen[2], seen[1], ws.id).run();
    return r.meta.changes ? json({ ok: true }) : err("watch_not_found", 404);
  }
  return null;
}
