"use client";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { importSite, reasonSentence } from "@/components/app/importSite";
import { AGENTIFY_URL } from "@/lib/agentic/readiness.js";
import { useSites } from "@/components/shell/useSites";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { IconCheck, IconLayers } from "@/components/shell/icons";

const EXAMPLES = [
  { label: "VoltParts", url: "https://voltparts-agentic.vercel.app/" },
  { label: "Mendwell", url: "https://mendwell-agentic.vercel.app/" },
];
const DEMO = process.env.NEXT_PUBLIC_DEMO_DASHBOARD || "";

// The first screen for an owner: paste the site, see it the way other agents read it.
// It uses the same consent card and import as Discover, then opens the site's Overview.
export default function Onboarding() {
  const router = useRouter();
  const shell = useSites();
  const ws = useWorkspace();
  const blocked = ws.status !== "ready" && ws.status !== "loading";
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ reason: string; detail?: string } | null>(null);

  async function add(input: string) {
    const value = input.trim();
    if (!value || busy) return;
    setAddress(value);
    setBusy(true);
    setProblem(null);
    await ensureWorkspace();
    const r = await importSite(value, { ask, source: "url", review }).catch(() => ({ ok: false as const, reason: "unknown" }));
    if (!r.ok) {
      setProblem({ reason: r.reason, detail: "detail" in r ? (r.detail as string | undefined) : undefined });
      setBusy(false);
      return;
    }
    await shell.reload();
    router.push(`/app/s/${r.site.id}`);
  }

  return (
    <div className="mx-auto grid max-w-[1240px] items-center gap-10 py-4 desk:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] desk:gap-14 desk:py-10">
      {dialog}
      {changeDialog}
      <section className="max-w-[560px] space-y-6">
        <span className="inline-block rounded-full border border-white/[0.08] bg-raised px-3 py-1 text-xs text-dim">For owners of agentic sites</span>
        <h1 className="text-[34px] leading-[1.06] font-semibold tracking-[-0.03em] text-ink tab:text-[46px]">Add your site. See who uses it.</h1>
        <p className="text-base leading-relaxed text-dim">W3GENT checks your site the way other agents read it, then shows who&apos;s waiting on your items and which sites call your actions.</p>
        {blocked ? (
          <p role="alert" className="rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm leading-relaxed text-ink">
            {STATUS_MESSAGES[ws.status as Exclude<typeof ws.status, "ready">]}
          </p>
        ) : null}
        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void add(address);
          }}
        >
          <label htmlFor="site-address" className="text-[13px] text-dim">
            Your site&apos;s address
          </label>
          <div className="flex gap-2 rounded-2xl border border-white/10 bg-[#111419] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,.04),0_12px_40px_rgba(0,0,0,.4)] focus-within:border-ember/50">
            <input
              id="site-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="yoursite.com"
              autoComplete="url"
              className="min-w-0 flex-1 bg-transparent px-3.5 text-base text-ink outline-none placeholder:text-faint"
            />
            <button type="submit" disabled={busy || blocked || !address.trim()} className="ws-btn px-5 py-3 text-[15px]">
              {busy ? "Adding…" : "Add site"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-faint">Try one:</span>
            {EXAMPLES.map((x) => (
              <button key={x.label} type="button" disabled={busy || blocked} onClick={() => void add(x.url)} className="rounded-full border border-white/[0.08] bg-panel px-3 py-1.5 text-[13px] text-dim transition-colors hover:border-ember/50 hover:text-ink">
                {x.label}
              </button>
            ))}
          </div>
        </form>

        {problem ? (
          <div role="alert" className="rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm leading-relaxed">
            {problem.reason === "manifest_not_found" ? (
              <>
                <p className="font-medium text-ink">This isn&apos;t an agentic site yet.</p>
                <p className="text-dim">
                  An agentic site publishes its agents so other sites&apos; agents can use them. Cognizant&apos;s{" "}
                  <a href={AGENTIFY_URL} target="_blank" rel="noreferrer" className="text-ember underline underline-offset-4">
                    agentify-website guide
                  </a>{" "}
                  shows how to turn a website into one.
                </p>
              </>
            ) : (
              <p className="text-ink">{reasonSentence(problem.reason, problem.detail)}</p>
            )}
          </div>
        ) : null}

        <ul className="space-y-3.5 pt-1">
          {[
            { t: "Checks your files in seconds", d: "Manifest, network file, CORS and agents, with the exact fix for anything wrong.", c: "bg-good/12 text-good" },
            { t: "Shows who calls you", d: "Once you verify you run the site, with one line on it.", c: "bg-[#2f8fdc]/15 text-[#6fb4ee]" },
            { t: "No account needed", d: "Your workspace lives in this browser.", c: "bg-raised text-dim" },
          ].map((x) => (
            <li key={x.t} className="flex gap-3 text-sm leading-snug">
              <span className={`flex size-[30px] shrink-0 items-center justify-center rounded-[9px] ${x.c}`} aria-hidden="true">
                <IconCheck size={13} />
              </span>
              <span>
                <span className="block font-medium text-ink">{x.t}</span>
                <span className="text-dim">{x.d}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm">
          <Link href="/app/watches" className="text-ember hover:text-[#ffb08f]">
            Here to watch something?
          </Link>
        </p>
      </section>

      <section aria-label="What you'll see" className="space-y-3">
        <div className="rounded-3xl border border-white/[0.08] bg-gradient-to-b from-[#14171d] to-[#0e1115] p-5 shadow-[0_40px_120px_rgba(0,0,0,.6),inset_0_1px_0_rgba(255,255,255,.05)]" aria-hidden="true">
          <div className="mb-4 flex items-center gap-3">
            <span className="ws-mark size-7 rounded-lg" />
            <span className="h-3 w-28 rounded bg-white/15" />
            <span className="ml-auto rounded-full border border-good/25 bg-good/10 px-2.5 py-1 text-[11px] text-good">Healthy</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {["Who's waiting", "Calls", "Alert → receipt"].map((l) => (
              <div key={l} className="rounded-xl border border-white/5 bg-raised p-3">
                <span className="text-[11px] text-faint">{l}</span>
                <span className="mt-2 block h-5 w-12 rounded bg-white/12" />
              </div>
            ))}
          </div>
          <div className="mt-2.5 rounded-xl border border-white/5 bg-raised p-3.5">
            <span className="text-[11px] text-faint">Who called</span>
            <div className="mt-3 flex h-20 items-end gap-2">
              {[50, 34, 66, 45, 80, 34, 76].map((v, i) => (
                <span key={i} className="flex flex-1 flex-col gap-0.5" style={{ height: `${v}%` }}>
                  <span className="flex-[1] rounded-t-[3px] bg-[#2f8fdc]/80" />
                  <span className="flex-[3] bg-ember/90" />
                </span>
              ))}
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-white/5 bg-raised px-3.5 py-3">
            <IconLayers size={16} className="text-faint" />
            <span className="text-[11px] text-faint">What other sites can call</span>
          </div>
        </div>
        <p className="text-center text-xs text-faint">
          What you&apos;ll see for your site.{" "}
          {DEMO ? (
            <a href={DEMO} className="text-ember hover:text-[#ffb08f]">
              See a live dashboard
            </a>
          ) : null}
        </p>
      </section>
    </div>
  );
}
