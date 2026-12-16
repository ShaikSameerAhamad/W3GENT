// Compare's structured rows (refine design §7.2): only values a site's own declared feed gives for
// an item the person picked. Free-text answers never become numbers here.
// Whole amounts without decimals; any other amount with its currency's own decimals, never rounded away.
const money = (p) => new Intl.NumberFormat("en-IN", { style: "currency", currency: p.currency, ...(Number.isInteger(p.amount) ? { maximumFractionDigits: 0 } : {}) }).format(p.amount);
const whenText = (w) => (typeof w.days === "number" ? `Next slot in ${w.days} ${w.days === 1 ? "day" : "days"}` : w.at ? `At ${new Date(w.at).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : null);

// The fields one feed item may show: a declared numeric `price` (with the feed's own currency), and
// a declared `days_to_next_slot` or ISO time (`time`, `at`, `slot`).
export function pickFields(item, watch, feed) {
  const declared = new Map((watch?.safe_fields ?? []).map((f) => [f.name, f.type]));
  const out = {};
  if (declared.has("price") && typeof item?.price === "number" && typeof feed?.currency === "string") out.price = { amount: item.price, currency: feed.currency };
  if (declared.has("days_to_next_slot") && Number.isInteger(item?.days_to_next_slot)) out.when = { days: item.days_to_next_slot };
  else for (const k of ["time", "at", "slot"]) if (declared.has(k) && typeof item?.[k] === "string" && !Number.isNaN(Date.parse(item[k]))) { out.when = { at: item[k] }; break; }
  return out;
}

export function compareRows(picks) {
  const list = picks ?? [];
  const price = list.map((p) => (p.fields?.price ? money(p.fields.price) : null));
  const when = list.map((p) => (p.fields?.when ? whenText(p.fields.when) : null));
  let together = null;
  if (list.length === 2) {
    const [a, b] = list.map((p) => p.fields?.price);
    const w = list.map((p) => p.fields?.when).find(Boolean);
    if (a && b && a.currency === b.currency && w) together = { total: money({ amount: a.amount + b.amount, currency: a.currency }), doneBy: whenText(w) };
  }
  return { price, when, together };
}
