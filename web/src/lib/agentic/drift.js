// Drift Guard (design 7.15): on an alert, the provider's manifest, network file and W3GENT
// declaration are read again in this browser (after consent) and compared with the fingerprints the
// watch saved when it started. A change, or files that can't be read, needs the visitor's review
// before the provider's window can open.
import { inspectSite, sha256Hex } from "./inspect.js";
import { diffSnapshots, changeLine } from "./diff.js";

export const DRIFT_PURPOSE = "compare its files with the ones it had when you set this watch";

export async function driftCheck(watch, { ask, fetchImpl = (...a) => fetch(...a), runtime, loadRuntime }) {
  const d = watch?.drift;
  if (!d || typeof d.networkUrl !== "string") return { status: "none" };
  const at = d.networkUrl.lastIndexOf("/");
  const base = d.networkUrl.slice(0, at);
  const origin = new URL(base).origin;
  try {
    if (!(await ask(origin, DRIFT_PURPOSE))) return { status: "unavailable" };
    // Loaded inside the check, so a runtime that fails to load is "unavailable", never a stall.
    const rt = runtime ?? (await loadRuntime());
    const site = await inspectSite({ base, networkName: d.networkUrl.slice(at + 1) }, { fetchImpl, runtime: rt, ask });
    if (!site.ok) return { status: "unavailable" };
    const r = await fetchImpl(origin + "/.well-known/w3gent.json", { credentials: "omit", cache: "no-store" });
    if (!r.ok && r.status !== 404 && r.status !== 410) return { status: "unavailable" };
    const declarationHash = r.ok ? await sha256Hex(await r.text()) : null;
    const lines = [];
    const filesChanged = site.manifestHash !== d.manifestHash || site.networkHash !== d.networkHash;
    if (filesChanged && d.snapshot) for (const item of diffSnapshots(d.snapshot, site.snapshot).items) lines.push(changeLine(item));
    // A change the snapshot doesn't explain still names the file that changed.
    if (!lines.length) {
      if (site.manifestHash !== d.manifestHash) lines.push("Changed its agent manifest");
      if (site.networkHash !== d.networkHash) lines.push("Changed its network file");
    }
    if (declarationHash !== d.declarationHash) lines.push("Changed its W3GENT declaration");
    return lines.length ? { status: "changed", lines, declarationHash } : { status: "same", declarationHash };
  } catch {
    return { status: "unavailable" };
  }
}
