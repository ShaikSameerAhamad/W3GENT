import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSnapshot } from "../src/lib/agentic/snapshot.js";
import { layoutGraph } from "../src/lib/agentic/graph.js";
import { buildConnectionExport } from "../src/lib/agentic/export.js";

const read = (f) => JSON.parse(readFileSync(new URL("./fixtures/voltparts/" + f, import.meta.url), "utf8"));
const snapshot = buildSnapshot(read("agent-manifest.json"), read("parts_supply.network.json"), "parts_supply");

test("layout is deterministic and layered", () => {
  const g = layoutGraph(snapshot);
  const node = (id) => g.nodes.find((n) => n.id === id);
  assert.equal(node("parts_assistant").kind, "front");
  assert.equal(node("parts_assistant").y, 0);
  assert.equal(node("compatibility_analyst").y, 110);
  const last = Math.max(...g.nodes.map((n) => n.y));
  assert.equal(node("https://mendwell-agentic.vercel.app/repair_service").y, last);
  assert.equal(node("https://mendwell-agentic.vercel.app/repair_service").kind, "peer");
  assert.equal(node("website_reserve_part").y, last);
  assert.equal(node("website_reserve_part").kind, "action");
  assert.deepEqual(layoutGraph(snapshot), g);
  for (const n of g.nodes) assert.ok(n.x >= 0 && n.x + 160 <= g.width, n.id);
  const sameRow = g.nodes.filter((n) => n.y === last).map((n) => n.x).sort((a, b) => a - b);
  for (let i = 1; i < sameRow.length; i++) assert.equal(sameRow[i] - sameRow[i - 1], 200);
});

test("no node or edge is invented", () => {
  const g = layoutGraph(snapshot);
  const declared = new Set([...snapshot.agents.map((a) => a.name), ...snapshot.peers, ...snapshot.mcps, ...snapshot.actions.map((a) => "website_" + a)]);
  for (const n of g.nodes) assert.ok(declared.has(n.id), "invented node " + n.id);
  assert.deepEqual(g.edges, snapshot.edges);
});

test("export matches Cognizant's check_partner suggestion", () => {
  const ex = buildConnectionExport(
    { networkName: "w3gent", origin: "https://w3gent.vercel.app" },
    { networkUrl: "https://voltparts-agentic.vercel.app/parts_supply", origin: "https://voltparts-agentic.vercel.app", networkName: "parts_supply", label: "VoltParts" },
  );
  assert.deepEqual(ex.allowedPeers, ["https://voltparts-agentic.vercel.app"]);
  assert.equal(ex.toolRef, "https://voltparts-agentic.vercel.app/parts_supply");
  assert.deepEqual(ex.linksJson, { version: 1, networks: { w3gent: { parts_supply: "https://voltparts-agentic.vercel.app/parts_supply" } } });
  assert.deepEqual(ex.linkLabel, { "https://voltparts-agentic.vercel.app/parts_supply": "VoltParts" });
  assert.equal(
    ex.writesNote,
    "If your site needs to start bookings or other writes on https://voltparts-agentic.vercel.app, ask its owner to add https://w3gent.vercel.app to the allowed callers in its bridge (bridge/callers.js on sites built with Cognizant's agentify skill).",
  );
});
