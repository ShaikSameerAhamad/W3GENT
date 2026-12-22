// What W3GENT's bridge shares with other agentic sites (design §7.4, Plan 7). The build names this
// file in bridge/agent-manifest.json. A read runs in a hidden frame on W3GENT's origin, with no
// page and no workspace; start_watch runs in W3GENT's own window, where the visitor confirms.
import { PARTNER_WATCH_ORIGINS } from "./callers.js";

const ORIGIN_RE = /^https?:\/\/[^/?#\s]+$/;
const ACTION_RE = /^[a-z][a-z0-9_]{0,63}$/;
const FIELD_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const OPS = ["gt", "gte", "equals", "lte", "lt"];
const CADENCES = [60, 300, 900, 3600];
const selfOrigin = () => (typeof globalThis.location?.origin === "string" && globalThis.location.origin !== "null" ? globalThis.location.origin : null);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function exactOrigin(raw) {
  if (typeof raw !== "string" || raw.length > 200 || !ORIGIN_RE.test(raw)) return false;
  try {
    const u = new URL(raw);
    return u.origin === raw && !u.username && !u.password;
  } catch {
    return false;
  }
}

const host = (origin) => {
  try {
    return new URL(origin).host;
  } catch {
    return "this site";
  }
};

const START_KEYS = ["provider", "actionName", "item", "field", "op", "value", "cadence", "via"];
// The same rules as the input schema, checked again here: a refusal comes before any window.
// `via` (the page a live widget is on) is taken only from W3GENT's own pages: `self`.
export function startArgs(a, { self = false } = {}) {
  if (!isObj(a) || Object.keys(a).some((k) => !START_KEYS.includes(k))) return null;
  if (!exactOrigin(a.provider)) return null;
  if (a.actionName !== undefined && !(typeof a.actionName === "string" && ACTION_RE.test(a.actionName))) return null;
  if (typeof a.item !== "string" || !a.item.length || a.item.length > 100) return null;
  if (typeof a.field !== "string" || !FIELD_RE.test(a.field) || !OPS.includes(a.op)) return null;
  if (typeof a.value !== "number" || !Number.isFinite(a.value)) return null;
  if (a.cadence !== undefined && !CADENCES.includes(a.cadence)) return null;
  if (a.via !== undefined && !(self && exactOrigin(a.via))) return null;
  return { ...a };
}

const PUBLIC_REASONS = {
  invalid_origin: "That isn't a site address W3GENT can read. Send the provider's origin, such as https://voltparts-agentic.vercel.app.",
  declaration_unavailable: "W3GENT couldn't read that provider's declaration right now. Try again in a moment.",
  rate_limited: "Too many lookups from this network today. Try again tomorrow.",
};

export function registerActions(x) {
  x.register({
    name: "list_public_watchable",
    description: "What a provider lets people watch with W3GENT, from the provider's own public declaration: each watchable action, its item key, the numbers that can be watched and the allowed cadences in seconds. Send only the provider's origin, such as https://voltparts-agentic.vercel.app.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", additionalProperties: false, required: ["provider"], properties: { provider: { type: "string", maxLength: 200, description: "The provider's origin, such as https://voltparts-agentic.vercel.app." } } },
    async execute({ provider } = {}) {
      if (!exactOrigin(provider)) return { ok: false, reason: PUBLIC_REASONS.invalid_origin };
      const r = await fetch("/api/public/watchable?origin=" + encodeURIComponent(provider), { credentials: "omit" }).catch(() => null);
      const data = r ? await r.json().catch(() => null) : null;
      if (!r?.ok || !data?.ok) return { ok: false, reason: PUBLIC_REASONS[data?.reason] || "W3GENT couldn't answer right now. Try again in a moment." };
      return data;
    },
  });
  x.register({
    name: "start_watch",
    description:
      "Start a W3GENT watch on a public number a provider declares, such as a part's stock, in one call. If you already have the provider, the item's key and a numeric field, call this directly; otherwise call list_public_watchable first and use its actionName, itemKey value and a numeric field. A W3GENT window opens where the visitor checks it and confirms, so never send names, emails or chat text. Returns only once the visitor confirms or cancels there: ok true gives the watch id and a summary; nothing is reserved. If your site declares an events endpoint and the visitor ticks it there, the answer also carries callbackRef: keep it, W3GENT's signed event will carry the same one.",
    effect: "write",
    availability: "bridge",
    // W3GENT's own pages too: a live widget's "Alert me" runs on W3GENT's origin.
    callerOrigins: selfOrigin() ? [...PARTNER_WATCH_ORIGINS, selfOrigin()] : PARTNER_WATCH_ORIGINS,
    confirmsInWindow: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["provider", "item", "field", "op", "value"],
      properties: {
        provider: { type: "string", maxLength: 200, description: "The provider's origin, from list_public_watchable." },
        actionName: { type: "string", maxLength: 64, description: "The watchable action, from list_public_watchable." },
        item: { type: "string", minLength: 1, maxLength: 100, description: "The item's key value, such as a SKU." },
        field: { type: "string", maxLength: 64, description: "A numeric field from list_public_watchable, such as stock." },
        op: { type: "string", enum: OPS, description: "gt, gte, equals, lte or lt." },
        value: { type: "number", description: "The number to compare with, such as 0." },
        via: { type: "string", maxLength: 200, description: "W3GENT's own live widgets only: the page the widget is on." },
        cadence: { type: "integer", enum: CADENCES, description: "How often W3GENT checks, in seconds. Leave it out to check as often as the provider allows." },
      },
    },
    async execute(args, context = {}) {
      const self = Boolean(selfOrigin()) && context.callerOrigin === selfOrigin();
      if (!self && !PARTNER_WATCH_ORIGINS.includes(context.callerOrigin)) {
        return { ok: false, code: "caller_not_allowed", reason: `${host(context.callerOrigin)} isn't allowed to start W3GENT watches.` };
      }
      const a = startArgs(args, { self });
      if (!a) return { ok: false, code: "invalid_watch", reason: "W3GENT couldn't start that watch: check the provider, item, number and condition." };
      // Loaded only in the window: the hidden read frame never fetches the window's code.
      const [{ StartWatch }, { renderStartWatch, showStartWatchReason }] = await Promise.all([import("../w3gent/start-watch.js"), import("./start-watch-window.js")]);
      return StartWatch.start(a, context, { render: renderStartWatch, showReason: showStartWatchReason });
    },
  });
}
