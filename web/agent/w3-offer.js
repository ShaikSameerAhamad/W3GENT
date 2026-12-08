// A picker made from what a site really returned this turn, and only when the person is trying to choose
// something. It does not depend on the model drawing anything. It reads shapes (slots, services, parts),
// not any particular shop.
const NO_BOOKING = /\b(do not|don't|dont)\s+(book|reserve|buy|order)/i;
const INFO = /^\s*(how (many|much|mny)|does\b|do you\b|is there\b|what is\b|what's\b|compare\b|thanks|thank you)/i;
// Any mention of times or slots, in English or Hinglish ("kal slot hai kya").
const TIMES = /\b(times?|slots?)\b/i;
const BOOK = /\b(book|appointment|schedule|repair me|get .* repaired|fix my)\b/i;
const BUY = /\b(buy|reserve|order|purchase)\b|\bi (want|need)\b(?!.*\b(book|repair|know)\b)/i;

const last = (reads, test) => [...reads].reverse().map((r) => r?.result).find((v) => v && typeof v === "object" && test(v));
// Short buttons: what they are about is the card's title, and `choosePrefix` says it again in the message
// the tap sends, so the agent loses nothing.
const choice = (title, options, choosePrefix) => (options.length ? { kind: "choice", id: "w3-offer", title, ...(choosePrefix ? { choosePrefix } : {}), options: options.slice(0, 8).map((o) => ({ ...o, value: o.title })) } : null);
const money = (n, currency = "INR") => (Number.isFinite(n) ? new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(n) : "");
const day_ = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function times(reads) {
  const day = last(reads, (v) => Array.isArray(v.slots));
  if (!day) return null;
  const free = day.slots.filter((s) => s?.available && s.time).map((s) => ({ title: s.time }));
  return day.date ? choice(`Free times · ${day_(day.date)}`, free, `On ${day.date} I'll take`) : choice("Free times", free);
}

function services(reads) {
  const got = last(reads, (v) => Array.isArray(v.services));
  return got ? choice("Which repair?", got.services.filter((s) => s?.name).map((s) => ({ title: s.name, subtitle: [money(s.labor), s.duration ? `${s.duration} min` : ""].filter(Boolean).join(" · ") }))) : null;
}

// The item the request is about: a priced quote, or the one part whose name shares a word with it.
function wanted(request, reads) {
  const quote = last(reads, (v) => v.sku && Number.isFinite(v.available));
  if (quote) return [{ sku: quote.sku, name: quote.name, price: quote.unitPrice, stock: quote.available }];
  const got = last(reads, (v) => Array.isArray(v.parts));
  const all = (got?.parts || []).filter((p) => p?.sku && p.name && Number.isFinite(p.stock));
  const words = request.toLowerCase().match(/[a-z]{4,}/g) || [];
  const score = (p) => words.filter((w) => p.name.toLowerCase().split(/\W+/).some((n) => n.length >= 4 && (w.startsWith(n.slice(0, 6)) || n.startsWith(w.slice(0, 6))))).length;
  const best = Math.max(0, ...all.map(score));
  return best ? all.filter((p) => score(p) === best) : [];
}

function buy(request, reads) {
  const items = wanted(request, reads);
  if (!items.length) return null;
  if (items.length > 1) return choice("Which one?", items.map((p) => ({ title: p.name, subtitle: `${money(p.price)} · ${p.stock} in stock` })));
  const [p] = items;
  const asked = Math.min(Math.max(Number(request.match(/\b([1-9])\b/)?.[1] || 1), 1), 3);
  if (p.stock < 1) return choice("Sold out", [{ title: `Tell me when ${asked} or more are back: ${p.name} (${p.sku})` }]);
  return choice(p.name, Array.from({ length: Math.min(3, p.stock) }, (_, i) => ({ title: `Reserve ${i + 1}`, subtitle: money(p.price * (i + 1), p.currency) })), p.name);
}

export function offer(request, reads = []) {
  const text = String(request || "");
  if (!reads.length || NO_BOOKING.test(text)) return null;
  if (TIMES.test(text)) return times(reads);
  if (INFO.test(text)) return null;
  if (BOOK.test(text)) return times(reads) || services(reads);
  if (BUY.test(text)) return buy(text, reads);
  return null;
}
