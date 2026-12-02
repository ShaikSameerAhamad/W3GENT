// reserve_part shared with partner sites: the reservation is made in VoltParts' own window,
// where the visitor confirms and types their details. The caller gets only the reference.
import { renderForm } from "./write-form.js";
import { runWindow, getJson, hostOf, requestedFrom } from "./write-flow.js";
import { PARTNER_WRITE_ORIGINS } from "./callers.js";

const money = (n) => "₹" + Number(n).toLocaleString("en-IN");

export const ReservePart = {
  definition({ skus } = {}) {
    return {
      name: "reserve_part",
      description: "Reserve a VoltParts part (1-3 units, no payment) in one call. Call get_part_availability first and use its SKU. A VoltParts window opens where the visitor checks it and types their own name and email, so never ask for them. Returns only once the visitor confirms or cancels there: with ok true it is reserved and you get the reference; ok false gives VoltParts' reason. Call it only when the visitor asks to reserve.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: PARTNER_WRITE_ORIGINS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["sku", "quantity"],
        properties: {
          sku: { type: "string", ...(skus?.length ? { enum: skus } : {}), description: "Part SKU from get_part_availability." },
          quantity: { type: "integer", minimum: 1, maximum: 3, description: "How many units, 1 to 3." },
          requested_from: { type: "string", maxLength: 200, description: "Only for embeds: the page that asked, as reported by the calling site." },
        },
      },
      execute: (args, context) => ReservePart.start(args, context),
    };
  },

  async start(args, context, { fetchImpl = (...a) => fetch(...a), render = renderForm, holdMs, storage } = {}) {
    const quote = await getJson(fetchImpl, `/api/quote?sku=${encodeURIComponent(args.sku)}&quantity=${args.quantity}`);
    if (!quote.ok) return { ok: false, reason: quote.reason || "VoltParts cannot reserve this part." };
    const caller = hostOf(context?.callerOrigin);
    const page = requestedFrom(context?.callerOrigin, args.requested_from);
    return runWindow({
      fetchImpl,
      render,
      holdMs,
      storage,
      cancelReason: "The visitor cancelled in VoltParts' window. Nothing was reserved.",
      spec: {
        siteName: "VoltParts",
        title: "Reserve your part",
        theme: "parts",
        requestedBy: caller,
        intro: `The assistant on ${caller} asked VoltParts${page ? `, for a page on ${page},` : ""} to reserve this part for you. Check it, then add your details here. The chat only receives the reservation reference.`,
        privacyNote: "Your name and email stay with VoltParts. No payment is taken.",
        doneTitle: "Part reserved",
        lines: [`Part: ${quote.name}`, `SKU: ${quote.sku}`, `Quantity: ${quote.quantity}`, `Total: ${money(quote.total)}`, "No payment is collected."],
        confirmLabel: "Reserve part",
      },
      post: async (f, details, key) =>
        (await f("/api/reservations", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...details, sku: quote.sku, quantity: quote.quantity, expectedRevision: quote.expectedRevision, idempotencyKey: key }),
        })).json(),
      success: (r) => ({
        result: {
          ok: true,
          reference: r.reference,
          // For the visitor's records on W3GENT: a status-only check link, never the proof.
          verifyUrl: `${globalThis.location?.origin ?? ""}/api/receipts/check?reference=${encodeURIComponent(r.reference)}&check=${encodeURIComponent(r.check)}`,
          status: r.status,
          summary: `Reserved ${r.quantity} × ${quote.name} (${r.sku}), total ${money(r.total)}. No payment collected.`,
          note: "Done. The visitor confirmed and typed their details in VoltParts' window.",
        },
        doneLines: [`${r.quantity} × ${quote.name}, total ${money(r.total)}. No payment is collected.`],
        receiptUrl: `/api/reservations/verify?reference=${encodeURIComponent(r.reference)}&proof=${encodeURIComponent(r.proof)}`,
      }),
    });
  },
};
