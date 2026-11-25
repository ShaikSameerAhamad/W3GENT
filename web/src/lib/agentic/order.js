// The open index has no ranking. Each visitor gets their own order: entries sorted by a keyed hash
// of (visitor seed, entry), which is deterministic for a seed, independent of the input order, and
// different for every seed. Filters only remove entries; they never reorder what's left.

// cyrb53: a small, well-mixed 53-bit string hash (public domain). Not for security; for order only.
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

const keyOf = (e) => `${e.url}|${(e.networkUrls && e.networkUrls[0]) || ""}`;

export function shuffleWithSeed(entries, seed) {
  return entries
    .map((e) => ({ e, k: cyrb53(seed + "|" + keyOf(e)), t: keyOf(e) }))
    .sort((a, b) => a.k - b.k || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0))
    .map((x) => x.e);
}

export function applyFilters(entries, { source, verifiedOnly, nandaOnly, text } = {}) {
  const q = typeof text === "string" ? text.trim().toLowerCase() : "";
  return entries.filter(
    (e) =>
      (!source || (e.sources || []).includes(source)) &&
      (!verifiedOnly || e.ownerVerified === true) &&
      (!nandaOnly || e.nanda?.listed === true) &&
      (!q || [e.name, e.description, e.url].some((v) => String(v || "").toLowerCase().includes(q))),
  );
}

const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Why an entry is in the index: only facts that are true for it, in a fixed order.
export function whyHere(e) {
  const out = [];
  if ((e.sources || []).includes("directory")) out.push("In the official directory");
  if ((e.sources || []).includes("listed") && e.ownerVerified) out.push(`Listed by its verified owner${e.verifiedAt ? ` (${day(e.verifiedAt)})` : ""}`);
  if (e.filesCheck === "passed") out.push(`Files checked by W3GENT's server${e.filesCheckedAt ? ` (${day(e.filesCheckedAt)})` : ""}`);
  if (e.nanda?.listed) out.push(e.nanda.domainVerified ? "Also in NANDA Index (domain verified)" : "Also in NANDA Index");
  return out;
}

// Browser only: this visitor's seed (16 random bytes, hex), kept between visits; replace() makes a new one.
export const ORDER_SEED_KEY = "w3g_order_seed_v1";
const randomSeed = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
// When storage is blocked, the seed lives for this page only, so such visitors don't all share one order.
let pageSeed = null;

export function orderSeed({ replace = false } = {}) {
  try {
    const current = localStorage.getItem(ORDER_SEED_KEY);
    if (current && !replace) return current;
    const seed = randomSeed();
    localStorage.setItem(ORDER_SEED_KEY, seed);
    return seed;
  } catch {
    if (!pageSeed || replace) pageSeed = randomSeed();
    return pageSeed;
  }
}
