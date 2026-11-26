// Checking a site for WebAgentica agent packages (design §7.14). W3GENT's server reads the page the
// visitor named and its same-origin <link rel="agent-package"> packages (WebAir and others send no
// CORS, so a browser can't), verifies each with agent-pkg.js and keeps the result in the workspace.
// Nothing is installed or run.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { safeFetchText, safeFetchBytes, unsafeHost } from "./safe-fetch.js";
import { verifyPackage, MAX_ARCHIVE } from "./agent-pkg.js";
import { loopback } from "./capabilities.js";

const ORIGIN = "https://w3gent.vercel.app";
const PAGE_MAX = 512 * 1024;
const MAX_LINKS = 3;
const KEEP = 20;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const limit = (env, name, fallback) => Number(env?.[name] || fallback);
const TRANSIENT = ["timeout", "unreachable", "subrequest_limit"];

// <link> elements whose rel list contains agent-package, resolved against the page, in page order.
export function findPackageLinks(html, pageUrl) {
  const out = [];
  for (const tag of String(html).match(/<link\b[^>]*>/gi) ?? []) {
    const attr = (name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
    const rel = attr("rel");
    const rels = (rel?.[2] ?? rel?.[3] ?? rel?.[4] ?? "").toLowerCase().split(/\s+/);
    if (!rels.includes("agent-package")) continue;
    const href = attr("href");
    const value = href?.[2] ?? href?.[3] ?? href?.[4];
    if (!value) continue;
    try {
      out.push(new URL(value, pageUrl).href);
    } catch {}
  }
  return out;
}

function siteUrl(raw, env) {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const lb = loopback(env) && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  // A private or loopback address is refused before anything is fetched or counted.
  if (!(u.protocol === "https:" || lb) || u.username || u.password || (!lb && unsafeHost(u.hostname))) return null;
  u.hash = "";
  return u;
}

export const toCheck = (r) => ({
  id: r.id,
  origin: r.origin,
  packageUrl: r.package_url,
  status: r.status,
  reason: r.reason ?? null,
  summary: r.summary_json ? JSON.parse(r.summary_json) : null,
  digest: r.digest ?? null,
  archiveSha256: r.archive_sha256 ?? null,
  signerFingerprint: r.signer_fingerprint ?? null,
  checkedAt: r.checked_at,
});

// Fetches and verifies one package URL. Never throws.
export async function checkPackageUrl(url, env) {
  const got = await safeFetchBytes(url, { maxBytes: MAX_ARCHIVE, allowLoopback: loopback(env), headers: { origin: ORIGIN }, accept: "application/vnd.webagents.agent-package, application/zip" });
  if (!got.ok) {
    if (got.reason === "too_large") return { status: "invalid", reason: "package_too_large" };
    // A server error or rate limit says nothing about the package: try again later.
    if (TRANSIENT.includes(got.reason) || (got.reason === "http_error" && (got.status >= 500 || got.status === 429))) return { status: "unavailable", reason: got.reason };
    if (got.reason === "not_found") return { status: "invalid", reason: "package_not_found" };
    if (got.reason === "redirects") return { status: "invalid", reason: "package_redirects" };
    if (got.reason === "unsafe_url") return { status: "invalid", reason: "invalid_url" };
    return { status: "invalid", reason: "package_http_error" };
  }
  return verifyPackage(got.bytes);
}

// The package URLs a site names: a pasted .agent.pkg URL itself, or the page's same-origin links.
export async function packageUrlsFor(u, env, { maxLinks = MAX_LINKS } = {}) {
  // "/agent.pkg" (WebAir's own path) and "<name>.agent.pkg" are package URLs, not pages.
  if (/(^|\/|\.)agent\.pkg$/.test(u.pathname)) return { urls: [u.href] };
  const page = await safeFetchText(u.href, { maxBytes: PAGE_MAX, allowLoopback: loopback(env), headers: { origin: ORIGIN, accept: "text/html" } });
  if (!page.ok) return { reason: page.reason === "unsafe_url" ? "invalid_url" : "package_page_unavailable", fetch: page.reason };
  const links = findPackageLinks(page.text, u.href);
  if (!links.length) return { reason: "no_agent_package" };
  const same = links.filter((l) => new URL(l).origin === u.origin);
  if (!same.length) return { reason: "package_link_offsite" };
  return { urls: [...new Set(same)].slice(0, maxLinks) };
}

async function store(db, workspaceId, origin, url, r, now) {
  const id = "pkc_" + hex(6);
  await db.batch([
    db.prepare("DELETE FROM package_checks WHERE workspace_id=? AND package_url=?").bind(workspaceId, url),
    db
      .prepare("INSERT INTO package_checks(id, workspace_id, origin, package_url, status, reason, summary_json, digest, archive_sha256, signer_fingerprint, checked_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id, workspaceId, origin, url, r.status, r.reason ?? null, r.summary ? JSON.stringify(r.summary) : null, r.digest ?? null, r.archiveSha256 ?? null, r.signerFingerprint ?? null, now),
  ]);
  return db.prepare("SELECT * FROM package_checks WHERE id=?").bind(id).first();
}

async function check(db, ws, request, now, env) {
  const body = await request.json().catch(() => null);
  const u = siteUrl(body?.url, env);
  if (!u) return err("invalid_url", 400);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wpkg:${day}`, ws.id, limit(env, "WS_PACKAGE_CHECKS_DAY", 30), day)).ok) return err("rate_limited", 429);
  const found = await packageUrlsFor(u, env);
  if (found.reason) return err(found.reason, found.reason === "no_agent_package" ? 404 : found.reason === "invalid_url" ? 400 : found.reason === "package_link_offsite" ? 422 : 502);
  const rows = [];
  for (const url of found.urls) {
    const r = await checkPackageUrl(url, env);
    rows.push(await store(db, ws.id, u.origin, url, r, now));
    await recordActivity(db, ws.id, "package.checked", { origin: u.origin, status: r.status, packageId: r.summary?.packageId ?? null }, now);
  }
  // Keep the newest checks only.
  await db.prepare("DELETE FROM package_checks WHERE workspace_id=? AND id NOT IN (SELECT id FROM package_checks WHERE workspace_id=? ORDER BY checked_at DESC, rowid DESC LIMIT ?)").bind(ws.id, ws.id, KEEP).run();
  return json({ ok: true, checks: rows.map(toCheck) });
}

export const forgetPackages = (db, ws) => db.prepare("DELETE FROM package_checks WHERE workspace_id=?").bind(ws.id);

export async function packagesRoute(db, ws, request, path, now, env = {}) {
  if (path === "/packages/check" && request.method === "POST") return check(db, ws, request, now, env);
  if (path === "/packages" && request.method === "GET") {
    const rows = (await db.prepare("SELECT * FROM package_checks WHERE workspace_id=? ORDER BY checked_at DESC, rowid DESC").bind(ws.id).all()).results;
    return json({ ok: true, checks: rows.map(toCheck) });
  }
  const one = path.match(/^\/packages\/(pkc_[0-9a-f]{12})$/);
  if (one && request.method === "DELETE") {
    const r = await db.prepare("DELETE FROM package_checks WHERE id=? AND workspace_id=?").bind(one[1], ws.id).run();
    return r.meta.changes ? json({ ok: true }) : err("package_check_not_found", 404);
  }
  return null;
}

// A listed site's packages, as public rows ('' workspace) for W3GENT's signed index: its first
// linked package only, to keep the daily run within budget. Rows are replaced only on a definite
// answer; a check that can't run now keeps the earlier rows. { checked, stop } — stop means the
// Worker ran out of subrequests, so the caller's loop should end. Never throws.
export async function checkListedPackages(db, origin, now, env) {
  try {
    const found = await packageUrlsFor(new URL(origin + "/"), env, { maxLinks: 1 });
    if (found.fetch === "subrequest_limit") return { checked: 0, stop: true };
    if (found.reason === "package_page_unavailable" || found.reason === "invalid_url") return { checked: 0, stop: false };
    if (found.reason) {
      await db.prepare("DELETE FROM package_checks WHERE workspace_id='' AND origin=?").bind(origin).run();
      return { checked: 0, stop: false };
    }
    const results = [];
    for (const url of found.urls) results.push([url, await checkPackageUrl(url, env)]);
    if (results.some(([, r]) => r.reason === "subrequest_limit")) return { checked: 0, stop: true };
    if (results.some(([, r]) => r.status === "unavailable")) return { checked: 0, stop: false };
    await db.prepare("DELETE FROM package_checks WHERE workspace_id='' AND origin=?").bind(origin).run();
    for (const [url, r] of results) await store(db, "", origin, url, r, now);
    return { checked: results.length, stop: false };
  } catch (e) {
    console.error("listed package check stopped:", origin, String(e?.message || e).slice(0, 200));
    return { checked: 0, stop: false };
  }
}
