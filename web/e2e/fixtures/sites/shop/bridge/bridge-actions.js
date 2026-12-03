// Fixture shop's shared actions (browser tests only): a public read, and a reservation made in
// this site's own window, where the visitor confirms or cancels.
const obj = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });
const hostOf = (o) => { try { return new URL(o).host; } catch { return null; } };

export function registerActions(x) {
  x.register({
    name: "get_stock",
    description: "Live stock for one item.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: obj({ sku: { type: "string", maxLength: 40, description: "Item SKU" } }, ["sku"]),
    execute: ({ sku }) => ({ sku, stock: 4, updatedAt: "2026-11-25T00:00:00.000Z" }),
  });
  x.register({
    name: "reserve_item",
    description: "Reserve one item, confirmed in the shop's own window.",
    effect: "irreversible",
    availability: "bridge",
    callerOrigins: ["http://localhost:3100"],
    confirmsInWindow: true,
    inputSchema: obj({ sku: { type: "string", maxLength: 40 }, quantity: { type: "integer", minimum: 1, maximum: 3 }, requested_from: { type: "string", maxLength: 200 } }, ["sku", "quantity"]),
    execute: (args, context) =>
      new Promise((resolve) => {
        const h = document.createElement("h1");
        h.textContent = "Fixture shop: reserve " + args.sku;
        const caller = document.createElement("p");
        caller.textContent = "Caller: " + hostOf(context?.callerOrigin);
        const from = document.createElement("p");
        const host = hostOf(args.requested_from);
        if (host) from.textContent = "Requested from " + host;
        const yes = document.createElement("button");
        yes.textContent = "Confirm";
        yes.onclick = () => resolve({ ok: true, reference: "SHOP-0001", summary: "Reserved " + args.quantity + " × " + args.sku + ".", verifyUrl: location.origin + "/api/receipts/check?reference=SHOP-0001&check=shopcheck" });
        const no = document.createElement("button");
        no.textContent = "Cancel";
        no.onclick = () => resolve({ ok: false, reason: "Cancelled in the shop's window." });
        document.body.append(h, caller, from, yes, no);
      }),
  });
}
