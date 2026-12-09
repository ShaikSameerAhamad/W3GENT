// W3GENT Events (MCP Events, SEP-3415), the pure parts: an item's snapshot of its declared safe
// fields, the diff between two fetches of a feed, the caller's filter (a condition matches only
// when it becomes true, like a watch), signed cursors and event type names.
import { jcs } from "./jcs.js";
import { hmac, safeEqual } from "./crypto.js";
import { evaluate } from "./watch-core.js";

export const KINDS = ["item.added", "item.changed", "item.removed"];
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function itemSnapshot(item, safeFields) {
  const values = {};
  for (const f of safeFields) if (isObj(item) && item[f.name] !== undefined) values[f.name] = item[f.name];
  const hash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jcs(values)))));
  return { values, hash };
}

export function diffFeed(prev, next) {
  const out = [];
  for (const [key, n] of next) {
    const p = prev.get(key);
    if (!p) out.push({ kind: "item.added", key, values: n.values, previous: {} });
    else if (p.hash !== n.hash) {
      const previous = {};
      for (const k of new Set([...Object.keys(p.values), ...Object.keys(n.values)])) if (jcs(p.values[k] ?? null) !== jcs(n.values[k] ?? null)) previous[k] = p.values[k] ?? null;
      out.push({ kind: "item.changed", key, values: n.values, previous });
    }
  }
  for (const [key, p] of prev) if (!next.has(key)) out.push({ kind: "item.removed", key, values: p.values, previous: {} });
  return out;
}

const holds = (cond, values) => typeof values[cond.field] === "number" && evaluate(cond, values[cond.field]);

export function conditionMatches(cond, ev) {
  if (ev.kind === "item.removed") return false;
  if (ev.kind === "item.added") return holds(cond, ev.values);
  return holds(cond, ev.values) && !holds(cond, { ...ev.values, ...ev.previous });
}

export function matchesParams(params, ev) {
  const p = isObj(params) ? params : {};
  if (Array.isArray(p.kinds) && p.kinds.length && !p.kinds.includes(ev.kind)) return false;
  if (p.item !== undefined && String(p.item) !== String(ev.key)) return false;
  if (p.condition) return conditionMatches(p.condition, ev);
  return true;
}

const b64u = (s) => btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unb64u = (s) => atob(s.replaceAll("-", "+").replaceAll("_", "/"));

export async function signCursor(env, feedId, seq) {
  const body = b64u(`${feedId}:${seq}`);
  return body + "." + (await hmac(String(env.EVENTS_CURSOR_KEY), body));
}

export async function readCursor(env, cursor) {
  if (typeof cursor !== "string" || cursor.length > 200) return null;
  const [body, sig, extra] = cursor.split(".");
  if (!body || !sig || extra !== undefined) return null;
  if (!(await safeEqual(sig, await hmac(String(env.EVENTS_CURSOR_KEY), body)))) return null;
  let text;
  try {
    text = unb64u(body);
  } catch {
    return null;
  }
  const m = text.match(/^([A-Za-z0-9_]{1,40}):(\d{1,15})$/);
  return m ? { feedId: m[1], seq: Number(m[2]) } : null;
}

export const eventTypeName = (origin, actionName) => `w3gent.${new URL(origin).hostname}.${actionName}`;
