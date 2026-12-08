// The date, supplied by the runtime where it is used: next to any tool that takes a date, and resolved
// from words ("tomorrow", "kal", "friday") before a site is called. No prompt carries it and no tool call
// is spent asking for it. India time, where these shops are.
const IST_MS = 5.5 * 3600000;
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const iso = (now, ahead) => new Date(now + IST_MS + ahead * 86400000).toISOString().slice(0, 10);
const isDate = (key) => /date|day$/i.test(key);

export function resolveDay(word, now = Date.now()) {
  const text = String(word).trim().toLowerCase();
  if (/^(today|aaj)$/.test(text)) return iso(now, 0);
  if (/^(tomorrow|tmrw|kal)$/.test(text)) return iso(now, 1);
  if (/^(day after tomorrow|parson|parso)$/.test(text)) return iso(now, 2);
  const day = DAYS.indexOf(text.replace(/^(next|this|on)\s+/, ""));
  if (day < 0) return word;
  const today = new Date(now + IST_MS).getUTCDay();
  return iso(now, (day - today + 7) % 7 || 7);
}

export function resolveDates(args, now = Date.now()) {
  if (!args || typeof args !== "object") return args;
  return Object.fromEntries(Object.entries(args).map(([key, value]) => [key, typeof value === "string" && isDate(key) ? resolveDay(value, now) : value]));
}

export function datedSchema(schema, now = Date.now()) {
  const properties = schema?.properties;
  if (!properties || !Object.keys(properties).some(isDate)) return schema;
  const note = ` YYYY-MM-DD, or "today" / "tomorrow" / a weekday. Today is ${iso(now, 0)}.`;
  return { ...schema, properties: Object.fromEntries(Object.entries(properties).map(([key, p]) => [key, isDate(key) ? { ...p, description: String(p.description || "") + note } : p])) };
}
