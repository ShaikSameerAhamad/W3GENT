// Shared setup for the reuse tests: a fake web holding VoltParts' declaration and verification
// file, a workspace with VoltParts imported, and its bridge catalog captured.
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { callWorker, S1 } from "./helpers.mjs";

export const BASE = "https://voltparts-agentic.vercel.app";
export const NET = BASE + "/parts_supply";
export const DECL_URL = BASE + "/.well-known/w3gent.json";
export const VERIFY = BASE + "/.well-known/w3gent-verify.txt";
export const VOLT_DECL = JSON.parse(readFileSync(new URL("../../community/examples/voltparts.w3gent.json", import.meta.url), "utf8"));
export const BRIDGE = BASE + "/bridge/action-bridge.html";
const obj = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
export const CATALOG = [
  { name: "get_parts_catalog", description: "Public catalogue.", effect: "read", availability: "bridge", inputSchema: obj() },
  { name: "get_part_availability", description: "Public live SKU price/stock.", effect: "read", availability: "bridge", inputSchema: obj({ sku: { type: "string" }, quantity: { type: "integer", minimum: 1, maximum: 3 } }, ["sku", "quantity"]) },
  { name: "reserve_part", description: "Reserve a part.", effect: "irreversible", availability: "bridge", inputSchema: obj({ sku: { type: "string" }, quantity: { type: "integer" } }, ["sku", "quantity"]) },
];
const snapshot = { name: "parts_supply", frontMan: "parts_assistant", agents: [], edges: [] };

const realFetch = globalThis.fetch;
export const restoreFetch = () => {
  globalThis.fetch = realFetch;
};

// state.decl: the declaration object, a string body, null (404), "timeout" or a status number.
// state.code: what the verification file holds (null = 404).
export function serve(state) {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    state.requests = (state.requests || 0) + 1;
    if (u === DECL_URL) {
      const d = state.decl;
      if (d === null) return new Response("no", { status: 404 });
      if (d === "timeout") throw new TypeError("network down");
      if (typeof d === "number") return new Response("x", { status: d });
      return new Response(typeof d === "string" ? d : JSON.stringify(d), { status: 200 });
    }
    if (u === VERIFY) return state.code == null ? new Response("no", { status: 404 }) : new Response(state.code, { status: 200 });
    return new Response("not found", { status: 404 });
  };
}

export const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });

export async function siteWithCapabilities(e, { secret = S1, catalog = CATALOG } = {}) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  const site = (await call(e, "POST", "/sites", { secret, body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } })).json.site;
  const r = await call(e, "POST", `/sites/${site.id}/capabilities`, { secret, body: { bridgeUrl: BRIDGE, providerName: "VoltParts Agent", catalog } });
  return { site, r, caps: Object.fromEntries((r.json?.capabilities || []).map((c) => [c.actionName, c])) };
}

export async function verify(e, state, site, secret = S1) {
  const { code } = (await call(e, "POST", `/sites/${site.id}/verify`, { secret })).json.verification;
  state.code = (state.code ? state.code + "\n" : "") + code;
  return (await call(e, "POST", `/sites/${site.id}/verify/check`, { secret })).json.verification.status;
}
