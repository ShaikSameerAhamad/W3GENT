// Differentiator 4: Mendwell's public next-slot feed, which W3GENT can watch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../backend-worker/src/index.js";
import { mendEnv, voltEnv, callWorker } from "../backend-worker/tests/helpers.mjs";
import { dates, allowedTimes } from "../backend-worker/src/catalog.js";
import { parseDeclaration } from "../../worker/src/declaration.js";

const get = (env) => callWorker(worker, env, "GET", "/api/public/slots.json", { auth: null });

test("the feed says how many days until each service's next free slot, with CORS and nothing else", async () => {
  const e = mendEnv();
  const r = await get(e);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(r.json.items.map((i) => i.serviceId), ["screen", "battery", "charging", "diagnostic"]);
  assert.deepEqual(Object.keys(r.json.items[0]).sort(), ["days_to_next_slot", "serviceId"]);
  assert.equal(r.json.items[0].days_to_next_slot, 1);
  const block = (d) => Promise.all(allowedTimes.map((t) => e.DB.prepare("INSERT INTO blocked_slots(slot_at, created_at) VALUES(?,?)").bind(d + "T" + t + ":00", d).run()));
  await block(dates()[0]);
  await block(dates()[1]);
  assert.equal((await get(e)).json.items[1].days_to_next_slot, 3);
  for (const d of dates().slice(2)) await block(d);
  assert.equal((await get(e)).json.items[1].days_to_next_slot, 99);
  assert.notEqual((await get(voltEnv())).status, 200);
});

test("Mendwell declares the feed as watchable, followed by a booking", () => {
  const d = parseDeclaration(JSON.parse(readFileSync(new URL("../mendwell/public/.well-known/w3gent.json", import.meta.url), "utf8")));
  assert.equal(d.ok, true, d.reason);
  const w = d.declaration.capabilities.get_open_slots.watch;
  assert.deepEqual([w.feed_url, w.item_key, w.followup_action, w.safe_fields.map((f) => f.name)], ["https://mendwell-agentic.vercel.app/api/public/slots.json", "serviceId", "book_appointment", ["days_to_next_slot"]]);
});
