"use client";
import type { Snapshot } from "@/lib/agentic/snapshot.js";

export type Verification = { status: "pending" | "verified"; code: string; url: string; checkedAt: string | null; verifiedAt: string | null; lastReason: string | null };

export const VERIFY_REASONS: Record<string, string> = {
  not_found: "No verification file at that address yet.",
  code_not_found: "The file is there, but this code isn't in it.",
  redirects: "That address redirects. The file must be served directly, without a redirect.",
  unsafe_url: "W3GENT can't check this address: it isn't a public HTTPS address.",
  timeout: "The site took too long to answer.",
  too_large: "The file is larger than 4 KB.",
  http_error: "The site answered with an error.",
  unreachable: "W3GENT couldn't reach the site.",
};

type Source = "files" | "browser" | "server";
const SOURCE_LABEL: Record<Source, string> = { files: "from its files", browser: "seen in this browser", server: "checked by W3GENT's server" };

function Fact({ label, source, shared, children }: { label: string; source: Source; shared?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="text-muted">
        {label} <span className="rounded border border-divider px-1 font-mono text-[10px] uppercase tracking-wide">{shared && source === "browser" ? "reported by the sharer's browser" : SOURCE_LABEL[source]}</span>
      </p>
      <div className="break-all">{children}</div>
    </div>
  );
}

// What the site's own /.well-known/w3gent.json said when W3GENT's server last read it.
const REUSE_WORDS: Record<string, string> = {
  declared: "Declared in its /.well-known/w3gent.json: it says which actions may be reused, and where",
  none: "None published: its shared reads may be reused, its writes may not",
  invalid: "Published but not valid, so nothing of it may be reused",
  unavailable: "Couldn't be read when last checked, so nothing of it may be reused",
  other_network: "Published for another network on this site",
};

const list = (items: string[] | undefined, empty: string) => (items && items.length ? items.join(", ") : empty);

// Who operates a site, what it can do, whom it may contact and what it lets cross, each fact labeled
// with where it came from. Text only: every value is rendered as text, never HTML.
export default function TrustCard({
  snapshot: s,
  verification,
  fetchedAt,
  hashes,
  onVerify,
  onCheck,
  busy,
  shared,
  nanda,
  reuseDeclaration,
  agentPackage,
}: {
  snapshot: Snapshot;
  verification: Verification | null;
  fetchedAt?: string;
  hashes?: { manifest: string; network: string };
  onVerify?: () => void;
  onCheck?: () => void;
  busy?: boolean;
  shared?: boolean;
  nanda?: { listed: boolean; domainVerified: boolean } | null;
  reuseDeclaration?: string | null;
  // This workspace's latest WebAgentica package check for the site's origin (Plan 7b).
  agentPackage?: { status: string; packageUrl: string } | null;
}) {
  const verified = verification?.status === "verified";
  const card = s.agentCard;
  return (
    <section data-testid="trust-card" className="space-y-4 rounded-lg border border-divider bg-surface p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Trust card</h2>
        {agentPackage ? (
          // A neutral pointer: what the package proves (and doesn't) is said on its card on Discover.
          <p data-testid="trust-agent-package" className="w-full">
            Links an agent package ·{" "}
            <a href="/app/discover" className="underline">
              see what W3GENT found on Discover
            </a>
          </p>
        ) : null}
        <span data-testid="owner-status" className={verified ? "font-medium text-vermilion" : "text-muted"}>
          {verified ? `verified owner (${shared ? "proved" : "this workspace,"} ${new Date(verification!.verifiedAt!).toLocaleDateString()})` : "not verified"}
        </span>
      </div>

      {onVerify ? (
        <details className="space-y-2 rounded-md border border-divider p-3">
          <summary className="cursor-pointer font-medium">Prove you run this site</summary>
          {verification ? (
            <div className="space-y-2 pt-2">
              <p>Publish this line as a text file at the address below, then check.</p>
              <p data-testid="verify-code" className="select-all rounded bg-charcoal p-2 font-mono">
                {verification.code}
              </p>
              <p data-testid="verify-url" className="font-mono">
                {verification.url}
              </p>
              <button type="button" disabled={busy} onClick={onCheck} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal disabled:opacity-50">
                Check now
              </button>
              {verification.lastReason ? <p role="status">{VERIFY_REASONS[verification.lastReason] || verification.lastReason}</p> : null}
              <p className="text-muted">W3GENT&apos;s server reads only that one file, over HTTPS, without following redirects. Verification belongs to this workspace.</p>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={onVerify} className="mt-2 rounded-md border border-divider px-3 py-1.5">
              Get a code
            </button>
          )}
        </details>
      ) : null}

      {reuseDeclaration ? (
        <Fact label="Reuse declaration" source="server">
          <p data-testid="reuse-declaration">{REUSE_WORDS[reuseDeclaration] ?? reuseDeclaration}</p>
        </Fact>
      ) : null}

      {nanda?.listed ? (
        <Fact label="Registries" source="server">
          <p data-testid="nanda-flag">{nanda.domainVerified ? "Also in NANDA Index (domain verified by NANDA)" : "Also in NANDA Index"}</p>
        </Fact>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Fact label="What it can do" source="files">
          <p>Actions: {list(s.actions?.map((a) => "website_" + a), "none")}</p>
          {s.actions?.length ? <p className="text-muted">Whether each action reads, writes or can&apos;t be undone isn&apos;t in its public files; the runtime shows it in the confirmation card before any write.</p> : null}
          {s.bridge ? <p>Shares actions with other sites through a bridge.</p> : null}
          <p>MCP servers: {list(s.mcps, "none")}</p>
          <p>Coded tools: {s.codedTools ? "yes (runs publisher code in a sandbox)" : "none"}</p>
        </Fact>
        <Fact label="Whom it may contact" source="files">
          <p>Partners: {list(s.peers, "none")}</p>
          <p>
            Peer policy: {s.peerPolicy}
            {s.allowedPeers?.length ? ` · allows ${s.allowedPeers.join(", ")}` : ""}
          </p>
        </Fact>
        <Fact label="Private fields it lets cross" source="files">
          {s.privateFields?.length ? (
            <ul>
              {s.privateFields.map((p) => (
                <li key={p.agent}>
                  <span className="font-mono">{p.agent}</span>: to agents it calls {p.downstream === "*" ? "every field (*)" : list(p.downstream, "none")}; back to its caller {p.upstream === "*" ? "every field (*)" : list(p.upstream, "none")}
                </li>
              ))}
            </ul>
          ) : (
            <p>None: private context stays with each agent.</p>
          )}
        </Fact>
        <Fact label="Models" source="files">
          <p data-testid="tested-models">Tested with: {list(s.modelPolicy?.testedModels, "not stated")}</p>
          {s.modelPolicy?.requiredCapabilities?.length ? <p>Needs: {s.modelPolicy.requiredCapabilities.join(", ")}</p> : null}
          <p>Model hints: {list(s.modelHints, "none")} (the caller&apos;s model is used)</p>
        </Fact>
        {card ? (
          <Fact label="Its A2A Agent Card (its own claim)" source="files">
            <p>
              {card.name || "unnamed"}
              {card.organization ? ` · by ${card.organization}` : ""}
              {card.version ? ` · v${card.version}` : ""}
            </p>
            {card.description ? <p className="text-muted">{card.description}</p> : null}
          </Fact>
        ) : null}
        <Fact label="Where its files came from" source="browser" shared={shared}>
          {s.sources ? (
            <>
              <p className="font-mono">{s.sources.files.manifest}</p>
              <p className="font-mono">{s.sources.files.network}</p>
            </>
          ) : (
            <p>Not recorded (imported before W3GENT recorded this). Import it again to record it.</p>
          )}
          {hashes ? (
            <p className="font-mono">
              {hashes.manifest.slice(0, 12)} / {hashes.network.slice(0, 12)}
              {fetchedAt ? ` · read ${new Date(fetchedAt).toLocaleString()}` : ""}
            </p>
          ) : null}
        </Fact>
      </div>
    </section>
  );
}
