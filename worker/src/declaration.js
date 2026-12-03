// A provider's reuse declaration: <origin>/.well-known/w3gent.json (schema in
// community/schemas/capabilities.v1.schema.json). The provider decides, in its own public file,
// which of its actions other sites may reuse and where. W3GENT reads it with the safe fetch every
// time it creates a share or serves an embed, and fails closed: an unreadable file means off.
import { safeFetchText } from "./safe-fetch.js";

export const VERSION = "w3gent.capabilities/v1";
export const REUSE = ["none", "read", "write"];
export const EFFECTS = ["read", "write", "irreversible"];
const FIELD_TYPES = ["integer", "number", "string", "boolean"];
const ORIGIN = "https://w3gent.vercel.app";
const MAX_BYTES = 65536;
const ACTION = /^[a-z][a-z0-9_]{0,63}$/;
const FIELD = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
const onlyKeys = (o, keys) => Object.keys(o).every((k) => keys.includes(k));

// An exact origin: https (or http loopback when allowed), no path, query, fragment or credentials.
export function exactOrigin(raw, { allowLoopback = false } = {}) {
  if (typeof raw !== "string" || raw.length > 200) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const loopback = allowLoopback && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  if (!(u.protocol === "https:" || loopback) || u.username || u.password) return null;
  return u.origin === raw ? raw : null;
}

// The feed stays on the provider's own origin, so a declaration can't make W3GENT poll a third party.
function feedOnOrigin(raw, { allowLoopback = false, providerOrigin } = {}) {
  if (!str(raw, 2048)) return false;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  const loopback = allowLoopback && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  return (u.protocol === "https:" || loopback) && !u.username && !u.password && u.origin === providerOrigin;
}

function parseWatch(w, opts) {
  if (!isObj(w) || !onlyKeys(w, ["feed_url", "item_key", "safe_fields", "min_poll_interval_seconds", "followup_action"])) return null;
  if (!feedOnOrigin(w.feed_url, opts)) return null;
  if (!str(w.item_key, 64) || !FIELD.test(w.item_key)) return null;
  if (!Array.isArray(w.safe_fields) || !w.safe_fields.length || w.safe_fields.length > 20) return null;
  for (const f of w.safe_fields) {
    if (!isObj(f) || !onlyKeys(f, ["name", "type"]) || !str(f.name, 64) || !FIELD.test(f.name) || !FIELD_TYPES.includes(f.type)) return null;
  }
  if (!Number.isInteger(w.min_poll_interval_seconds) || w.min_poll_interval_seconds < 60) return null;
  if (w.followup_action !== undefined && !(typeof w.followup_action === "string" && ACTION.test(w.followup_action))) return null;
  return {
    feed_url: w.feed_url,
    item_key: w.item_key,
    safe_fields: w.safe_fields.map((f) => ({ name: f.name, type: f.type })),
    min_poll_interval_seconds: w.min_poll_interval_seconds,
    ...(w.followup_action ? { followup_action: w.followup_action } : {}),
  };
}

function parseCapability(c, opts) {
  if (!isObj(c) || !onlyKeys(c, ["action_name", "effect", "reuse", "embed_origins", "name", "description", "version", "watch"])) return { reason: "capability_shape" };
  if (typeof c.action_name !== "string" || !ACTION.test(c.action_name)) return { reason: "action_name" };
  if (!EFFECTS.includes(c.effect)) return { reason: "effect" };
  if (!REUSE.includes(c.reuse)) return { reason: "reuse" };
  if (c.reuse === "write" && c.effect === "read") return { reason: "write_reuse_on_read" };
  let embedOrigins = [];
  if (c.embed_origins === "*") {
    if (c.reuse !== "read" || c.effect !== "read") return { reason: "wildcard_needs_read" };
    embedOrigins = "*";
  } else if (c.embed_origins !== undefined) {
    if (!Array.isArray(c.embed_origins) || c.embed_origins.length > 20) return { reason: "embed_origins" };
    for (const o of c.embed_origins) if (!exactOrigin(o, opts)) return { reason: "embed_origin" };
    // The schema says uniqueItems: a duplicate is refused, as a schema validator would.
    if (new Set(c.embed_origins).size !== c.embed_origins.length) return { reason: "embed_origins" };
    embedOrigins = [...c.embed_origins];
  }
  if (c.name !== undefined && !str(c.name, 100)) return { reason: "name" };
  if (c.description !== undefined && !str(c.description, 300)) return { reason: "description" };
  if (c.version !== undefined && !(typeof c.version === "string" && /^\d+\.\d+\.\d+$/.test(c.version))) return { reason: "version" };
  let watch;
  if (c.watch !== undefined) {
    if (c.effect !== "read") return { reason: "watch_needs_read" };
    watch = parseWatch(c.watch, opts);
    if (!watch) return { reason: "watch" };
  }
  return {
    cap: {
      actionName: c.action_name,
      effect: c.effect,
      reuse: c.reuse,
      embedOrigins,
      ...(c.name ? { name: c.name } : {}),
      ...(c.description ? { description: c.description } : {}),
      ...(c.version ? { version: c.version } : {}),
      ...(watch ? { watch } : {}),
    },
  };
}

export function parseDeclaration(value, opts = {}) {
  const fail = (reason) => ({ ok: false, reason });
  if (!isObj(value) || !onlyKeys(value, ["$schema", "version", "provider", "capabilities", "events"])) return fail("shape");
  if (value.version !== VERSION) return fail("version");
  const p = value.provider;
  if (!isObj(p) || !onlyKeys(p, ["name", "origin", "network_url"]) || !str(p.name, 100) || !exactOrigin(p.origin, opts)) return fail("provider");
  let net;
  try {
    net = new URL(p.network_url);
  } catch {
    return fail("provider");
  }
  if (net.origin !== p.origin) return fail("provider");
  if (!Array.isArray(value.capabilities) || value.capabilities.length > 100) return fail("capabilities");
  const capabilities = {};
  for (const c of value.capabilities) {
    const r = parseCapability(c, { ...opts, providerOrigin: p.origin });
    if (r.reason) return fail(r.reason);
    if (capabilities[r.cap.actionName]) return fail("duplicate_action");
    capabilities[r.cap.actionName] = r.cap;
  }
  // Where this site hears that a watch it started has fired: on its own origin only.
  let events = null;
  if (value.events !== undefined) {
    const e = value.events;
    if (!isObj(e) || !onlyKeys(e, ["endpoint"]) || !feedOnOrigin(e.endpoint, { ...opts, providerOrigin: p.origin })) return fail("events");
    events = { endpoint: e.endpoint };
  }
  return { ok: true, declaration: { provider: { name: p.name, origin: p.origin, networkUrl: p.network_url }, capabilities, events } };
}

// Only a real outage is "unavailable"; any other answer is a definite one.
const transient = (got) => got.reason === "timeout" || got.reason === "unreachable" || got.reason === "subrequest_limit" || (got.reason === "http_error" && (got.status >= 500 || got.status === 429));

export async function fetchDeclaration(origin, { allowLoopback = false, fetchImpl = fetch, timeoutMs } = {}) {
  const got = await safeFetchText(origin + "/.well-known/w3gent.json", {
    fetchImpl,
    allowLoopback,
    maxBytes: MAX_BYTES,
    ...(timeoutMs ? { timeoutMs } : {}),
    headers: { origin: ORIGIN, accept: "application/json" },
  });
  if (!got.ok) {
    if (got.reason === "not_found" || (got.reason === "http_error" && got.status === 410)) return { status: "none" };
    if (transient(got)) return { status: "unavailable", reason: got.reason };
    return { status: "invalid", reason: got.reason };
  }
  // The file's fingerprint (SHA-256 of its text, as a browser computes it) for Drift Guard.
  const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(got.text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  let value;
  try {
    value = JSON.parse(got.text);
  } catch {
    return { status: "invalid", reason: "not_json", sha256 };
  }
  const parsed = parseDeclaration(value, { allowLoopback });
  return parsed.ok ? { status: "declared", declaration: parsed.declaration, sha256 } : { status: "invalid", reason: parsed.reason, sha256 };
}

const off = (basis) => ({ reuse: "none", embedOrigins: [], basis });
const byDefault = (effect, basis) => (effect === "read" ? { reuse: "read", embedOrigins: "*", basis } : off(basis));

// What reuse the provider allows for one action of the site at siteNetworkUrl, right now.
export function reuseFor({ actionName, effect }, fetched, siteNetworkUrl) {
  if (fetched?.status === "invalid") return off("declaration_invalid");
  if (fetched?.status === "unavailable" || !fetched) return off("declaration_unavailable");
  if (fetched.status === "none") return byDefault(effect, "default");
  if (fetched.declaration.provider.networkUrl !== siteNetworkUrl) return byDefault(effect, "other_network");
  const entry = fetched.declaration.capabilities[actionName];
  if (!entry) return off("not_declared");
  if (entry.effect !== effect) return off("effect_mismatch");
  // A write is reusable only when the provider declares it as a write.
  if (effect !== "read" && entry.reuse !== "write") return off("declared");
  const reuse = entry.reuse === "write" && effect === "read" ? "read" : entry.reuse;
  return reuse === "none" ? off("declared") : { reuse, embedOrigins: entry.embedOrigins, basis: "declared" };
}

// The hosts a share may be framed on: its own choice, narrowed by what the provider allows now.
export function frameAncestorsFor(shareOrigins, allowed) {
  if (shareOrigins === "*" && allowed === "*") return "*";
  if (shareOrigins === "*") return [...allowed];
  if (allowed === "*") return [...shareOrigins];
  return shareOrigins.filter((o) => allowed.includes(o));
}
