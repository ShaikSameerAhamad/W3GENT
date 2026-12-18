// Shop owner (demo): lists the sample parts and sets one part's stock through VoltParts' own API.
const list = document.getElementById("owner-parts");
const status = document.getElementById("owner-status");
const RESTOCK = 5;

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function button(label, onClick, outline) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = outline ? "btn outline" : "btn";
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

async function setStock(part, stock, row) {
  for (const b of row.querySelectorAll("button")) b.disabled = true;
  status.textContent = `Saving ${part.name}…`;
  try {
    const r = await fetch("/api/demo-owner/stock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sku: part.sku, stock }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.ok) throw new Error(out.reason || "The change was not saved.");
    part.stock = out.stock;
    row.querySelector(".stock").textContent = String(out.stock);
    status.textContent = out.stock === 0 ? `${part.name} is now sold out.` : `${part.name} now has ${out.stock} in stock. A W3GENT watch on it alerts within about a minute.`;
  } catch (e) {
    status.textContent = e.message || "The change was not saved.";
  } finally {
    for (const b of row.querySelectorAll("button")) b.disabled = false;
  }
}

function render(parts) {
  list.replaceChildren(
    ...parts.map((part) => {
      const row = document.createElement("tr");
      const actions = cell("", "actions");
      actions.append(
        button("Set sold out", () => setStock(part, 0, row), true),
        button(`Restock +${RESTOCK}`, () => setStock(part, Math.min(99, part.stock + RESTOCK), row)),
      );
      row.append(cell(`${part.name} (${part.deviceName})`), cell(part.sku), cell(String(part.stock), "stock"), actions);
      return row;
    }),
  );
}

fetch("/api/catalog")
  .then((r) => r.json())
  .then((data) => {
    if (!data.ok || !Array.isArray(data.parts)) throw new Error();
    render(data.parts);
  })
  .catch(() => {
    list.replaceChildren();
    const row = document.createElement("tr");
    const td = cell("Stock could not be loaded. Reload the page.");
    td.colSpan = 4;
    row.append(td);
    list.append(row);
  });
