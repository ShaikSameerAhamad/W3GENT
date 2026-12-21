// The free model asks for UI but often writes it in another common shape ("type" for "kind", a list of
// "fields", "label" for "title"). The runtime then rejects it and the person gets only text. This turns
// that shape into the runtime's own; anything already right passes through. Nothing here knows any site.
const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const KINDS = new Set(["form", "choice", "confirm", "info", "report", "table", "chart", "html", "action"]);
const text = (v) => (v === undefined || v === null ? "" : String(v));
const label = (o) => (object(o) ? text(o.label ?? o.title ?? o.name ?? o.text ?? o.value) : text(o));

function field(f) {
  const kind = text(f.type).toLowerCase();
  const out = { type: kind === "number" || kind === "integer" ? kind : kind === "boolean" || kind === "checkbox" ? "boolean" : "string", title: text(f.label ?? f.title ?? f.name) };
  if (Array.isArray(f.options) && f.options.length) {
    // The labels are the values: the agent reads back what the person saw.
    out.enum = f.options.map(label).filter(Boolean);
    if (out.enum.length <= 6) out["x-ui"] = { widget: "radio" };
  }
  if (kind === "date" || kind === "time") out.format = kind;
  for (const [from, to] of [["min", "minimum"], ["max", "maximum"], ["default", "default"], ["description", "description"]]) if (f[from] !== undefined) out[to] = f[from];
  return out;
}

export function shape(candidate) {
  if (!object(candidate)) return candidate;
  const c = { ...candidate };
  if (!c.kind && KINDS.has(text(c.type).toLowerCase())) c.kind = text(c.type).toLowerCase();
  if (!c.kind && ["choices", "select", "buttons", "options"].includes(text(c.type).toLowerCase())) c.kind = "choice";
  if (!c.options && Array.isArray(c.items ?? c.choices) && (c.kind === "choice" || ["choice", "choices", "select", "buttons", "options"].includes(text(c.type).toLowerCase()))) c.options = c.items ?? c.choices;
  if (!c.kind && Array.isArray(c.options)) c.kind = "choice";
  if (!c.kind && Array.isArray(c.fields)) c.kind = "form";
  if (!c.kind && Array.isArray(c.rows)) c.kind = "table";
  if (!c.title && KINDS.has(c.kind) && (c.label ?? c.question ?? c.heading) !== undefined) c.title = text(c.label ?? c.question ?? c.heading);
  if (c.kind === "form" && !c.schema?.properties && Array.isArray(c.fields)) {
    const fields = c.fields.filter((f) => object(f) && text(f.name ?? f.id ?? f.label));
    const key = (f) => text(f.name ?? f.id ?? f.label);
    c.schema = { type: "object", properties: Object.fromEntries(fields.map((f) => [key(f), field(f)])), required: fields.filter((f) => f.required).map(key) };
    delete c.fields;
  }
  if (c.kind === "choice" && Array.isArray(c.options)) {
    c.options = c.options.map((o) => (object(o) ? { ...o, title: label(o), value: o.value ?? o.id ?? label(o) } : { title: text(o), value: text(o) }));
  }
  if (c.kind === "table" && Array.isArray(c.columns) && Array.isArray(c.rows)) {
    c.columns = c.columns.map(label);
    c.rows = c.rows.map((r) => (Array.isArray(r) ? r : c.columns.map((name, i) => r?.[name] ?? r?.[Object.keys(r || {})[i]] ?? null)));
  }
  return c;
}
