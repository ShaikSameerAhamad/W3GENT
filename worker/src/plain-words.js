// A wait in plain words, for the Inbox and notifications. The browser says the same things
// (web/src/lib/app/wait-words.js); a test keeps the two alike. describe() in watch-core.js stays
// the exact condition, for the pages and chats where the visitor agrees to it.
const NAMES = { "BAT-PXL7A-01": "Zorvane 7A battery", "SCR-PXL7A-01": "Zorvane 7A screen" };
const OP_WORDS = { gt: "more than", gte: "at least", equals: "exactly", lte: "at most", lt: "less than" };
const isDays = (field) => /^days_(to|until)/i.test(String(field));
const days = (n) => `${n} ${n === 1 ? "day" : "days"}`;
const fieldWords = (field) => String(field).replace(/_/g, " ");

function itemWords(key) {
  const name = Object.hasOwn(NAMES, String(key)) ? NAMES[String(key)] : String(key);
  return /^[a-z][a-z ]*$/.test(name) ? name[0].toUpperCase() + name.slice(1) : name;
}

export function waitTitle({ itemValue, field, op, value }) {
  const item = itemWords(itemValue);
  if (field === "stock" && ((op === "gt" && value === 0) || (op === "gte" && value === 1))) return `${item} back in stock`;
  if (isDays(field) && (op === "lte" || op === "lt")) {
    const n = op === "lt" ? value - 1 : value;
    return `${item}: a slot ${n <= 0 ? "today" : `within ${days(n)}`}`;
  }
  return `${item}: ${fieldWords(field)} ${OP_WORDS[op] ?? op} ${value}`;
}

export function nowWords(field, value) {
  if (field === "in_stock") return value ? "in stock" : "out of stock";
  if (field === "stock") return value === 0 ? "sold out" : `${value} in stock`;
  if (isDays(field)) return value === 0 ? "a slot today" : `next slot in ${days(value)}`;
  return `${fieldWords(field)} ${value}`;
}

// A declared watch's row.
export const rowTitle = (r) => waitTitle({ itemValue: r.item_value, field: r.field, op: r.op, value: r.value });
