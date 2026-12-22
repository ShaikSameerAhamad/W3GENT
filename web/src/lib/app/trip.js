// The one trip across two shops: the fixed question and the facts read from their public data.
export const SCREEN_SKU = "SCR-PXL7A-01";
const IST_MS = 5.5 * 3600000;

export const visitDate = (now = Date.now()) => new Date(now + IST_MS + 3 * 86400000).toISOString().slice(0, 10);

export const bothShopsQuestion = (date) =>
  `My Zorvane 7A screen is broken. Ask VoltParts whether the Zorvane 7A screen is in stock and its price. Ask Mendwell for the labor cost of service "screen" on device PXL7A and the free slots on ${date}. Do not book or reserve anything.`;

export const bookingRequest = (date) => `Book a screen repair for my Zorvane 7A at Mendwell on ${date}. Show me the free times first.`;

export function partFacts(items) {
  const item = (items || []).find((i) => i.key === SCREEN_SKU);
  return item && typeof item.values?.stock === "number" ? { sku: item.key, stock: item.values?.stock ?? null, price: item.values?.price ?? null } : null;
}

export const slotFacts = (items) => (items || []).find((i) => i.key === "screen")?.values?.days_to_next_slot ?? (items || [])[0]?.values?.days_to_next_slot ?? null;
