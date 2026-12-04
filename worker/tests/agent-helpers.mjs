// A fake web for the agent-facing tests (differentiator 7): one site with agent files,
// VoltParts' declaration and feed, and the two discovery sources behind the open index.
import { env as baseEnv } from "./helpers.mjs";
import { BASE, VOLT_DECL, DECL_URL, restoreFetch } from "./reuse-helpers.mjs";
import { DIRECTORY_URL, resetDiscoveryMemo } from "../src/discovery.js";

import { resetAgentMemo } from "../src/agent-tools.js";

export { BASE, restoreFetch };
export const NOW = "2026-12-04T10:00:00.000Z";
export const SITE = "https://shop.example";

const MANIFEST = { networks: [{ name: "shop_net", front_man: "front", hocon: "./shop_net.network.json" }] };
const NETWORK = { tools: [{ name: "front" }, { name: "helper" }] };
const DIRECTORY = "| URL | Name | Description | Team | Agent |\n|---|---|---|---|---|\n| https://pizza.example/ | Pizza Place | Pizza ordering | - | - |\n| https://boats.example/ | Harbor Boats | Boat tours | - | - |\n";
const cors = { "access-control-allow-origin": "*" };

export function env(overrides = {}) {
  resetDiscoveryMemo();
  resetAgentMemo();
  return baseEnv(overrides);
}

// state.broken: the site's network file answers 503. state.log: every address fetched.
export function fakeWeb(state = {}) {
  state.log = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    state.log.push(u);
    if (u === SITE + "/agent-manifest.json") return new Response(JSON.stringify(MANIFEST), { headers: cors });
    if (u === SITE + "/shop_net.network.json") return state.broken ? new Response("x", { status: 503 }) : new Response(JSON.stringify(NETWORK), { headers: cors });
    if (u === DECL_URL) return new Response(JSON.stringify(VOLT_DECL));
    if (u === DIRECTORY_URL) return new Response(DIRECTORY);
    if (u.startsWith("https://api.nandaindex.org/")) return new Response("[]", { headers: { "content-type": "application/json" } });
    return new Response("not found", { status: 404 });
  };
  return state;
}

export const ctx = (e, over = {}) => ({ db: e.DB, env: e, ip: "203.0.113.5", now: NOW, ...over });
export const later = (hours) => new Date(Date.parse(NOW) + hours * 3600000).toISOString();
export const watchArgs = (over = {}) => ({ site: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, ...over });
