// W3GENT Events as MCP tools, for chat clients that call tools only (ChatGPT's chat among them).
// Same lists, polls, filters, limits and sign-in as the events/* methods: these only translate.
import { handleEvents, E } from "./events-mcp.js";

const str = (description, extra = {}) => ({ type: "string", description, ...extra });
const schema = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const NAME = str("The event's name, from list_events", { maxLength: 300 });
const FILTER = {
  type: "object",
  description: "Optional: only some changes. kinds (item.added, item.changed, item.removed), item (one item's key), condition {field, op, value} on a numeric field.",
  properties: {
    kinds: { type: "array", items: { type: "string", enum: ["item.added", "item.changed", "item.removed"] } },
    item: { type: "string", maxLength: 100 },
    condition: {
      type: "object",
      properties: { field: { type: "string" }, op: { type: "string", enum: ["gt", "gte", "equals", "lte", "lt"] }, value: { type: "number" } },
      required: ["field", "op", "value"],
      additionalProperties: false,
    },
  },
  additionalProperties: false,
};
const HOOK_URL = str("Your public https address that receives the webhook POSTs", { maxLength: 2000 });

export const EVENT_TOOLS = [
  {
    name: "list_events",
    title: "List W3GENT events",
    description: "The live events W3GENT offers: changes to items in the public feeds of verified, listed sites. Each has a name to use with poll_events or subscribe_webhook, the numeric fields a condition can use, and the item key.",
    inputSchema: schema({}),
  },
  {
    name: "poll_events",
    title: "Get recent changes for an event",
    description: "Recent changes for one event, newest last. Without a cursor it returns the last sinceHours hours (default 24). Pass the returned cursor next time to get only newer changes. No sign-in needed.",
    inputSchema: schema(
      {
        name: NAME,
        cursor: str("The cursor from your last poll_events, to get only newer changes", { maxLength: 500 }),
        sinceHours: { type: "integer", minimum: 1, maximum: 168, description: "Without a cursor: how many hours back to look (default 24, at most 168)" },
        filter: FILTER,
        maxEvents: { type: "integer", minimum: 1, maximum: 50, description: "At most this many changes (default 50)" },
      },
      ["name"],
    ),
  },
  {
    name: "subscribe_webhook",
    title: "Send an event's changes to a webhook",
    description: "W3GENT POSTs each matching change to your https address, signed with Standard Webhooks. Needs sign-in (OAuth or a W3GENT API key). The address must first answer a challenge. Lasts 30 days; call again to renew.",
    inputSchema: schema({ name: NAME, url: HOOK_URL, secret: str("Your signing secret: whsec_ and 24-64 bytes of base64", { maxLength: 200 }), filter: FILTER }, ["name", "url", "secret"]),
  },
  {
    name: "unsubscribe_webhook",
    title: "Stop a webhook",
    description: "Stop sending an event's changes to a webhook. Give the same name, url and filter used to subscribe. Needs sign-in.",
    inputSchema: schema({ name: NAME, url: HOOK_URL, filter: FILTER }, ["name", "url"]),
  },
];

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const refused = (reason, message) => ({ ok: false, reason, ...(message ? { message } : {}) });

function reasonOf(error) {
  if (error.code === E.notFound) return error.data?.kind === "subscription" ? "no_such_webhook" : "unknown_event";
  if (error.code === E.forbidden) return "sign_in_required";
  if (error.code === E.exhausted) return "limit_reached";
  if (error.code === E.unsupported) return "unavailable";
  if (error.code === E.callback) return "webhook_challenge_failed";
  return "invalid_arguments";
}
const answer = (out, ok) => (out.error ? refused(reasonOf(out.error), out.error.message) : { ok: true, ...ok(out.result) });

function describe(t) {
  const c = t.inputSchema.properties.condition.properties;
  return { name: t.name, about: t.description, itemKey: t.inputSchema.properties.item.description.replace(/^One item, by its (.*)\.$/, "$1"), fields: c.field.enum, delivery: t.delivery };
}

const change = (e) => ({ kind: e.data.kind, item: e.data.item, fields: e.data.fields, previous: e.data.previous, at: e.timestamp });

const RUN = {
  list_events: async (a, ctx) =>
    answer(await handleEvents("events/list", {}, ctx, null), (r) => ({
      events: r.events.map(describe),
      nextStep: r.events.length ? "Use poll_events with an event's name to see its recent changes, or subscribe_webhook to have them sent to you." : "No site offers events yet.",
    })),
  poll_events: async (a, ctx) => {
    if (a.sinceHours !== undefined && !(Number.isInteger(a.sinceHours) && a.sinceHours >= 1 && a.sinceHours <= 168)) return refused("invalid_arguments", "sinceHours must be 1 to 168");
    const params = { name: a.name, arguments: a.filter, maxEvents: a.maxEvents, ...(a.cursor ? { cursor: a.cursor } : { maxAgeMs: (a.sinceHours ?? 24) * 3600000 }) };
    return answer(await handleEvents("events/poll", params, ctx, null), (r) => ({
      events: r.events.map(change),
      cursor: r.cursor,
      more: r.hasMore,
      ...(r.truncated ? { note: "Some older changes were no longer kept." } : {}),
      nextStep: "Pass this cursor to poll_events next time to get only newer changes" + (r.hasMore ? "; there are more now." : "."),
    }));
  },
  subscribe_webhook: async (a, ctx) =>
    answer(await handleEvents("events/subscribe", { name: a.name, arguments: a.filter, delivery: { mode: "webhook", url: a.url, secret: a.secret } }, ctx, ctx.principal ?? null, ctx.events ?? {}), (r) => ({
      id: r.id,
      renewBefore: r.refreshBefore,
      nextStep: "W3GENT will POST each matching change to your address, signed with your secret. Call subscribe_webhook again before renewBefore to keep it.",
    })),
  unsubscribe_webhook: async (a, ctx) =>
    answer(await handleEvents("events/unsubscribe", { name: a.name, arguments: a.filter, delivery: { mode: "webhook", url: a.url } }, ctx, ctx.principal ?? null, ctx.events ?? {}), () => ({ stopped: true })),
};

export const isEventTool = (name) => Object.hasOwn(RUN, name);

export async function runEventTool(name, args, ctx) {
  const tool = EVENT_TOOLS.find((t) => t.name === name);
  if (!tool) return refused("unknown_tool");
  if (!isObj(args) || Object.keys(args).some((k) => !Object.hasOwn(tool.inputSchema.properties, k))) return refused("invalid_arguments");
  if (tool.inputSchema.required.some((k) => typeof args[k] !== "string" || !args[k])) return refused("invalid_arguments", `${tool.inputSchema.required.join(", ")} required`);
  return RUN[name](args, ctx);
}
