// Who may call W3GENT's start_watch: exact origins from the build setting W3GENT_WATCH_CALLERS,
// written into public/bridge/callers.js. Never "*": a write is shared only with named sites.
export const DEFAULT_WATCH_CALLERS = ["https://mendwell-agentic.vercel.app", "https://voltparts-agentic.vercel.app"];

function exact(raw, loopbackOk) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  const loopback = loopbackOk && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  return (u.protocol === "https:" || loopback) && !u.username && !u.password && u.origin === raw;
}

export function renderCallers(list, { origin }) {
  const loopbackOk = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(String(origin).replace(/\/$/, ""));
  if (!Array.isArray(list) || !list.length) throw Error("W3GENT_WATCH_CALLERS needs at least one origin");
  for (const o of list) if (!exact(o, loopbackOk)) throw Error("Not an exact caller origin: " + o);
  return `// Written by agent/build-agent.mjs from W3GENT_WATCH_CALLERS. Do not edit.\n// The sites whose visitors may start a W3GENT watch from their own chat (start_watch).\nexport const PARTNER_WATCH_ORIGINS = ${JSON.stringify([...new Set(list)])};\n`;
}

export const callersFromEnv = (value) => (value ? value.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_WATCH_CALLERS);
