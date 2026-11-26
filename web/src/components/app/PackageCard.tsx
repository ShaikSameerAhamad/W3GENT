"use client";
import { reasonSentence } from "@/lib/agentic/reasons.js";

export type PackageSummary = {
  specVersion: string | null;
  packageId: string | null;
  name: string | null;
  version: string | null;
  description: string | null;
  publisher: { id: string | null; name: string | null };
  entrypoint: string | null;
  capabilities: string[];
  permissions: { id: string | null; kind: string | null; required: boolean; resources: string[] }[];
  tools: { id: string | null; sideEffects: string | null; approvalRequired: boolean; domains: string[] }[];
  budget: { hardTokens: number | null; maxRemoteCalls: number | null; maxParallelWorkers: number | null } | null;
  modelTasks: { id: string | null; capabilities: string[]; contextWindow: number | null }[];
  truncated: Record<string, boolean>;
};
export type PackageCheck = {
  id: string;
  origin: string;
  packageUrl: string;
  status: "verified" | "unsigned" | "invalid" | "unavailable";
  reason: string | null;
  summary: PackageSummary | null;
  digest: string | null;
  archiveSha256: string | null;
  signerFingerprint: string | null;
  checkedAt: string;
};

const STATUS: Record<PackageCheck["status"], string> = { verified: "Verified", unsigned: "Unsigned", invalid: "Not valid", unavailable: "Couldn't check now" };
const n = (v: number | null | undefined) => (typeof v === "number" ? v.toLocaleString("en-US") : "—");

// One package W3GENT checked: who signed it, what it asks for, and that W3GENT doesn't run it.
export default function PackageCard({ check: c, onDelete }: { check: PackageCheck; onDelete?: () => void }) {
  const s = c.summary;
  const permissions = s ? [...s.permissions].sort((a, b) => Number(b.required) - Number(a.required)) : [];
  return (
    <section data-testid="package-card" className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{s?.name ? `${s.name} ${s.version ?? ""}`.trim() : c.packageUrl}</h3>
        <span className={c.status === "verified" ? "font-medium text-vermilion" : "text-muted"}>{STATUS[c.status]}</span>
      </div>
      <p className="break-all text-muted">{c.packageUrl}</p>
      {c.reason ? <p>{reasonSentence(c.reason)}</p> : null}
      {s?.publisher?.name ? <p>{s.publisher.name} (as the package says)</p> : null}
      {s?.description ? <p className="text-muted">{s.description}</p> : null}
      {c.status === "verified" && c.signerFingerprint ? (
        <p>
          Signed by key <span className="font-mono">{c.signerFingerprint.slice(0, 19)}…</span> The signature proves who signed these exact files, not that the publisher is who it says or that the agent is safe. Pin this key in your agent browser only if you trust the publisher.
        </p>
      ) : null}
      {c.status === "unsigned" ? <p>No publisher signature: the files match their hashes, but nothing says who published them.</p> : null}
      {s ? (
        <div className="grid gap-3 [overflow-wrap:anywhere] xl:grid-cols-2">
          <div data-testid="package-permissions">
            <h4 className="font-semibold">Asks for</h4>
            <ul className="min-w-0 list-disc pl-4">
              {permissions.map((p) => (
                <li key={p.id ?? ""}>
                  <span className="font-mono">{p.id}</span> · {p.kind} {p.required ? "(required)" : "(optional)"}
                  {p.resources.length ? <span className="text-muted"> · {p.resources.join(", ")}</span> : null}
                </li>
              ))}
            </ul>
            {s.truncated.permissions ? <p className="text-muted">Only the first 50 are shown.</p> : null}
          </div>
          <div data-testid="package-tools">
            <h4 className="font-semibold">Tools</h4>
            <ul className="min-w-0 list-disc pl-4">
              {s.tools.map((t) => (
                <li key={t.id ?? ""}>
                  <span className="font-mono">{t.id}</span> · {t.sideEffects === "write" ? "changes something" : "reads"}
                  {t.domains.length ? <span className="text-muted"> · connects to {t.domains.join(", ")}</span> : null}
                </li>
              ))}
            </ul>
          </div>
          <div data-testid="package-budget">
            <h4 className="font-semibold">Budget at most</h4>
            {s.budget ? (
              <p>
                {n(s.budget.hardTokens)} tokens, {n(s.budget.maxRemoteCalls)} remote calls, {n(s.budget.maxParallelWorkers)} parallel workers
              </p>
            ) : (
              <p className="text-muted">No budget declared.</p>
            )}
          </div>
          <div>
            <h4 className="font-semibold">Needs a model that can</h4>
            <p>{[...new Set(s.modelTasks.flatMap((t) => t.capabilities))].join(", ") || "—"}</p>
          </div>
        </div>
      ) : null}
      {c.digest ? (
        <p className="break-all text-muted">
          Digest <span className="font-mono">{c.digest}</span>
          {c.archiveSha256 ? (
            <>
              {" "}· archive <span className="font-mono">{c.archiveSha256}</span>
            </>
          ) : null}
        </p>
      ) : null}
      <p className="text-muted">W3GENT doesn&apos;t run packages. Open it in a WebAgentica browser to run it with your own model. Checked {new Date(c.checkedAt).toLocaleString()}.</p>
      {onDelete ? (
        <button type="button" onClick={onDelete} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
          Delete
        </button>
      ) : null}
    </section>
  );
}
