// Shared set-up for the O2 owner tests: VoltParts' real files served by a fake fetch, a site added
// and verified by a workspace, and watches seeded straight into D1.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { callWorker, S1 } from "./helpers.mjs";

const fixture = (f) => readFileSync(new URL("../../web/tests/fixtures/voltparts/" + f, import.meta.url), "utf8");
export const MANIFEST = fixture("agent-manifest.json");
export const NETWORK = fixture("parts_supply.network.json");
export const BASE = "https://voltparts-agentic.vercel.app";
export const NET = BASE + "/parts_supply";
export const VERIFY = BASE + "/.well-known/w3gent-verify.txt";
const CORS = { "access-control-allow-origin": "*" };
export const snapshot = { name: "parts_supply", brand: "VoltParts", description: "Phone parts with live stock.", frontMan: "parts_assistant", agents: [], edges: [] };
export const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });

// state: { code, down, manifestHeaders, extra: { [url]: () => Response } }
export function serve(state) {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (state.down) throw new TypeError("network down");
    if (state.extra?.[u]) return state.extra[u](init);
    if (u === VERIFY) return state.code ? new Response(state.code, { status: 200 }) : new Response("no", { status: 404 });
    if (u === BASE + "/agent-manifest.json") return new Response(state.manifest ?? MANIFEST, { status: 200, headers: state.manifestHeaders ?? CORS });
    if (u === BASE + "/parts_supply.network.json") return new Response(state.network ?? NETWORK, { status: 200, headers: CORS });
    return new Response("not found", { status: 404 });
  };
}

export async function addSite(e, secret = S1, networkUrl = NET) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  const r = await call(e, "POST", "/sites", { secret, body: { networkUrl, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } });
  assert.equal(r.status, 200, r.text);
  return r.json.site;
}

export async function verify(e, state, site, secret = S1) {
  const { code } = (await call(e, "POST", `/sites/${site.id}/verify`, { secret })).json.verification;
  state.code = (state.code ? state.code + "\n" : "") + code;
  const r = await call(e, "POST", `/sites/${site.id}/verify/check`, { secret });
  assert.equal(r.json.verification.status, "verified", r.text);
}

let n = 0;
// One active watch row, as if a workspace had started it (only the columns demand and runs read).
export function seedWatch(e, { ws, origin = BASE, action = "get_part_availability", item = "BAT-1", field = "stock", op = "gt", value = 0, status = "active", createdAt = "2026-11-20T10:00:00.000Z", requestedBy = null, followup = "reserve_part" }) {
  const id = "wat_" + String(++n).padStart(12, "0");
  e.DB.raw
    .prepare(
      "INSERT INTO watches(id, workspace_id, site_id, capability_id, origin, provider_name, action_name, followup_action, feed_url, item_key, item_value, field, op, value, cadence, status, due_at, created_at, requested_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    )
    .run(id, ws, "", "", origin, "VoltParts", action, followup, origin + "/api/stock", "sku", item, field, op, value, 300, status, createdAt, createdAt, requestedBy);
  return id;
}

export const wsId = (e, secretHashRow = 0) => e.DB.raw.prepare("SELECT id FROM workspaces ORDER BY created_at, rowid").all()[secretHashRow].id;
