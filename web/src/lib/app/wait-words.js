// A wait in plain words: what the two-shop form and its alert say instead of the feed's own names.
import { itemName } from "./wait.js";

export const OP_WORDS = { gt: "more than", gte: "at least", equals: "exactly", lte: "at most", lt: "less than" };
const isDays = (field) => /^days_(to|until)/i.test(String(field));
const days = (n) => `${n} ${n === 1 ? "day" : "days"}`;

export const fieldWords = (field) => String(field).replace(/_/g, " ");

// A known part by its name, a plain id ("screen") with a capital, a code as the site writes it.
export function itemWords(key) {
  const name = itemName(key);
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

// The condition alone, for a list that already names the item.
export const whenWords = (c) => waitTitle({ ...c, itemValue: "" }).replace(/^:? /, "");

export function nowWords(field, value) {
  if (field === "in_stock") return value ? "in stock" : "out of stock";
  if (field === "stock") return value === 0 ? "sold out" : `${value} in stock`;
  if (isDays(field)) return value === 0 ? "a slot today" : `next slot in ${days(value)}`;
  return `${fieldWords(field)} ${value}`;
}

// A watch's heading: a shop that published no W3GENT file already has its own plain words.
export const watchTitle = (w) => (w.source === "woocommerce" ? w.describe.title : waitTitle(w));

// The two-shop wait as it opens: the sold-out screen, and a screen repair slot. Null when either
// site no longer shares that number, so the form is never half right.
export function pairStart(caps, examples) {
  const side = (id, item) => {
    const x = examples.find((e) => e.id === id);
    const cap = x && caps.find((c) => c.bridgeUrl.startsWith(x.provider + "/") && c.watch?.safe_fields?.some((f) => f.name === x.field));
    return cap ? { capabilityId: cap.id, itemValue: item ?? x.item, field: x.field, op: x.op, value: String(x.value) } : null;
  };
  const sides = [side("screen"), side("slot", "screen")];
  return sides.every(Boolean) ? sides : null;
}
