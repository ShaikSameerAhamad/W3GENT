"use client";
// The first screen: one question, ready examples, your own site, and a clear door for site owners.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { countStep, waitExamples, type WaitExample } from "@/lib/app/wait.js";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { IconArrowRight, IconClock, IconLayers } from "@/components/shell/icons";

export const EXAMPLES = waitExamples({ shop: process.env.NEXT_PUBLIC_DEMO_SHOP, repair: process.env.NEXT_PUBLIC_DEMO_REPAIR });

// What a typed address means: an https origin (http only for this computer, used in tests).
export function originOf(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text);
    return u.hostname.includes(".") || u.hostname === "localhost" ? u.origin : null;
  } catch {
    return null;
  }
}

export default function WaitDoor() {
  const router = useRouter();
  const ws = useWorkspace();
  const blocked = ws.status !== "ready" && ws.status !== "loading";
  // null while W3GENT's server reads what each provider lets people watch.
  const [up, setUp] = useState<Record<string, boolean | null>>({});
  const [address, setAddress] = useState("");
  const [problem, setProblem] = useState<"address" | "not_watchable" | "unavailable" | null>(null);
  const [looking, setLooking] = useState(false);

  useEffect(() => {
    void ensureWorkspace().then(() => countStep("door"));
    for (const x of EXAMPLES.filter((e) => !e.hidden)) {
      fetch("/api/public/watchable?origin=" + encodeURIComponent(x.provider))
        .then((r) => r.json())
        .then((d) => setUp((s) => ({ ...s, [x.id]: Boolean(d?.feeds?.length) })))
        .catch(() => setUp((s) => ({ ...s, [x.id]: false })));
    }
  }, []);

  async function look() {
    const origin = originOf(address);
    if (!origin) return setProblem("address");
    setLooking(true);
    setProblem(null);
    const d = await fetch("/api/public/watchable?origin=" + encodeURIComponent(origin))
      .then((r) => r.json())
      .catch(() => null);
    setLooking(false);
    if (!d?.ok) return setProblem("unavailable");
    if (!d.feeds?.length) return setProblem("not_watchable");
    router.push("/app/wait/new?site=" + encodeURIComponent(origin));
  }

  const card = (x: WaitExample) => {
    const state = up[x.id];
    const body = (
      <>
        <span className={`grid size-11 shrink-0 place-items-center rounded-[13px] ${x.id === "part" ? "bg-ember/15 text-ember" : "bg-good/15 text-good"}`}>{x.id === "part" ? <IconLayers size={20} /> : <IconClock size={20} />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-ink">{x.title}</span>
          <span className="block text-[12.5px] text-faint">{state === false ? `${x.who} can't be reached just now` : `${x.who} · ${x.about}`}</span>
        </span>
        <span className="rounded-full border border-white/[0.08] px-2 py-0.5 text-[11px] text-dim">demo</span>
        <IconArrowRight size={16} className="hidden shrink-0 text-faint tab:block" />
      </>
    );
    const row = "flex w-full items-center gap-3.5 border-b border-line px-4 py-3.5 text-left last:border-b-0";
    return state === false || blocked ? (
      <div key={x.id} data-testid={`wait-example-${x.id}`} aria-disabled="true" className={row + " opacity-55"}>
        {body}
      </div>
    ) : (
      <Link key={x.id} data-testid={`wait-example-${x.id}`} href={`/app/wait/new?pick=${x.id}`} className={row + " transition-colors hover:bg-white/[0.03]"}>
        {body}
      </Link>
    );
  };

  return (
    <div className="mx-auto max-w-[640px] space-y-5 py-4 desk:py-10">
      <header className="space-y-2">
        <h1 className="text-[32px] leading-[1.08] font-semibold tracking-[-0.03em] text-ink tab:text-[42px]">What are you waiting for?</h1>
        <p className="text-base leading-relaxed text-dim">Pick one. W3GENT keeps checking, even with this tab closed.</p>
      </header>
      {blocked ? (
        <p role="alert" className="rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm leading-relaxed text-ink">
          {STATUS_MESSAGES[ws.status as Exclude<typeof ws.status, "ready">]}
        </p>
      ) : null}
      <div className="ws-panel overflow-hidden">{EXAMPLES.filter((e) => !e.hidden).map(card)}</div>
      <Link href="/app/trip" className="ws-panel block px-5 py-4 hover:border-white/20">
        <span className="block text-[15px] font-semibold text-ink">Take the full trip: fix a Pixel 7a screen</span>
        <span className="block text-xs text-faint">Two shops, their agents, a real wait and a real booking</span>
      </Link>

      <form
        className="ws-panel space-y-2 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void look();
        }}
      >
        <label htmlFor="wait-site" className="text-sm font-medium text-ink">
          Something else
        </label>
        <p className="text-[12.5px] text-faint">Paste the address of a site that shares live data.</p>
        <div className="flex gap-2 rounded-2xl border border-white/10 bg-well p-1.5 focus-within:border-ember/50">
          <input id="wait-site" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="shop.example" autoComplete="url" className="min-w-0 flex-1 bg-transparent px-3 text-base text-ink outline-none placeholder:text-faint" />
          <button type="submit" disabled={looking || blocked || !address.trim()} className="ws-ghost px-4 py-2.5">
            {looking ? "Looking…" : "Look"}
          </button>
        </div>
        {problem === "address" ? (
          <p role="alert" className="text-sm text-warn">
            That doesn&apos;t look like a site address.
          </p>
        ) : null}
        {problem === "unavailable" ? (
          <p role="alert" className="text-sm text-warn">
            Couldn&apos;t check that site just now. Try again in a moment.
          </p>
        ) : null}
        {problem === "not_watchable" ? (
          <p role="alert" className="text-sm text-ink">
            This site doesn&apos;t publish data we can watch yet. Send its owner{" "}
            <Link href="/watchable" className="text-ember underline underline-offset-4">
              this page
            </Link>{" "}
            so they can add it in a few minutes.
          </p>
        ) : null}
      </form>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">Run a site?</p>
          <p className="text-[12.5px] text-faint">See who is waiting for what you offer.</p>
        </div>
        <Link href="/app?add=1" className="ws-ghost px-4 py-2.5">
          Add your site
        </Link>
      </div>
    </div>
  );
}
