// The fixture shop's bridge catalog, as W3GENT reads it (shared by reuse and watch tests).
const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
export const SHOP_CATALOG = [
  { name: "get_stock", description: "Live stock for one item.", effect: "read", availability: "bridge", inputSchema: obj({ sku: { type: "string", maxLength: 40, description: "Item SKU" } }, ["sku"]) },
  { name: "reserve_item", description: "Reserve one item, confirmed in the shop's own window.", effect: "irreversible", availability: "bridge", inputSchema: obj({ sku: { type: "string", maxLength: 40 }, quantity: { type: "integer", minimum: 1, maximum: 3 }, requested_from: { type: "string", maxLength: 200 } }, ["sku", "quantity"]) },
];
