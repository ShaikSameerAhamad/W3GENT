"use client";
import { HOSTS, placeFor, fileText } from "@/lib/app/verify-steps.js";
import { siteDisplayName } from "@/lib/app/site-name.js";
import Link from "next/link";
import { useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import { healthSummary, nextMove, checkTitle } from "@/lib/app/site-health.js";
import Skeleton from "@/components/app/Skeleton";
import { IconArrowRight, IconCheck, IconLayers } from "@/components/shell/icons";
import { VERIFY_REASONS } from "@/components/app/TrustCard";

const EFFECT: Record<string, string> = {
  read: "border-white/10 text-dim",
  write: "border-warn/30 text-warn",
  irreversible: "border-ember/40 text-ember",
};
const when = (iso: string | null | undefined) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

// The one thing worth doing next on a verified site.
export function NextMoveBanner() {
  const { id, detail, caps } = useSite();
  if (!detail || typeof detail !== "object" || caps === null) return null;
  const move = nextMove({ filesCheck: detail.site.filesCheck, latestTest: detail.tests[0] ?? null, capsCount: caps.length, listed: detail.listing?.status === "listed" });
  if (!move) return null;
  return (
    <div data-testid="next-move" className="flex flex-wrap items-center gap-3 rounded-2xl border border-ember/25 bg-gradient-to-r from-ember/[0.13] to-ember/[0.03] px-4 py-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ember/20 text-ember" aria-hidden="true">
        <IconArrowRight size={16} />
      </span>
      <p className="min-w-0 flex-1 basis-64 text-sm leading-relaxed text-ink">
        <span className="font-semibold">Next: </span>
        <span className="text-dim">{move.text}</span>
      </p>
      <Link href={`/app/s/${id}/${move.section}`} className="ws-ghost">
        {move.cta}
      </Link>
    </div>
  );
}

// The actions other sites can call on this site, as W3GENT read them from its bridge.
export function CallableActions({ limit = 6 }: { limit?: number }) {
  const { id, caps } = useSite();
  return (
    <section className="ws-panel p-5">
      <div className="mb-3 flex items-center gap-3">
        <h2 className="flex-1 text-[15px] font-semibold">What other sites can call</h2>
        {caps?.length ? (
          <Link href={`/app/s/${id}/actions`} className="text-xs text-ember hover:text-[#ffb08f]">
            All actions
          </Link>
        ) : null}
      </div>
      {caps === null ? <Skeleton lines={3} /> : null}
      {caps && !caps.length ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-well px-4 py-3.5 text-sm">
          <IconLayers size={18} className="text-faint" />
          <span className="flex-1 text-dim">No actions read yet. W3GENT reads them from the site&apos;s bridge, in your browser.</span>
          <Link href={`/app/s/${id}/actions`} className="ws-ghost">
            Read them
          </Link>
        </div>
      ) : null}
      {caps?.length ? (
        <ul className="divide-y divide-line">
          {caps.slice(0, limit).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
              <span className="min-w-0 flex-1 basis-56">
                <span className="block truncate font-mono text-[13px] text-ink">{c.actionName}</span>
                <span className="block truncate text-xs text-faint">{c.description}</span>
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[11px] ${EFFECT[c.effect] ?? EFFECT.read}`}>{c.effect}</span>
              <span className="text-xs text-faint">{c.reuse === "none" ? "not reusable" : `reuse: ${c.reuse}`}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

// Health in one card: the file checks, the last full test, ownership and listing, each linked.
export function HealthSummaryCard() {
  const { id, detail, fileCheck, checkFiles } = useSite();
  if (!detail || typeof detail !== "object") return <section className="ws-panel p-5"><Skeleton lines={4} /></section>;
  const h = healthSummary({ filesCheck: detail.site.filesCheck });
  const test = detail.tests[0] ?? null;
  const rows: { label: string; value: string; ok: boolean | null; href: string }[] = [
    { label: "Files other sites read", value: h.status === "unchecked" ? (fileCheck.busy ? "Checking…" : "Not checked yet") : `${h.passed} of ${h.total} pass`, ok: h.status === "unchecked" ? null : h.status === "healthy", href: "health#checks" },
    { label: "Full test in a browser", value: test ? `${test.outcome}, ${when(test.endedAt)}` : "Never run", ok: test ? test.outcome === "passed" : null, href: "health#network" },
    { label: "Ownership", value: detail.verification?.status === "verified" ? "Verified" : "Not verified", ok: detail.verification?.status === "verified" ? true : null, href: "health#verify" },
    { label: "Open index", value: detail.listing?.status === "listed" ? "Listed" : "Not listed", ok: detail.listing?.status === "listed" ? true : null, href: "health#listing" },
  ];
  return (
    <section className="ws-panel p-5">
      <div className="mb-2 flex items-center gap-3">
        <h2 className="flex-1 text-[15px] font-semibold">Health</h2>
        <button type="button" onClick={() => void checkFiles()} disabled={fileCheck.busy} className="text-xs text-ember hover:text-[#ffb08f] disabled:opacity-50">
          {fileCheck.busy ? "Checking…" : "Check again"}
        </button>
      </div>
      {fileCheck.error ? <p role="alert" className="mb-2 text-xs text-warn">{fileCheck.error}</p> : null}
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.label}>
            <Link href={`/app/s/${id}/${r.href}`} className="flex items-center gap-3 py-3 text-sm hover:text-ink">
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full ${r.ok === true ? "bg-good/15 text-good" : r.ok === false ? "bg-warn/15 text-warn" : "bg-white/[0.06] text-faint"}`} aria-hidden="true">
                {r.ok === true ? <IconCheck size={12} /> : r.ok === false ? "!" : "·"}
              </span>
              <span className="flex-1 text-ink">{r.label}</span>
              <span className="text-xs text-faint">{r.value}</span>
            </Link>
          </li>
        ))}
      </ul>
      {h.firstFailure ? (
        <p className="mt-3 rounded-xl border border-warn/20 bg-warn/[0.07] px-3.5 py-3 text-[13px] leading-relaxed">
          <span className="font-medium text-ink">{checkTitle(h.firstFailure.id)}: </span>
          <span className="text-dim">{h.firstFailure.detail}. {h.firstFailure.fix}</span>
        </p>
      ) : null}
      {h.checkedAt ? <p className="mt-3 text-xs text-faint">Files checked by W3GENT&apos;s server {when(h.checkedAt)}</p> : null}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-ember/50 text-xs font-semibold text-ember">{n}</span>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-medium text-ink">{title}</p>
        {children}
      </div>
    </li>
  );
}

// The ready file, so nobody has to name or type it.
function downloadFile(code: string) {
  const url = URL.createObjectURL(new Blob([fileText(code)], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "w3gent-verify.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// For a site this workspace follows: prove you run it, inline, as four plain steps.
export function VerifyCard({ anchor = true }: { anchor?: boolean } = {}) {
  const { detail, verify, verifyBusy, verifyError } = useSite();
  const [copied, setCopied] = useState(false);
  const [host, setHost] = useState("vercel");
  if (!detail || typeof detail !== "object") return null;
  const v = detail.verification;
  return (
    <section id={anchor ? "verify" : undefined} className="ws-panel space-y-4 bg-[radial-gradient(420px_200px_at_0%_0%,rgba(232,89,44,.12),transparent_70%)] p-6">
      <h2 className="text-xl font-semibold tracking-[-0.01em]">Verify {siteDisplayName(detail.site)} to see who&apos;s waiting and who calls it</h2>
      <p className="max-w-xl text-sm leading-relaxed text-dim">Publish one line on your site. W3GENT&apos;s server reads it, and this site&apos;s owner tools unlock here. Nothing else on your site changes.</p>
      {v ? (
        <ol className="space-y-4 text-sm">
          <Step n={1} title="Copy your line, or download it as a ready file">
            <div className="flex flex-wrap gap-2">
              <code data-testid="verify-code" className="min-w-0 flex-1 basis-64 truncate rounded-[10px] border border-line bg-well px-3 py-2.5 font-mono text-xs select-all">
                {v.code}
              </code>
              <button type="button" className="ws-ghost" onClick={() => void navigator.clipboard?.writeText(v.code).then(() => setCopied(true))}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button type="button" className="ws-ghost" onClick={() => downloadFile(v.code)}>
                Download the file
              </button>
            </div>
          </Step>
          <Step n={2} title="Put the file on your site">
            <label className="block text-xs text-faint" htmlFor="verify-host">
              Where is your site hosted?
            </label>
            <select id="verify-host" value={host} onChange={(e) => setHost(e.target.value)} className="w-full max-w-md rounded-md border border-divider bg-charcoal px-2 py-1.5">
              {HOSTS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label}
                </option>
              ))}
            </select>
            <p>
              Save it as <span data-testid="verify-where" className="font-mono">{placeFor(host).where}</span>
            </p>
            <p className="text-dim">{placeFor(host).note}</p>
            <p className="text-xs text-faint">Already have this file? Add your line on a new line and keep the others.</p>
          </Step>
          <Step n={3} title="Publish your site, then check the file is live">
            <p className="text-dim">
              It must open at{" "}
              <span data-testid="verify-url" className="break-all font-mono">
                {v.url}
              </span>{" "}
              and show your line.{" "}
              <a href={v.url} target="_blank" rel="noopener noreferrer" className="text-ember underline underline-offset-4">
                Open the link
              </a>
            </p>
          </Step>
          <Step n={4} title="Let W3GENT check">
            <button type="button" className="ws-btn" disabled={verifyBusy} onClick={() => void verify("verify/check")}>
              {verifyBusy ? "Checking…" : "I've published it"}
            </button>
          </Step>
        </ol>
      ) : (
        <button type="button" className="ws-btn" disabled={verifyBusy} onClick={() => void verify("verify")}>
          {verifyBusy ? "Getting a code…" : "Get my code"}
        </button>
      )}
      {verifyError ? <p role="alert" className="text-sm text-warn">{verifyError}</p> : null}
      {!verifyError && v?.status !== "verified" && v?.lastReason ? (
        <p role="status" className="text-sm text-warn">
          {VERIFY_REASONS[v.lastReason] ?? "That check didn't pass yet."}
        </p>
      ) : null}
    </section>
  );
}
