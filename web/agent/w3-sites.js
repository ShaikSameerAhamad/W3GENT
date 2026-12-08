// The agentic sites the visitor chose for W3GENT's chat ("Use in chat"): at most 3, kept only in this
// browser. Each is { name, url }, where url is the site's network address (origin + front agent), as
// saved when the site was imported. Only https addresses (http on loopback, for tests) are kept, and
// never VoltParts or Mendwell, which the chat already has. Anything else stored is ignored.
export const CHAT_SITES_KEY = "w3gent.chatSites";
export const MAX_CHAT_SITES = 3;
const BUILT_IN = new Set(["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"]);
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

const store = (storage) => {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage; } catch { return undefined; }
};

function originOf(address) {
  try {
    const u = new URL(String(address));
    if (u.protocol !== "https:" && !(u.protocol === "http:" && LOOPBACK.has(u.hostname))) return null;
    return u.origin;
  } catch {
    return null;
  }
}

// The name comes from the site's own files and reaches a tool description and the consent card:
// one line, at most 60 characters, and never one of the shops the chat already has.
const BUILT_IN_NAMES = new Set(["voltparts", "mendwell"]);
// Control characters and line breaks (U+0000-001F, U+007F-009F, U+2028-2029), built without escapes.
const CONTROL = new RegExp("[" + [[0, 31], [127, 159], [8232, 8233]].map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]+", "g");
const clean = (name) => String(name).replace(CONTROL, " ").replace(/ +/g, " ").trim().slice(0, 60).trim();
const valid = (s) => !!s && typeof s.name === "string" && clean(s.name) !== "" && !BUILT_IN_NAMES.has(clean(s.name).toLowerCase()) && typeof s.url === "string" && !!originOf(s.url) && !BUILT_IN.has(originOf(s.url));

export function chatSites(storage) {
  try {
    const list = JSON.parse(store(storage)?.getItem(CHAT_SITES_KEY) || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter(valid).slice(0, MAX_CHAT_SITES).map((s) => ({ name: clean(s.name), url: s.url }));
  } catch {
    return [];
  }
}

export function setChatSite(site, on, storage) {
  const list = chatSites(storage);
  const rest = list.filter((s) => s.url !== site?.url);
  if (!on) return save(rest, storage);
  if (!valid(site)) return { ok: false, reason: "invalid" };
  if (rest.length !== list.length) return { ok: true };
  if (list.length >= MAX_CHAT_SITES) return { ok: false, reason: "full" };
  return save([...list, { name: clean(site.name), url: site.url }], storage);
}

function save(list, storage) {
  try {
    store(storage)?.setItem(CHAT_SITES_KEY, JSON.stringify(list));
    return { ok: true };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

export function isChatSite(address, storage) {
  const origin = originOf(address);
  return !!origin && chatSites(storage).some((s) => originOf(s.url) === origin);
}
