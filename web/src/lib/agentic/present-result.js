// A site's answer, as a visitor reads it: plain facts, plus one table when the answer holds a list
// of items (slots, parts). Bookkeeping fields (ok, demo, revisions) never show; money shows in the
// answer's currency; a field with a ...Display twin shows the twin. Text only, never HTML.
const HIDDEN = new Set(["ok", "demo", "currency", "priceUnits", "requestId", "expectedRevision", "revision", "timezone"]);
const MONEY = /price|total|cost|amount|fee/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const MAX_ROWS = 30;
const MAX_FACTS = 12;

export function labelOf(key) {
  const words = String(key)
    .replace(/Display$/, "")
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Value";
}

const plain = (v) => v === null || ["string", "number", "boolean"].includes(typeof v);
const isRow = (x) => x && typeof x === "object" && !Array.isArray(x);

function show(v, key, currency) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "✓" : "—";
  if (typeof v === "number" && currency && MONEY.test(key)) {
    try {
      return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: Number.isInteger(v) ? 0 : 2 }).format(v);
    } catch {
      return String(v);
    }
  }
  return String(v).slice(0, 200);
}

// Keys to show from one object: hidden and empty ones out, x replaced by xDisplay.
function visible(obj) {
  return Object.keys(obj).filter((k) => !HIDDEN.has(k) && !(obj[k + "Display"] !== undefined && !k.endsWith("Display")));
}

function tableOf(list, currency) {
  const items = list.filter(isRow).slice(0, MAX_ROWS);
  let columns = [];
  for (const it of items) for (const k of visible(it)) if (plain(it[k]) && !columns.includes(k)) columns.push(k);
  // An ISO time next to a time or date column says the same thing twice.
  if (columns.some((c) => /^(time|date)$/i.test(c))) columns = columns.filter((c) => !items.every((it) => it[c] == null || ISO.test(String(it[c]))));
  return {
    columns: columns.map(labelOf),
    rows: items.map((it) => ({ cells: columns.map((c) => show(it[c], c, currency)), raw: it, enabled: (it.available ?? true) !== false })),
  };
}

export function presentResult(value) {
  const out = { facts: [], table: null, note: null, empty: true, refused: false };
  if (!value || typeof value !== "object") {
    if (plain(value) && value !== null) {
      out.facts.push(["Result", show(value, "", null)]);
      out.empty = false;
    }
    return out;
  }
  const obj = Array.isArray(value) ? { items: value } : value;
  const currency = typeof obj.currency === "string" && /^[A-Z]{3}$/.test(obj.currency) ? obj.currency : null;
  out.refused = obj.ok === false;
  if (typeof obj.timezone === "string" && obj.timezone) out.note = `Times in ${obj.timezone}`;
  for (const k of visible(obj)) {
    const v = obj[k];
    if (Array.isArray(v)) {
      if (!out.table && v.some(isRow)) out.table = tableOf(v, currency);
      else if (v.length && v.every(plain)) out.facts.push([labelOf(k), v.slice(0, 20).map((x) => show(x, k, currency)).join(", ")]);
    } else if (plain(v) && out.facts.length < MAX_FACTS) out.facts.push([labelOf(k), show(v, k, currency)]);
  }
  out.empty = !out.facts.length && !(out.table && out.table.rows.length);
  if (out.table && !out.table.rows.length) out.table = null;
  return out;
}
