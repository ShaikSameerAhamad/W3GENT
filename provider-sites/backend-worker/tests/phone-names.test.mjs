// The demo phones carry made-up names (23 Dec 2026): nothing the shops publish names a real phone brand,
// while a visitor who types an old name still reaches the same device.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { DEVICES, findDevice, publicDevices, qRepair } from "../src/catalog.js";

const REAL = /pixel|galaxy|iphone|oneplus|samsung|\bapple\b|\bgoogle\b/i;
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("published device lists use only the made-up names, without the old aliases", () => {
  assert.deepEqual(publicDevices().map((d) => d.name), ["Zorvane 7A", "Tavrio S22", "Quellix 13", "Pexalo 11"]);
  assert.doesNotMatch(JSON.stringify(publicDevices()), REAL);
  assert.deepEqual(publicDevices().map((d) => d.id), DEVICES.map((d) => d.id));
  assert.doesNotMatch(JSON.stringify(qRepair("screen", "PXL7A")), REAL);
  assert.doesNotMatch(JSON.stringify(qRepair("screen", "unknown phone")), REAL);
});

test("old and new names both find the same device", () => {
  for (const [id, ...names] of [["PXL7A", "Zorvane 7A", "zorvane7a", "Google Pixel 7a", "Pixel 7a"], ["SGS22", "Tavrio S22", "Samsung Galaxy S22", "Galaxy S22"], ["IP13", "Quellix 13", "Apple iPhone 13", "iPhone 13"], ["OP11", "Pexalo 11", "OnePlus 11"]])
    for (const name of names) assert.equal(findDevice(name)?.id, id, name);
});

test("migration 0005 renames the parts and leaves stock, price, SKU and revision alone", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE parts(sku TEXT PRIMARY KEY,name TEXT,description TEXT,price INTEGER,stock INTEGER,revision INTEGER)");
  const add = db.prepare("INSERT INTO parts VALUES(?,?,?,?,?,?)");
  add.run("SCR-PXL7A-01", "Pixel 7a OLED screen", "A precision-matched OLED replacement display.", 2490, 0, 25);
  add.run("SCR-S22-01", "Galaxy S22 display assembly", "Full display assembly designed for Galaxy S22.", 3890, 5, 1);
  add.run("CHR-IP13-01", "iPhone 13 charging connector", "Charging connector flex assembly for iPhone 13.", 790, 14, 1);
  add.run("BAT-OP11-01", "OnePlus 11 replacement battery", "Power cell matched to OnePlus 11.", 1390, 9, 15);
  add.run("DEMO-PXL7A-01", "Pixel 7a replacement battery (demo part 1)", "Demo stock for trying W3GENT. Not a real part.", 1250, 0, 1);
  db.exec(read("../migrations/0005_made_up_names.sql"));
  const rows = db.prepare("SELECT * FROM parts ORDER BY sku").all().map((r) => ({ ...r }));
  assert.doesNotMatch(rows.map((r) => r.name + r.description).join(" "), REAL);
  assert.deepEqual(rows.find((r) => r.sku === "SCR-PXL7A-01"), { sku: "SCR-PXL7A-01", name: "Zorvane 7A OLED screen", description: "A precision-matched OLED replacement display.", price: 2490, stock: 0, revision: 25 });
  assert.deepEqual(rows.map((r) => r.name), ["Pexalo 11 replacement battery", "Quellix 13 charging connector", "Zorvane 7A replacement battery (demo part 1)", "Zorvane 7A OLED screen", "Tavrio S22 display assembly"]);
});

test("the shops' pages and agent files name no real phone brand", () => {
  for (const f of ["voltparts/public/index.html", "voltparts/public/agent-manifest.json", "voltparts/public/parts_supply.hocon", "mendwell/public/index.html", "mendwell/public/agent-manifest.json", "mendwell/public/repair_service.hocon", "mendwell/public/bridge/book-appointment-window.js"])
    assert.doesNotMatch(read("../../" + f).replace(/https?:\/\/\S+|Google AI Studio/g, ""), /pixel ?7|galaxy|iphone|oneplus|samsung/i, f);
});
