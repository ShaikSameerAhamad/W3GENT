// The date, supplied by the runtime where it is used: next to any tool that takes a date, and resolved
// from words ("tomorrow", "kal", "friday") before a site is called. No prompt carries it and no tool call
// is spent asking for it. The time zone is a setting: apply.mjs writes a fixed offset (minutes east of
// UTC) into FIXED_OFFSET, or leaves it null to use the visitor's own clock.
const FIXED_OFFSET = null;
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const zone = (now, offset) => (offset ?? FIXED_OFFSET ?? -new Date(now).getTimezoneOffset()) * 60000;
const iso = (now, ahead, offset) => new Date(now + zone(now, offset) + ahead * 86400000).toISOString().slice(0, 10);
const isDate = (key) => /date|day$/i.test(key);

export function resolveDay(word, now = Date.now(), offset) {
  const text = String(word).trim().toLowerCase();
  if (/^(today|aaj)$/.test(text)) return iso(now, 0, offset);
  if (/^(tomorrow|tmrw|kal)$/.test(text)) return iso(now, 1, offset);
  if (/^(day after tomorrow|parson|parso)$/.test(text)) return iso(now, 2, offset);
  const day = DAYS.indexOf(text.replace(/^(next|this|on)\s+/, ""));
  if (day < 0) return word;
  const today = new Date(now + zone(now, offset)).getUTCDay();
  return iso(now, (day - today + 7) % 7 || 7, offset);
}

export function resolveDates(args, now = Date.now(), offset) {
  if (!args || typeof args !== "object") return args;
  return Object.fromEntries(Object.entries(args).map(([key, value]) => [key, typeof value === "string" && isDate(key) ? resolveDay(value, now, offset) : value]));
}

export function datedSchema(schema, now = Date.now(), offset) {
  const properties = schema?.properties;
  if (!properties || !Object.keys(properties).some(isDate)) return schema;
  const note = ` YYYY-MM-DD, or "today" / "tomorrow" / a weekday. Today is ${iso(now, 0, offset)}.`;
  return { ...schema, properties: Object.fromEntries(Object.entries(properties).map(([key, p]) => [key, isDate(key) ? { ...p, description: String(p.description || "") + note } : p])) };
}
