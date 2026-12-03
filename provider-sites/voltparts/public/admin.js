// VoltParts owner admin: change stock per SKU. Each save is checked against the revision
// the page loaded and is logged as an admin stock event.
import { escapeHtml as h, mountAdmin, mountDemand } from "./admin-core.js";

export async function saveStockRow(api, row, typed) {
  const text = String(typed).trim();
  const stock = Number(text);
  if (!/^\d{1,2}$/.test(text) || stock > 99) return { row, typed: text, message: "Enter a whole number from 0 to 99." };
  const r = await api("stock", { method: "POST", body: { sku: row.sku, stock, expectedRevision: row.revision } });
  if (r.ok) return { row: { ...row, stock: r.stock, revision: r.revision }, typed: String(r.stock), message: "Saved." };
  return { row, typed: text, message: r.reason || "Save failed." };
}

export function renderInventory(data, messages = {}, typed = {}) {
  const rows = data.parts.map((p) => `<tr data-sku="${h(p.sku)}" data-revision="${h(p.revision)}">
      <td>${h(p.sku)}</td><td>${h(p.name)}</td>
      <td><input type="number" min="0" max="99" step="1" aria-label="Stock for ${h(p.sku)}" value="${h(typed[p.sku] ?? p.stock)}"></td>
      <td>${h(p.revision)}</td>
      <td><button type="button" data-save>Save</button><p class="admin-msg">${h(messages[p.sku] || "")}</p></td></tr>`).join("");
  const events = data.events.map((e) => `<tr><td>${h(e.changed_at)}</td><td>${h(e.sku)}</td><td>${h(e.previous_stock)} → ${h(e.next_stock)}</td><td>${h(e.source)}</td></tr>`).join("");
  const reservations = data.reservations.map((r) => `<tr><td>${h(r.created_at)}</td><td>${h(r.reference)}</td><td>${h(r.sku)}</td><td>${h(r.quantity)}</td><td>${h(r.email)}</td></tr>`).join("");
  return `<section class="panel"><h2>Stock</h2><p>Changes show at once in the public availability feed that partner agents and W3GENT read.</p>
    <table class="admin-table"><thead><tr><th>SKU</th><th>Part</th><th>Stock</th><th>Revision</th><th></th></tr></thead><tbody>${rows}</tbody></table></section>
    <section class="panel"><h2>Recent stock changes</h2><table class="admin-table"><thead><tr><th>When (UTC)</th><th>SKU</th><th>Change</th><th>Source</th></tr></thead><tbody>${events || '<tr><td colspan="4">None yet.</td></tr>'}</tbody></table></section>
    <section class="panel"><h2>Recent reservations</h2><table class="admin-table"><thead><tr><th>When (UTC)</th><th>Reference</th><th>SKU</th><th>Qty</th><th>Email</th></tr></thead><tbody>${reservations || '<tr><td colspan="5">None yet.</td></tr>'}</tbody></table></section>`;
}

async function render(api, root) {
  const data = await api("inventory");
  if (data.status === 401) return false;
  if (!data.ok) { root.innerHTML = `<p class="admin-msg">${h(data.reason || "Could not load stock.")}</p>`; return true; }
  const messages = {}, typed = {};
  const draw = () => { root.innerHTML = renderInventory(data, messages, typed); void mountDemand(api, root); };
  draw();
  root.onclick = async (event) => {
    const button = event.target.closest("[data-save]");
    if (!button) return;
    const tr = button.closest("tr");
    const row = data.parts.find((p) => p.sku === tr.dataset.sku);
    button.disabled = true;
    const out = await saveStockRow(api, row, tr.querySelector("input").value);
    if (out.message === "Please sign in." || out.message === "Please sign in again.") return render(api, root);
    Object.assign(row, out.row);
    messages[row.sku] = out.message;
    typed[row.sku] = out.typed;
    draw();
  };
  return true;
}

if (typeof document !== "undefined") mountAdmin({ title: "VoltParts stock admin", render });
