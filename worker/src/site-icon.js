// A site's favicon as a data address. W3GENT's server reads it (public HTTPS only, no redirects), so the
// person's browser never contacts a site just to draw it.
import { safeFetchBytes } from "./safe-fetch.js";

const MAX = 65536;
const MAGIC = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/x-icon", [0, 0, 1, 0]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
];

export async function siteIcon(origin, { allowLoopback = false } = {}) {
  for (const path of ["/favicon.ico", "/favicon.svg"]) {
    const got = await safeFetchBytes(origin + path, { allowLoopback, maxBytes: MAX, timeoutMs: 4000, accept: "image/*" });
    if (!got.ok) continue;
    // The bytes say what it is; SVG has none, so its declared type does. Drawn in <img>, it can't run script.
    const type = MAGIC.find(([, m]) => m.every((b, i) => got.bytes[i] === b))?.[0] ?? (String(got.headers.get("content-type")).startsWith("image/svg+xml") ? "image/svg+xml" : null);
    if (!type) continue;
    let text = "";
    for (const b of got.bytes) text += String.fromCharCode(b);
    return `data:${type};base64,${btoa(text)}`;
  }
  return null;
}
