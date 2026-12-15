// W3GENT's open index: the official directory plus sites listed by their verified owners, each
// marked when it's also in NANDA Index. A listing needs, at the moment it's made, a verification
// file that still holds this workspace's code and a passing server files check. A daily recheck
// hides listings whose proof is gone or whose files keep failing. W3GENT never ranks entries.
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { hit, utcDay } from "./limits.js";
import { checkSiteFiles } from "./site-check.js";
import { checkListedPackages } from "./packages.js";
import { recheckVerificationRow } from "./trust.js";
import { loadDirectory, nandaIndexDomains, resetDiscoveryMemo } from "./discovery.js";
import { fetchDeclaration } from "./declaration.js";
import { CATEGORIES, capabilityTags } from "./listing-tags.js";

export const resetIndexMemo = resetDiscoveryMemo;

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));
const clip = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const loopback = (env) => env?.VERIFY_ALLOW_LOOPBACK === "1";

const toListing = (r) => (r ? { status: r.status, checkedAt: r.checked_at, verifiedAt: r.verified_at, failures: Number(r.failures), checks: JSON.parse(r.files_check), category: r.category ?? null } : null);

// Tags from the site's own declaration; null when it can't be read now, so the stored tags stay.
async function tagsFor(origin, env) {
  const d = await fetchDeclaration(origin, { allowLoopback: loopback(env) }).catch(() => null);
  if (d?.status === "declared") return JSON.stringify(capabilityTags(d.declaration));
  return null;
}

export async function listingFor(db, ws, site) {
  return toListing(
    await db.prepare("SELECT * FROM listings WHERE base=? AND network_name=? AND owner_workspace_id=?").bind(baseOf(site.network_url), site.network_name, ws.id).first(),
  );
}

async function list(db, ws, siteId, now, env) {
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return err("not_found", 404);
  const day = utcDay(Date.parse(now));
  if (!(await hit(db, `wlisting:${day}`, ws.id, Number(env?.WS_LISTING_WRITES_DAY || 20), day)).ok) return err("rate_limited", 429);
  const v = await db.prepare("SELECT * FROM site_verifications WHERE site_id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!v || v.status !== "verified") return err("not_verified", 409);
  // The stored status isn't enough: the code must still be published right now.
  const proof = await recheckVerificationRow(db, v, now, env);
  if (!proof.found) return err("not_verified", 409);
  const base = baseOf(site.network_url);
  const held = await db.prepare("SELECT 1 AS x FROM listings WHERE base=? AND network_name=? AND ops_hidden_at IS NOT NULL").bind(base, site.network_name).first();
  if (held) return err("hidden_by_operator", 403);
  const files = await checkSiteFiles(base, site.network_name, { allowLoopback: loopback(env) });
  if (!files.ok) return json({ ok: false, reason: "files_check_failed", checks: files.checks }, 422);
  const entry = files.manifest.networks.find((n) => n.name === site.network_name) || {};
  const name = clip(files.manifest.brand, 100) || site.network_name;
  const verifiedAt = (await db.prepare("SELECT verified_at FROM site_verifications WHERE site_id=?").bind(siteId).first()).verified_at;
  await db
    .prepare(
      "INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?) " +
        "ON CONFLICT(base, network_name) DO UPDATE SET network_url=excluded.network_url, origin=excluded.origin, name=excluded.name, description=excluded.description, owner_workspace_id=excluded.owner_workspace_id, status='listed', verified_at=excluded.verified_at, checked_at=excluded.checked_at, files_check=excluded.files_check, failures=0",
    )
    .bind("lst_" + hex(6), base, site.network_name, site.network_url, site.origin, name, clip(entry.description, 300), ws.id, "listed", verifiedAt, now, JSON.stringify(files.checks), now)
    .run();
  const tags = await tagsFor(site.origin, env);
  if (tags !== null) await db.prepare("UPDATE listings SET capabilities=? WHERE base=? AND network_name=?").bind(tags, base, site.network_name).run();
  await recordActivity(db, ws.id, "site.listed", { networkName: site.network_name, origin: site.origin }, now);
  // Its WebAgentica packages, for W3GENT's signed index (Plan 7b).
  await checkListedPackages(db, site.origin, now, env);
  return json({ ok: true, listing: await listingFor(db, ws, site) });
}

async function unlist(db, ws, siteId, now) {
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return err("not_found", 404);
  const done = await db.prepare("DELETE FROM listings WHERE base=? AND network_name=? AND owner_workspace_id=?").bind(baseOf(site.network_url), site.network_name, ws.id).run();
  if (!done.meta.changes) return err("listing_not_found", 404);
  await recordActivity(db, ws.id, "site.unlisted", { networkName: site.network_name, origin: site.origin }, now);
  return json({ ok: true });
}

// Statements that unlist a removed site / a forgotten workspace (run with their other deletes).
export const unlistSite = (db, ws, site) => db.prepare("DELETE FROM listings WHERE base=? AND network_name=? AND owner_workspace_id=?").bind(baseOf(site.network_url), site.network_name, ws.id);
export const forgetListings = (db, ws) => db.prepare("DELETE FROM listings WHERE owner_workspace_id=?").bind(ws.id);

async function setCategory(db, ws, siteId, request) {
  const b = await request.json().catch(() => null);
  const category = b?.category ?? null;
  if (category !== null && !CATEGORIES.includes(category)) return err("bad_category", 400);
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return err("not_found", 404);
  const done = await db.prepare("UPDATE listings SET category=? WHERE base=? AND network_name=? AND owner_workspace_id=?").bind(category, baseOf(site.network_url), site.network_name, ws.id).run();
  if (!done.meta.changes) return err("listing_not_found", 404);
  return json({ ok: true, category });
}

export async function listingsRoute(db, ws, request, path, now, env = {}) {
  const c = path.match(/^\/sites\/(site_[0-9a-f]{12})\/list\/category$/);
  if (c && request.method === "PUT") return setCategory(db, ws, c[1], request);
  const m = path.match(/^\/sites\/(site_[0-9a-f]{12})\/list$/);
  if (!m) return null;
  if (request.method === "POST") return list(db, ws, m[1], now, env);
  if (request.method === "DELETE") return unlist(db, ws, m[1], now);
  return null;
}

// "<dir>/<name>.network.json" → "<dir>/<name>", the network URL convention; anything else → none.
function networkUrlFromFile(fileUrl) {
  const m = typeof fileUrl === "string" && fileUrl.match(/^(https:\/\/.+)\/([^/]+)\.network\.json$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}
const trimSlash = (u) => String(u).replace(/\/+$/, "");
const hostOf = (u) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return "";
  }
};

// Both sources load in parallel with short timeouts, so a slow NANDA can't push the index past
// the site's 8 s proxy timeout; either source missing is reported, not fatal.
export async function indexRoute(db, { nandaTimeoutMs = 3000, directoryTimeoutMs = 5000 } = {}) {
  const generatedAt = new Date().toISOString();
  const [dir, nan] = await Promise.allSettled([loadDirectory({ timeoutMs: directoryTimeoutMs }), nandaIndexDomains({ timeoutMs: nandaTimeoutMs })]);
  const directory = dir.status === "fulfilled" ? dir.value.entries : [];
  const directoryUnavailable = dir.status !== "fulfilled";
  const nanda = nan.status === "fulfilled" ? nan.value : new Map();
  const nandaUnavailable = nan.status !== "fulfilled";
  const rows = (await db.prepare("SELECT * FROM listings WHERE status='listed' ORDER BY created_at").all()).results;
  const inDirectory = new Map(directory.map((d) => [trimSlash(d.url), d]));
  const nandaOf = (url) => {
    const h = hostOf(url);
    return { listed: nanda.has(h), domainVerified: nanda.get(h) === true };
  };
  const entries = [];
  const listedBases = new Set();
  for (const r of rows) {
    const dir = inDirectory.get(r.base);
    listedBases.add(r.base);
    entries.push({
      name: r.name,
      url: r.base,
      networkUrls: [r.network_url],
      description: r.description || dir?.description || "",
      sources: dir ? ["directory", "listed"] : ["listed"],
      ownerVerified: true,
      verifiedAt: r.verified_at,
      filesCheckedAt: r.checked_at,
      filesCheck: JSON.parse(r.files_check).every((c) => c.status === "passed") ? "passed" : "failed",
      nanda: nandaOf(r.base),
      category: r.category ?? null,
      capabilities: JSON.parse(r.capabilities || "[]"),
    });
  }
  for (const d of directory) {
    const url = trimSlash(d.url);
    if (listedBases.has(url)) continue;
    const net = networkUrlFromFile(d.agentUrl);
    entries.push({
      name: clip(d.name, 100),
      url,
      networkUrls: net ? [net] : [],
      // Taken from the directory's agent-file link, not read from the site (Plan 4 minor).
      ...(net ? { networkUrlGuessed: true } : {}),
      description: clip(d.description, 300),
      sources: ["directory"],
      ownerVerified: false,
      verifiedAt: null,
      filesCheckedAt: null,
      filesCheck: null,
      nanda: nandaOf(url),
      category: null,
      capabilities: [],
    });
  }
  const body = { version: 1, license: "CC0-1.0", generatedAt, rules: "https://w3gent.vercel.app/app/docs#index-rules", entries };
  if (nandaUnavailable) body.nandaUnavailable = true;
  if (directoryUnavailable) body.directoryUnavailable = true;
  return json(body);
}

// The daily recheck: the oldest-checked listings first. A gone proof hides a listing at once; a
// files failure or a transient proof error counts once, and two in a row hide it. A listing that
// passes again is listed again.
//
// Budget: each row costs 4 fetches (proof, two files, declaration for tags) and about 5 D1 calls, and a Worker invocation on the free plan
// has 50 subrequests, so the default batch is 6 (RECHECK_LIMIT raises it on a paid plan). If the
// budget still runs out, or a row throws, the run stops there: nothing is counted against a site
// for W3GENT's own limits, and the rest wait for tomorrow (oldest-checked first).
const EXPIRE_MS = 30 * 86400000;

// A listing hidden because its owner's proof is gone, for 30 days running, is deleted: the owner
// can list again any time after publishing the code. Returns how many were deleted.
export async function expireHiddenListings(db, now) {
  const rows = (await db.prepare("SELECT id, hidden_at, files_check FROM listings WHERE status='hidden' AND hidden_at IS NOT NULL").all()).results;
  let n = 0;
  for (const r of rows) {
    const proofGone = JSON.parse(r.files_check || "[]").some((c) => c.id === "owner_verified" && c.status === "failed");
    if (proofGone && Date.parse(now) - Date.parse(r.hidden_at) > EXPIRE_MS) {
      await db.prepare("DELETE FROM listings WHERE id=?").bind(r.id).run();
      n++;
    }
  }
  return n;
}

export async function recheckListings(db, env, now, { limit } = {}) {
  const batch = Number(limit || env?.RECHECK_LIMIT || 6);
  // A listing W3GENT's operator hid stays as it is: the recheck never re-lists it.
  const rows = (await db.prepare("SELECT * FROM listings WHERE ops_hidden_at IS NULL ORDER BY checked_at ASC LIMIT ?").bind(batch).all()).results;
  let done = 0;
  for (const r of rows) {
    try {
      const v = await db.prepare("SELECT * FROM site_verifications WHERE workspace_id=? AND base=? ORDER BY verified_at DESC").bind(r.owner_workspace_id, r.base).first();
      let status = r.status;
      let failures = Number(r.failures);
      let checks = r.files_check;
      const proof = v ? await recheckVerificationRow(db, v, now, env) : { found: false, gone: true };
      if (proof.reason === "subrequest_limit") break;
      if (proof.gone) {
        status = "hidden";
        checks = JSON.stringify([...JSON.parse(r.files_check || "[]").filter((c) => c.id !== "owner_verified"), { id: "owner_verified", status: "failed", detail: "the verification code is no longer published" }]);
      } else {
        const files = await checkSiteFiles(r.base, r.network_name, { allowLoopback: loopback(env) });
        if (files.subrequestLimit) break;
        checks = JSON.stringify(files.checks);
        if (proof.found && files.ok) {
          failures = 0;
          status = "listed";
        } else {
          failures += 1;
          if (failures >= 2) status = "hidden";
        }
      }
      // hidden_at: when it was first hidden in a row (expireHiddenListings deletes long-gone proofs).
      const hiddenAt = status === "hidden" ? r.hidden_at ?? now : null;
      await db.prepare("UPDATE listings SET status=?, failures=?, checked_at=?, files_check=?, hidden_at=? WHERE id=?").bind(status, failures, now, checks, hiddenAt, r.id).run();
      if (status === "listed") {
        const tags = await tagsFor(r.origin, env);
        if (tags !== null) await db.prepare("UPDATE listings SET capabilities=? WHERE id=?").bind(tags, r.id).run();
      }
      if (status === "listed" && (await checkListedPackages(db, r.origin, now, env)).stop) break;
      done += 1;
    } catch (e) {
      console.error("listing recheck stopped:", r.id, String(e?.message || e).slice(0, 200));
      break;
    }
  }
  return done;
}
