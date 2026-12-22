// The date of an open-slots answer in words, beside the plain date, so an agent copies the day
// instead of working out the weekday itself (it wrote "Friday, 26 December 2025" for 2026-12-25).
export const SAY_DAY = 'Say the date exactly as "day" gives it; never work out the weekday yourself.';

export function withDay(answer) {
  if (!answer?.ok || !/^\d{4}-\d{2}-\d{2}$/.test(answer.date)) return answer;
  const part = (options) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(new Date(answer.date + "T00:00:00Z"));
  const { ok, date, ...rest } = answer;
  return { ok, date, day: `${part({ weekday: "long" })}, ${part({ day: "numeric", month: "long", year: "numeric" })}`, ...rest };
}
