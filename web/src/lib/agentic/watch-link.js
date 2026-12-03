// What the <w3gent-watch> button's link asks for, read strictly: anything off is refused before a
// request is made. The values are only what to draft; the visitor confirms what W3GENT then reads.
const OPS = ["gt", "gte", "equals", "lte", "lt"];
const ACTION = /^[a-z][a-z0-9_]{0,63}$/;
const FIELD = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

export function parseWatchLink(search) {
  const q = new URLSearchParams(search);
  const [provider, item, field, op, raw, action] = ["provider", "item", "field", "op", "value", "action"].map((k) => q.get(k));
  let origin = null;
  try {
    const u = new URL(provider);
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password && u.origin === provider) origin = provider;
  } catch {}
  const value = raw?.trim() ? Number(raw) : NaN;
  if (!origin || provider.length > 200 || !item || item.length > 100 || !FIELD.test(field ?? "") || !OPS.includes(op) || !Number.isFinite(value)) return null;
  if (action !== null && !ACTION.test(action)) return null;
  return { provider, ...(action === null ? {} : { actionName: action }), item, field, op, value, cadence: 300 };
}
