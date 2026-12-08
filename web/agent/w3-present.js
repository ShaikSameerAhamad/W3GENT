// A narrow safety net behind the agent's own judgment about UI. It adds choices only when a reply asks
// which time and lists free times unambiguously; a wrong button is worse than none. A card whose options
// are only yes or no is dropped. Nothing here knows any shop.
import { offer } from "./w3-offer.js";

const YES_NO = /^(yes|no|not now|continue|yes, continue|no, thanks|cancel|ok|okay|sure|proceed|maybe later)[.!]?$/i;
const ASKS_TIME = /\b(which|what)\b[^?\n]{0,30}\b(time|slot)\b[^?\n]*\?|\b(which|what) time\b[^?\n]*\?|\btime\b[^?\n]{0,20}\b(suits|works)\b[^?\n]*\?/i;
const SAYS_FREE = /\b(free|open|available)\b/i;
const TIME = /\b(?:[01]\d|2[0-3]):[0-5]\d\b/g;
// Anything that makes a time in the same sentence something other than a free choice.
const UNSURE = /\b(not|no|isn't|aren't|unavailable|gone|taken|booked|booking|cancel\w*|closed|full|opens?\s+\d|from|until|between)\b|\d\s*(-|–|to)\s*\d{1,2}:\d{2}|\b[ap]\.?m\b/i;

const pointless = (c) => c.kind === "choice" && (c.options || []).length > 0 && c.options.every((o) => YES_NO.test(String(o.title ?? o.value ?? "").trim()));

function freeTimes(text) {
  if (!ASKS_TIME.test(text)) return null;
  // One day only: a tapped "14:00" must not be ambiguous.
  if (new Set(text.match(/\b\d{4}-\d{2}-\d{2}\b/g) || []).size > 1) return null;
  const times = new Set();
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const found = sentence.match(TIME) || [];
    if (!found.length) continue;
    if (UNSURE.test(sentence)) continue;
    if (SAYS_FREE.test(sentence)) found.forEach((t) => times.add(t));
  }
  return times.size >= 2 && times.size <= 8 ? [...times] : null;
}

export function present(presentation, text, { request = "", reads = [] } = {}) {
  const kept = (presentation?.components || []).filter((c) => !pointless(c));
  if (kept.length) return { ...presentation, components: kept };
  // A finished booking needs no more choosing.
  if (/\b(reference|VP-[0-9A-F]{6,}|MW-[0-9A-F]{6,})\b/i.test(String(text || ""))) return null;
  const fromData = offer(request, reads);
  if (fromData) return { version: 1, components: [fromData] };
  const times = freeTimes(String(text || ""));
  if (!times) return null;
  return { version: 1, components: [{ kind: "choice", id: "w3-pick", title: "Pick a time", options: times.map((t) => ({ title: t, value: t })) }] };
}

// What a person reads: without lines that only repeat the buttons below, and without internal item codes.
export function tidy(text, presentation) {
  const buttons = new Set((presentation?.components || []).flatMap((c) => (c.options || []).map((o) => String(o.title))));
  const repeats = (line) => {
    const m = line.match(/^[\s*•>|-]*(?:\*\*)?([0-2]\d:[0-5]\d)(?:\*\*)?(?:\s*IST)?(?:\s*[—–:(|✅-]*\s*(?:free|available|open)?\)?)?[\s✅|]*$/i);
    return m && buttons.has(m[1]);
  };
  return String(text || "")
    .split("\n")
    .filter((line) => !repeats(line) && !/^[\s*•|-]*\**SKU\**\s*[:|]/i.test(line))
    .join("\n")
    .replace(/\s*\((?:SKU:?\s*)?[A-Z]{3,4}-[A-Z0-9]+-\d{2}\)/g, "")
    .replace(/\s*\(SKU[^)]*\)/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
