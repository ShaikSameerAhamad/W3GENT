// A deterministic form from a capability's input schema (flat objects only): what an embed shows
// for its inputs, prefilled from the share's preset values. Anything nested is refused honestly
// rather than guessed at.
const KINDS = { string: "text", integer: "integer", number: "number", boolean: "boolean" };
const unsupported = { ok: false, reason: "unsupported_schema" };

export function formFields(schema) {
  if (!schema || typeof schema !== "object" || Array.isArray(schema) || (schema.type !== undefined && schema.type !== "object")) return unsupported;
  const props = schema.properties ?? {};
  if (typeof props !== "object" || Array.isArray(props)) return unsupported;
  const required = Array.isArray(schema.required) ? schema.required : [];
  const fields = [];
  for (const [name, p] of Object.entries(props)) {
    if (!p || typeof p !== "object") return unsupported;
    const enumList = Array.isArray(p.enum) && p.enum.every((v) => typeof v === "string") ? p.enum : null;
    const kind = enumList ? "enum" : KINDS[p.type];
    if (!kind) return unsupported;
    const f = { name, kind, required: required.includes(name), description: typeof p.description === "string" ? p.description : "" };
    if (typeof p.minimum === "number") f.min = p.minimum;
    if (typeof p.maximum === "number") f.max = p.maximum;
    if (typeof p.maxLength === "number") f.maxLength = p.maxLength;
    if (enumList) f.options = enumList;
    fields.push(f);
  }
  return { ok: true, fields };
}

// values are the form's strings; an empty optional field is left out.
export function collectArgs(fields, values) {
  const args = {};
  const errors = {};
  for (const f of fields) {
    const raw = String(values?.[f.name] ?? "").trim();
    if (!raw) {
      if (f.required) errors[f.name] = "Required.";
      continue;
    }
    if (f.kind === "text") {
      if (f.maxLength !== undefined && raw.length > f.maxLength) errors[f.name] = `At most ${f.maxLength} characters.`;
      else args[f.name] = raw;
    } else if (f.kind === "enum") {
      if (!f.options.includes(raw)) errors[f.name] = "Choose one of the options.";
      else args[f.name] = raw;
    } else if (f.kind === "boolean") {
      if (raw !== "true" && raw !== "false") errors[f.name] = "Yes or no.";
      else args[f.name] = raw === "true";
    } else {
      const n = Number(raw);
      if (!Number.isFinite(n) || (f.kind === "integer" && !Number.isInteger(n))) errors[f.name] = f.kind === "integer" ? "A whole number." : "A number.";
      else if (f.min !== undefined && n < f.min) errors[f.name] = `At least ${f.min}.`;
      else if (f.max !== undefined && n > f.max) errors[f.name] = `At most ${f.max}.`;
      else args[f.name] = n;
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, args };
}
