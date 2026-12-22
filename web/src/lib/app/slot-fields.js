// The booking step of a two-shop alert: a date and a free time to pick, from what the site declares.
export const isDateField = (f) => f.kind === "text" && /YYYY-MM-DD/.test(f.description ?? "");
export const isTimeField = (f) => f.kind === "enum" && Boolean(f.options?.length) && f.options.every((t) => /^\d\d:\d\d$/.test(t));

// The calendar day `days` from now, where the shop is (YYYY-MM-DD). An unknown zone means the visitor's own.
export function dayIn(days, timeZone, now = new Date()) {
  const parts = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  let today;
  try {
    today = parts(timeZone);
  } catch {
    today = parts(undefined);
  }
  return new Date(Date.parse(today + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}

// The free times in the site's answer that its booking action accepts; null when it lists no times.
export function freeTimes(value, options) {
  if (!value || typeof value !== "object") return null;
  const list = Array.isArray(value.slots) ? value.slots : null;
  if (!list) return null;
  return list.filter((s) => s && typeof s.time === "string" && s.available !== false && options.includes(s.time)).map((s) => s.time);
}

// Hints naming an action or a date pattern are written for agents, not people.
export const plainHint = (text) => (/[a-z]+_[a-z]+|YYYY/.test(text ?? "") ? "" : (text ?? ""));
