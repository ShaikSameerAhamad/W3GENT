// book_appointment shared with partner sites: the booking is made in Mendwell's own window,
// where the visitor confirms and types their details. The caller gets only the reference.
import { renderForm } from "./write-form.js";
import { runWindow, getJson, hostOf, requestedFrom } from "./write-flow.js";
import { PARTNER_WRITE_ORIGINS } from "./callers.js";

const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const TIMES = ["09:30", "11:00", "14:00", "16:30"];

export const BookAppointment = {
  definition({ serviceIds } = {}) {
    return {
      name: "book_appointment",
      description: "Book a Mendwell repair appointment (labor only, no payment) in one call. Call get_open_slots first and use a free time. A Mendwell window opens where the visitor checks it and types their own name and email, so never ask for them. Returns only once the visitor confirms or cancels there: with ok true it is booked and you get the reference; ok false gives Mendwell's reason. Call it only when the visitor asks to book.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: PARTNER_WRITE_ORIGINS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "device", "date", "time"],
        properties: {
          serviceId: { type: "string", ...(serviceIds?.length ? { enum: serviceIds } : {}), description: "Service id from list_repair_services." },
          device: { type: "string", maxLength: 60, description: "Exact device model, such as Google Pixel 7a." },
          date: { type: "string", maxLength: 10, description: "Date YYYY-MM-DD from get_open_slots." },
          time: { type: "string", enum: TIMES, description: "A free time from get_open_slots, IST." },
          requested_from: { type: "string", maxLength: 200, description: "Only for embeds: the page that asked, as reported by the calling site." },
        },
      },
      execute: (args, context) => BookAppointment.start(args, context),
    };
  },

  async start(args, context, { fetchImpl = (...a) => fetch(...a), render = renderForm, holdMs, storage } = {}) {
    const q = (s) => encodeURIComponent(s);
    const slots = await getJson(fetchImpl, `/api/slots?serviceId=${q(args.serviceId)}&date=${q(args.date)}`);
    if (!slots.ok) return { ok: false, reason: slots.reason || "Mendwell cannot book that date." };
    if (!slots.slots.some((s) => s.time === args.time && s.available)) return { ok: false, reason: "That time is no longer available. Ask Mendwell for open slots." };
    const est = await getJson(fetchImpl, `/api/estimate?serviceId=${q(args.serviceId)}&device=${q(args.device)}`);
    if (!est.ok) return { ok: false, reason: est.reason || "Mendwell cannot repair that device." };
    const caller = hostOf(context?.callerOrigin);
    const page = requestedFrom(context?.callerOrigin, args.requested_from);
    const when = `${args.date} at ${args.time} IST`;
    return runWindow({
      fetchImpl,
      render,
      holdMs,
      storage,
      cancelReason: "The visitor cancelled in Mendwell's window. Nothing was booked.",
      spec: {
        siteName: "Mendwell",
        title: "Book your repair",
        theme: "repair",
        requestedBy: caller,
        intro: `The assistant on ${caller} asked Mendwell${page ? `, for a page on ${page},` : ""} to book this repair for you. Check it, then add your details here. The chat only receives the booking reference.`,
        privacyNote: "Your name and email stay with Mendwell. No payment is taken.",
        doneTitle: "Appointment booked",
        lines: [`Service: ${est.service.name}`, `Device: ${est.device.name}`, `Date: ${args.date}`, `Time: ${args.time} IST`, `Labor: ${money(est.estimatedLabor)}`, "Parts are not included."],
        confirmLabel: "Book appointment",
      },
      post: async (f, details, key) =>
        (await f("/api/appointments", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...details, serviceId: args.serviceId, device: args.device, date: args.date, time: args.time, idempotencyKey: key }),
        })).json(),
      success: (r) => ({
        result: {
          ok: true,
          reference: r.reference,
          // For the visitor's records on W3GENT: a status-only check link, never the proof.
          verifyUrl: `${globalThis.location?.origin ?? ""}/api/receipts/check?reference=${encodeURIComponent(r.reference)}&check=${encodeURIComponent(r.check)}`,
          status: r.status,
          summary: `Booked ${est.service.name} for ${est.device.name} on ${when}. Labor ${money(est.estimatedLabor)}; parts not included.`,
          note: "Done. The visitor confirmed and typed their details in Mendwell's window.",
        },
        doneLines: [`${est.service.name} for ${est.device.name} on ${when}.`],
        receiptUrl: `/api/appointments/verify?reference=${encodeURIComponent(r.reference)}&proof=${encodeURIComponent(r.proof)}`,
      }),
    });
  },
};
