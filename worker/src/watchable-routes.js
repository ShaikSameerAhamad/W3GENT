// The two public routes behind W3GENT's /watchable page: no workspace, limited per IP.
import { json, err } from "./http.js";
import { hashId } from "./crypto.js";
import { hit, utcDay } from "./limits.js";
import { exactOrigin, parseDeclaration } from "./declaration.js";
import { safeFetchText, unsafeHost } from "./safe-fetch.js";
import { loopback } from "./capabilities.js";
import { checkWatchable, fetchPublicFeed, feedFields } from "./watchable-check.js";

async function allowed(db, request, env, now) {
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  const day = utcDay(Date.parse(now));
  return (await hit(db, `ipcheck:${day}`, ip, Number(env.IP_WATCHABLE_CHECKS_DAY || 60), day)).ok;
}

// The declaration the site already publishes, so the generator adds to it instead of replacing it.
// It is handed back only when W3GENT's own parser accepts it.
async function existing(origin, env) {
  const got = await safeFetchText(origin + "/.well-known/w3gent.json", { maxBytes: 65536, allowLoopback: loopback(env), headers: { accept: "application/json" } });
  if (!got.ok) {
    if (got.reason === "not_found" || got.status === 410) return { status: "none" };
    const passing = ["timeout", "unreachable", "subrequest_limit"].includes(got.reason) || got.status >= 500 || got.status === 429;
    return { status: passing ? "unavailable" : "invalid" };
  }
  let value;
  try {
    value = JSON.parse(got.text);
  } catch {
    // A web page answered: a site that serves its app for every unknown path publishes no file.
    return { status: got.text.trimStart().startsWith("<") ? "none" : "invalid" };
  }
  return parseDeclaration(value, { allowLoopback: loopback(env) }).ok ? { status: "found", declaration: value } : { status: "invalid" };
}

// Only the answers a person can act on; anything else about another server stays unsaid.
const TOLD = ["not_found", "redirects", "too_large", "unsafe_url"];

export async function watchableCheckRoute(db, request, env, now) {
  const origin = new URL(request.url).searchParams.get("origin");
  if (!exactOrigin(origin, { allowLoopback: loopback(env) })) return err("invalid_origin", 400);
  if (!(await allowed(db, request, env, now))) return err("rate_limited", 429);
  return json(await checkWatchable(origin, { allowLoopback: loopback(env) }));
}

export async function feedFieldsRoute(db, request, env, now) {
  let url;
  try {
    url = new URL(new URL(request.url).searchParams.get("url"));
  } catch {
    return err("invalid_url", 400);
  }
  if (url.href.length > 2048 || url.username || url.password) return err("invalid_url", 400);
  if (!loopback(env) && unsafeHost(url.hostname)) return json({ ok: false, reason: "unsafe_url" });
  if (!(await allowed(db, request, env, now))) return err("rate_limited", 429);
  const got = await fetchPublicFeed(url.href, { allowLoopback: loopback(env) });
  if (!got.ok) return json({ ok: false, reason: TOLD.includes(got.reason) ? got.reason : "unreadable" });
  const fields = feedFields(got.text);
  if (!fields) return json({ ok: false, reason: "not_a_feed" });
  return json({ ok: true, ...fields, existing: await existing(url.origin, env) });
}
