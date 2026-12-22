// What a live widget's card does, decided from the Worker's view and the page it's on.
import { presentResult, labelOf } from "./present-result.js";
import { resolveDays } from "./widget-args.js";

const allows = (origins, origin) => origins === "*" || (Array.isArray(origins) && Boolean(origin) && origins.includes(origin));

// "here": Book opens the site's window from this card. "elsewhere": the site allows booking, but not
// on this page, so the card points to the site. "none": no booking.
export function bookMode(part, { framed, host, selfOrigin }) {
  if (part?.status !== "active" || !part.book) return "none";
  return allows(part.book.origins, framed ? host : selfOrigin) ? "here" : "elsewhere";
}

export function partState(result) {
  if (!result) return "loading";
  if (!result.ok) return result.reason === "bridge_unavailable" ? "unreachable" : "off";
  return presentResult(result.value).empty ? "empty" : "ok";
}

const OP_WORDS = { gt: "is above", gte: "is at least", equals: "is", lte: "is at most", lt: "is below" };

export function alertWords({ field, op, value }) {
  if (/stock|qty|quantity|count|available/i.test(field) && op === "gt" && value === 0) return "Alert me when it's back in stock";
  if (/days?_to|days?_until|days/i.test(field) && (op === "lte" || op === "lt")) {
    const n = op === "lt" ? value - 1 : value;
    return n <= 0 ? "Alert me when there's a slot today" : `Alert me when there's a slot within ${n} ${n === 1 ? "day" : "days"}`;
  }
  return `Alert me when ${String(field).replace(/_/g, " ")} ${OP_WORDS[op] ?? op} ${value}`;
}

export function readArgsFor(part, now = new Date()) {
  return resolveDays(part?.read?.args ?? {}, part?.read?.capability?.inputSchema, now);
}

// One price for the together line: a total first, else a price.
export function priceOf(value) {
  if (!value || typeof value !== "object") return null;
  for (const k of ["total", "price", "unitPrice", "labor", "laborPrice"]) if (typeof value[k] === "number" && Number.isFinite(value[k])) return value[k];
  return null;
}

// The earliest free time in a list of slots, with its date.
export function whenOf(value) {
  if (!value || typeof value !== "object") return null;
  const list = Object.values(value).find((v) => Array.isArray(v) && v.some((x) => x && typeof x === "object" && "time" in x));
  const free = list?.find((x) => x && typeof x.time === "string" && x.available !== false);
  if (!free) return null;
  return [typeof value.date === "string" ? value.date : null, free.time].filter(Boolean).join(" ");
}

// Required inputs still empty, by label: the read waits for them instead of asking the site.
export function missingInputs(schema, args) {
  const required = Array.isArray(schema?.required) ? schema.required : [];
  return required.filter((k) => args?.[k] === undefined || args[k] === null || (typeof args[k] === "string" && !args[k].trim())).map(labelOf);
}
