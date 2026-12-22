import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApi, logout } from "../shared/public/admin-core.js";
import { saveStockRow, renderInventory } from "../voltparts/public/admin.js";
import { renderSlots } from "../mendwell/public/admin.js";

const root = (p) => fileURLToPath(new URL("../" + p, import.meta.url));

function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined });
    const [status, body] = responses.shift() ?? [200, { ok: true }];
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { calls, impl };
}

test("VoltParts save sends {sku, stock, expectedRevision} from the row and re-renders the new revision", async () => {
  const f = fakeFetch([[200, { ok: true, sku: "SCR-PXL7A-01", stock: 3, revision: 5 }]]);
  const api = createApi(f.impl);
  const out = await saveStockRow(api, { sku: "SCR-PXL7A-01", name: "Zorvane 7A OLED screen", stock: 0, revision: 4 }, "3");
  assert.equal(f.calls[0].url, "/api/admin/stock");
  assert.equal(f.calls[0].init.method, "POST");
  assert.deepEqual(f.calls[0].body, { sku: "SCR-PXL7A-01", stock: 3, expectedRevision: 4 });
  assert.deepEqual(out.row, { sku: "SCR-PXL7A-01", name: "Zorvane 7A OLED screen", stock: 3, revision: 5 });
  const html = renderInventory({ parts: [out.row], events: [], reservations: [] }, { "SCR-PXL7A-01": out.message });
  assert.match(html, /data-sku="SCR-PXL7A-01"/);
  assert.match(html, /data-revision="5"/);
  assert.match(html, /value="3"/);
});

test("a 409 shows the reason and keeps the typed value", async () => {
  const reason = "Stock changed since you loaded this page. Reload and try again.";
  const f = fakeFetch([[409, { ok: false, reason }]]);
  const out = await saveStockRow(createApi(f.impl), { sku: "BAT-S22-01", name: "Tavrio S22 battery", stock: 11, revision: 2 }, "5");
  assert.equal(out.message, reason);
  assert.equal(out.typed, "5");
  assert.equal(out.row.revision, 2);
  const html = renderInventory({ parts: [out.row], events: [], reservations: [] }, { "BAT-S22-01": out.message }, { "BAT-S22-01": out.typed });
  assert.match(html, /value="5"/);
  assert.ok(html.includes(reason));
});

test("a non-number stock is refused before any request", async () => {
  const f = fakeFetch([]);
  const out = await saveStockRow(createApi(f.impl), { sku: "X", name: "X", stock: 1, revision: 1 }, "abc");
  assert.equal(f.calls.length, 0);
  assert.equal(out.message, "Enter a whole number from 0 to 99.");
});

test("inventory output escapes HTML from data", () => {
  const html = renderInventory({ parts: [{ sku: "A", name: "<img src=x onerror=alert(1)>", stock: 1, revision: 1 }], events: [], reservations: [] });
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;img"));
});

test("Mendwell shows Booked with no button for a booked slot, Unblock for blocked, Block for free", () => {
  const date = "2026-12-01";
  const html = renderSlots(
    { times: ["09:30", "11:00", "14:00", "16:30"], appointments: [{ reference: "MW-1", serviceId: "battery", deviceId: "PXL7A", slotAt: `${date}T09:30:00` }], blocked: [`${date}T11:00:00`] },
    date,
  );
  const cell = (t) => html.match(new RegExp(`<div class="slot[^"]*" data-time="${t}">(.*?)</div>`))[1];
  assert.ok(cell("09:30").includes("Booked"));
  assert.ok(!cell("09:30").includes("<button"));
  assert.ok(cell("11:00").includes(">Unblock<"));
  assert.ok(cell("14:00").includes(">Block<"));
});

test("logout calls DELETE session", async () => {
  const f = fakeFetch([[200, { ok: true }]]);
  await logout(createApi(f.impl));
  assert.equal(f.calls[0].url, "/api/admin/session");
  assert.equal(f.calls[0].init.method, "DELETE");
});

test("no admin link in either public page", () => {
  for (const site of ["voltparts", "mendwell"]) {
    const html = readFileSync(root(`${site}/public/index.html`), "utf8");
    assert.ok(!/href="\/admin/.test(html), `${site} links to /admin`);
  }
});

test("admin pages are noindex and load only same-origin module scripts", () => {
  for (const site of ["voltparts", "mendwell"]) {
    const html = readFileSync(root(`${site}/public/admin.html`), "utf8");
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.ok(!/<script(?![^>]*src="\/)/.test(html), "inline or foreign script");
  }
});
