// The inputs a live widget sends, worked out in the viewer's browser when it runs:
// - a date saved as "tomorrow" means the viewer's own tomorrow, every time it loads;
// - booking a picked row passes the read's inputs and the row's fields the write takes;
// - two parts together show one total and the earliest time.
export const RELATIVE_DAYS = ["today", "tomorrow", "in 2 days"];
const OFFSET = { today: 0, tomorrow: 1, "in 2 days": 2 };

export function isDateField(name, schema) {
  const s = schema ?? {};
  return s.format === "date" || /(^|_)(date|day)$|Date$/.test(String(name)) || /YYYY-MM-DD/.test(String(s.description ?? ""));
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function resolveDays(args, schema, now = new Date()) {
  const props = schema?.properties ?? {};
  const out = { ...(args ?? {}) };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === "string" && v in OFFSET && isDateField(k, props[k])) out[k] = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + OFFSET[v]));
  }
  return out;
}

export function bookArgs(readArgs, row, writeSchema) {
  const props = writeSchema?.properties ?? {};
  const args = {};
  for (const src of [readArgs ?? {}, row ?? {}]) for (const [k, v] of Object.entries(src)) if (k in props && k !== "requested_from" && v !== undefined && v !== null) args[k] = v;
  const missing = (writeSchema?.required ?? []).filter((k) => k !== "requested_from" && !(k in args));
  return { args, missing };
}

export function togetherLine(parts) {
  if (!Array.isArray(parts) || parts.length < 2) return null;
  const bits = [];
  if (parts.every((p) => typeof p.price === "number")) bits.push("₹" + parts.reduce((n, p) => n + p.price, 0).toLocaleString("en-IN"));
  const when = parts.map((p) => p.when).filter(Boolean).sort()[0];
  if (when) bits.push(`earliest ${when}`);
  return bits.length ? `Together: ${bits.join(" · ")}` : null;
}
