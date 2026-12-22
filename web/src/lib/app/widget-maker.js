// "Share live info": what the maker shows for one site's live info, and what it sends.
import { formFields, collectArgs } from "../agentic/schema-form.js";
import { labelOf } from "../agentic/present-result.js";
import { isDateField } from "../agentic/widget-args.js";

const PERSONAL = /key|token|secret|password|auth|cookie|email|phone|proof|name/i;

// The inputs a maker sets: enums are lists, dates offer Today / Tomorrow / In 2 days or a date.
export function makerFields(schema) {
  const form = formFields(schema);
  if (!form.ok) return [];
  const props = schema?.properties ?? {};
  return form.fields
    .filter((f) => f.name !== "requested_from" && !PERSONAL.test(f.name))
    .map((f) => ({ ...f, kind: f.kind === "text" && isDateField(f.name, props[f.name]) ? "day" : f.kind, label: labelOf(f.name) }));
}

// The read's own inputs, where a bare text field takes the list its follow-up write gives the same
// name (Mendwell's slots read takes any serviceId; its booking lists them).
export function readSchemaOf(option) {
  const schema = option?.inputSchema ?? {};
  const own = schema.properties ?? {};
  const theirs = option?.book?.inputSchema?.properties ?? {};
  const properties = Object.fromEntries(
    Object.entries(own).map(([name, p]) => {
      const list = theirs[name]?.enum;
      const bare = p && typeof p === "object" && p.type === "string" && !Array.isArray(p.enum);
      return [name, bare && Array.isArray(list) && list.length && list.every((v) => typeof v === "string") ? { ...p, enum: list } : p];
    }),
  );
  return { ...schema, properties };
}

export function defaultValues(fields) {
  return Object.fromEntries(fields.map((f) => [f.name, f.kind === "enum" ? f.options?.[0] ?? "" : f.kind === "day" ? "tomorrow" : f.kind === "integer" && typeof f.min === "number" ? String(f.min) : ""]));
}

// The condition a site's feed suggests: back in stock, a slot soon, else above zero.
export function defaultAlert(alert) {
  const fields = (alert?.fields ?? []).filter((f) => f.name !== "revision");
  if (!fields.length) return null;
  const stock = fields.find((f) => /stock|qty|quantity|count|available/i.test(f.name));
  if (stock) return { field: stock.name, op: "gt", value: 0 };
  const days = fields.find((f) => /days/i.test(f.name));
  if (days) return { field: days.name, op: "lte", value: 1 };
  return { field: fields[0].name, op: "gt", value: 0 };
}

function argsOf(option, values) {
  const fields = makerFields(readSchemaOf(option)).map((f) => (f.kind === "day" ? { ...f, kind: "text" } : f));
  const got = collectArgs(fields.map((f) => ({ ...f, required: false })), values);
  return got.ok ? got.args : Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""));
}

const alertFor = (option, args, state) => {
  const key = option.alert?.itemKey;
  return state.alertOn && state.alert && key && typeof args[key] === "string" && args[key] ? state.alert : null;
};

export function partBody(option, state) {
  const args = argsOf(option, state.values);
  return { capabilityId: option.capabilityId, args, book: Boolean(state.book && option.book), alert: alertFor(option, args, state) };
}

export function previewPart(option, state) {
  const args = argsOf(option, state.values);
  const alert = alertFor(option, args, state);
  return {
    status: "active",
    provider: { ...option.provider, networkUrl: null },
    read: { capability: { actionName: option.actionName, description: option.description, effect: "read", inputSchema: option.inputSchema, bridgeUrl: option.bridgeUrl }, name: option.name, args },
    book: state.book && option.book ? { capability: { actionName: option.book.actionName, description: "", effect: "irreversible", inputSchema: option.book.inputSchema, bridgeUrl: option.book.bridgeUrl }, name: option.book.name, origins: option.book.origins } : null,
    alert: alert ? { provider: option.provider.origin, actionName: option.actionName, itemKey: option.alert.itemKey, item: args[option.alert.itemKey], ...alert, followup: option.alert.followup } : null,
  };
}
