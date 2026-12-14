// W3GENT Events on /mcp (SEP-3415, 2026-07-28): events/list and events/poll need no sign-in and
// read only D1 (plus at most one listen write a minute per feed). events/subscribe and
// events/unsubscribe need a principal (an API key or an OAuth connection of a workspace).
import { KINDS, matchesParams, signCursor, readCursor, eventTypeName } from "./events-core.js";
import { listen, readIfDue } from "./events-run.js";
import { parseCondition, OPS } from "./watch-core.js";
import { hit, utcDay } from "./limits.js";
import { hashId } from "./crypto.js";

const MAX_EVENTS = 50;
const KEEP_MS = 7 * 86400000;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const NUMERIC = new Set(["integer", "number"]);
export const E = { invalid: -32602, notFound: -32023, forbidden: -32024, exhausted: -32025, unsupported: -32026, callback: -32027 };
const fail = (code, message, data) => ({ error: { code, message, ...(data === undefined ? {} : { data }) } });

const openFeeds = (db) => db.prepare("SELECT * FROM event_feeds WHERE ended_at IS NULL ORDER BY origin, action_name").all().then((r) => r.results);

export async function feedByName(db, name) {
  if (typeof name !== "string" || name.length > 300) return null;
  return (await openFeeds(db)).find((f) => eventTypeName(f.origin, f.action_name) === name) ?? null;
}

function inputSchema(f) {
  const numeric = JSON.parse(f.safe_fields_json).filter((x) => NUMERIC.has(x.type)).map((x) => x.name);
  return {
    type: "object",
    properties: {
      kinds: { type: "array", items: { type: "string", enum: KINDS }, description: "Which changes to receive. Default: all three." },
      item: { type: "string", maxLength: 100, description: `One item, by its ${f.item_key}.` },
      condition: {
        type: "object",
        description: "Only when this becomes true, like a W3GENT watch (item.removed never matches).",
        properties: { field: { type: "string", enum: numeric }, op: { type: "string", enum: Object.keys(OPS) }, value: { type: "number" } },
        required: ["field", "op", "value"],
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  };
}

const PAYLOAD = {
  type: "object",
  properties: {
    kind: { type: "string", enum: KINDS },
    site: { type: "string" },
    action: { type: "string" },
    item: { type: "string" },
    fields: { type: "object", description: "The item's declared safe fields now (for item.removed: their last values)." },
    previous: { type: "object", description: "The fields that changed, with their old values." },
    revision: {},
    source_time: {},
    declaration_sha256: { type: ["string", "null"] },
    verify: { type: "string" },
  },
  required: ["kind", "site", "action", "item", "fields", "previous"],
};

export async function listEventTypes(db) {
  return (await openFeeds(db)).map((f) => ({
    name: eventTypeName(f.origin, f.action_name),
    description: `${f.provider_name}: changes to the items of its public feed for ${f.action_name}, read by W3GENT no faster than every ${f.min_poll} s while someone listens. Site's own words: ${f.description}`,
    delivery: ["poll", "webhook"],
    inputSchema: inputSchema(f),
    payloadSchema: PAYLOAD,
  }));
}

// The caller's arguments, checked against the feed's own declared fields.
export function readArguments(args, f) {
  const a = args === undefined || args === null ? {} : args;
  if (!isObj(a) || Object.keys(a).some((k) => !["kinds", "item", "condition"].includes(k))) return null;
  const out = {};
  if (a.kinds !== undefined) {
    if (!Array.isArray(a.kinds) || a.kinds.length > 3 || a.kinds.some((k) => !KINDS.includes(k))) return null;
    out.kinds = [...new Set(a.kinds)].sort();
  }
  if (a.item !== undefined) {
    if (typeof a.item !== "string" || !a.item || a.item.length > 100) return null;
    out.item = a.item;
  }
  if (a.condition !== undefined) {
    const c = parseCondition(a.condition, { safe_fields: JSON.parse(f.safe_fields_json) });
    if (!c.ok) return null;
    out.condition = c.condition;
  }
  return out;
}

const toEvent = (name, row, cursor) => ({ eventId: row.event_id, name, timestamp: row.created_at, data: JSON.parse(row.data_json), cursor });
export const asChange = (row, data = JSON.parse(row.data_json)) => ({ kind: row.kind, key: row.item_key, values: data.fields, previous: data.previous });

async function allowedPoll(ctx) {
  const env = ctx.env;
  if (env.EVENTS_POLL_LIMIT?.limit) return (await env.EVENTS_POLL_LIMIT.limit({ key: String(ctx.ip) })).success !== false;
  const day = utcDay(Date.parse(ctx.now));
  const key = await hashId(env.BACKEND_KEY ?? "", ctx.ip || "unknown");
  return (await hit(ctx.db, "evpoll:" + day, key, Number(env.EVENTS_POLL_IP_DAY || 2000), day)).ok;
}

// "Now": the last seq handed out (next_seq moves in the same batch as each log row).
export async function feedCursor(env, db, f) {
  const now = await db.prepare("SELECT next_seq FROM event_feeds WHERE id=?").bind(f.id).first();
  return signCursor(env, f.id, Number(now?.next_seq ?? f.next_seq) - 1);
}

async function poll(params, ctx) {
  const { db, env, now } = ctx;
  if (!isObj(params) || typeof params.name !== "string") return fail(E.invalid, "name is required");
  let f = await feedByName(db, params.name);
  if (!f) return fail(E.notFound, "Unknown event", { kind: "event" });
  const args = readArguments(params.arguments, f);
  if (!args) return fail(E.invalid, "Invalid arguments");
  const max = params.maxEvents === undefined ? MAX_EVENTS : Number.isInteger(params.maxEvents) && params.maxEvents > 0 ? Math.min(params.maxEvents, MAX_EVENTS) : null;
  if (max === null) return fail(E.invalid, "maxEvents must be a positive integer");
  if (params.maxAgeMs !== undefined && params.maxAgeMs !== null && !(Number.isInteger(params.maxAgeMs) && params.maxAgeMs >= 0)) return fail(E.invalid, "maxAgeMs must be a non-negative integer");
  if (!(await allowedPoll(ctx))) return fail(E.exhausted, "Too many polls; try again later", { limit: "polls" });
  await listen(db, f.id, now);
  if (await readIfDue(db, env, f, now)) f = (await db.prepare("SELECT * FROM event_feeds WHERE id=?").bind(f.id).first()) ?? f;
  const done = { resultType: "complete", nextPollMs: Math.max(60000, Number(f.min_poll) * 1000) };
  const oldest = await db.prepare("SELECT MIN(seq) AS s FROM feed_events WHERE feed_id=?").bind(f.id).first();
  let from;
  let truncated = false;
  if (params.cursor === null || params.cursor === undefined) {
    if (!params.maxAgeMs) return { result: { ...done, events: [], cursor: await feedCursor(env, db, f), truncated: false, hasMore: false } };
    const since = new Date(Date.parse(now) - Math.min(params.maxAgeMs, KEEP_MS)).toISOString();
    const first = await db.prepare("SELECT MIN(seq) AS s FROM feed_events WHERE feed_id=? AND created_at>=?").bind(f.id, since).first();
    from = first?.s == null ? Number(f.next_seq) : Number(first.s);
  } else {
    const c = await readCursor(env, params.cursor);
    if (!c || c.feedId !== f.id) return { result: { ...done, events: [], cursor: await feedCursor(env, db, f), truncated: true, hasMore: false } };
    from = c.seq + 1;
    // Events after the cursor were pruned (all of them, maybe), or the feed was rebuilt since:
    // say so, and go on from the oldest event kept.
    const oldestKept = oldest?.s != null ? Number(oldest.s) : Number(f.next_seq);
    if (from < oldestKept || c.seq < Number(f.reset_seq) - 1) {
      truncated = true;
      from = Math.max(oldestKept, Number(f.reset_seq), from);
    }
  }
  // Read up to a page of rows past the cursor; filtered-out rows still move the cursor.
  const rows = (await db.prepare("SELECT * FROM feed_events WHERE feed_id=? AND seq>=? ORDER BY seq LIMIT ?").bind(f.id, from, 500).all()).results;
  const events = [];
  let lastSeq = from - 1;
  let hasMore = false;
  for (const row of rows) {
    if (events.length >= max) {
      hasMore = true;
      break;
    }
    lastSeq = Number(row.seq);
    if (matchesParams(args, asChange(row))) events.push(toEvent(params.name, row, await signCursor(env, f.id, lastSeq)));
  }
  if (!hasMore && rows.length === 500) hasMore = true;
  return { result: { ...done, events, cursor: await signCursor(env, f.id, lastSeq), truncated, hasMore } };
}

// method, params, ctx and the caller's principal ({ workspaceId, credentialId } or null).
export async function handleEvents(method, params, ctx, principal, { subscribe, unsubscribe } = {}) {
  if (method === "events/list") return { result: { resultType: "complete", events: await listEventTypes(ctx.db) } };
  if (method === "events/poll") return poll(params, ctx);
  if (method === "events/subscribe" || method === "events/unsubscribe") {
    if (!principal) return fail(E.forbidden, "Sign in with an API key or OAuth to use webhooks");
    const run = method === "events/subscribe" ? subscribe : unsubscribe;
    if (!run) return fail(E.unsupported, "Webhooks aren't available", { feature: "deliveryMode", value: "webhook" });
    return run(params, ctx, principal);
  }
  return null;
}
