"use client";

import { useEffect, useRef } from "react";
import { trust } from "@/content/site";
import { registerGsap, useIsDesktop, usePrefersReducedMotion } from "@/lib/motion";

/**
 * Section 04 — horizontal narrative controlled by vertical scroll (handoff p.17–22):
 * intro -> Visibility -> Authority -> Traceability. One illustrative request persists through all three.
 * Graphite surfaces, thin dividers, vermilion only for important controls/state. Conceptual UI: nothing here
 * sends, approves or executes anything. Mobile / reduced motion: the same story stacked vertically.
 */
const R = trust.request;

function Label({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">{children}</p>;
}

function RequestCard({ dim = false }: { dim?: boolean }) {
  return (
    <div data-tr-card className={`glass relative overflow-hidden rounded-3xl p-6 md:p-9 ${dim ? "opacity-40" : ""}`}>
      <span className="absolute inset-y-6 left-0 w-[3px] rounded-r bg-gradient-to-b from-[#ff8a5e] to-vermilion shadow-[0_0_14px_rgba(233,74,35,0.8)]" aria-hidden />
      <Label>Agent action request</Label>
      <h4 className="mt-3 text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">{R.title}</h4>
      <p className="mt-2 text-sm text-ivory/60">{R.summary}</p>
      <div className="mt-6 grid grid-cols-2 gap-6 border-t border-divider pt-5">
        <div><Label>Source</Label><p className="mt-1.5 text-[15px]">{R.source}</p></div>
        <div><Label>Destination</Label><p className="mt-1.5 text-[15px]">{R.destination}</p></div>
      </div>
      <div className="mt-5 flex items-end justify-between border-t border-divider pt-5">
        <div><Label>Requested operation</Label><p className="mt-1.5 text-[15px]">{R.operation}</p></div>
        <span className="text-vermilion" aria-hidden>→</span>
      </div>
    </div>
  );
}

function DecisionCard() {
  return (
    <div data-tr-card className="glass rounded-3xl p-6 md:p-9">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-vermilion">Review required</p>
      <h4 className="mt-3 text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">Allow this action?</h4>
      <p className="mt-2 text-sm text-ivory/60">The agent is waiting for your decision.</p>
      <div className="mt-6 border-t border-divider pt-5">
        <Label>Requested permission</Label>
        <p className="mt-1.5 text-[15px] font-medium">
          {R.operation} to {R.destination}
        </p>
        <p className="mt-1 text-sm text-ivory/50">No additional operations requested</p>
      </div>
      {/* illustrative controls — deliberately not interactive */}
      <div className="mt-7 grid grid-cols-2 gap-3" aria-hidden>
        <span className="flex h-12 items-center justify-center rounded-xl bg-white/[0.04] text-sm shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),inset_0_1px_0_rgba(255,255,255,0.08)]">Reject</span>
        <span className="btn-primary h-12 rounded-xl text-sm">Approve action ↗</span>
      </div>
      <p className="mt-4 text-[11px] text-ivory/40">Illustrative interface — scrolling does not authorize an action.</p>
    </div>
  );
}

const trace = [
  { k: "Request", v: "Submitted" },
  { k: "Authorization", v: "Approved" },
  { k: "Execution", v: "Provider ran" },
  { k: "Result", v: "Receipt" },
];
function TraceCard() {
  return (
    <div data-tr-card className="glass rounded-3xl p-6 md:p-9">
      <Label>Illustrative execution record</Label>
      <h4 className="mt-3 text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">The result is inspectable.</h4>
      <p className="mt-2 text-sm text-ivory/60">A transparent history of the action — not a black box.</p>
      <ol className="relative mt-8 grid grid-cols-4 gap-2">
        <span className="absolute left-[6px] right-[calc(25%-6px)] top-[6px] h-px bg-divider" aria-hidden />
        {trace.map((s) => (
          <li key={s.k} data-tr-step className="relative">
            <span className="relative block h-3 w-3 rounded-full bg-vermilion shadow-[0_0_0_4px_rgba(233,74,35,0.15),0_0_12px_rgba(233,74,35,0.8)]" aria-hidden />
            <p className="mt-3 text-[13px] font-medium md:text-sm">{s.k}</p>
            <p className="text-[12px] text-ivory/50">{s.v}</p>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex items-end justify-between border-t border-divider pt-5">
        <div>
          <Label>Result</Label>
          <p className="mt-1.5 text-[15px] font-medium">Message sent</p>
        </div>
        <span className="text-[13px] text-vermilion">View trace ↗</span>
      </div>
      <p className="mt-4 text-[11px] text-ivory/40">Example outcome shown to explain traceability.</p>
    </div>
  );
}

function Panel({ i, children }: { i: number; children: React.ReactNode }) {
  return (
    <div data-tr-panel className="relative flex w-full shrink-0 flex-col justify-center px-6 py-20 md:h-full md:w-screen md:px-[8vw] md:py-0">
      <div className="pointer-events-none absolute right-[10%] top-1/2 h-[60vh] w-[50vw] -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(233,74,35,0.10),transparent)]" aria-hidden />
      {children}
      <div className="mt-12 flex items-center justify-between md:absolute md:inset-x-[8vw] md:bottom-10 md:mt-0">
        <span className="microcopy hidden md:inline">Vertical scroll / horizontal story</span>
        <span className="microcopy">{String(i + 1).padStart(2, "0")} / 04</span>
      </div>
    </div>
  );
}

function StepHeading({ n, title, text, tag }: { n: string; title: string; text: string; tag: string }) {
  return (
    <div data-tr-head>
      <p className="text-sheen-vermilion font-semibold leading-none tracking-[-0.04em] text-[clamp(3.5rem,7vw,6rem)]">{n}</p>
      <h3 className="text-sheen mt-3 pb-1 text-[clamp(2rem,3.6vw,3.25rem)] font-semibold tracking-[-0.03em]">{title}</h3>
      <p className="mt-3 max-w-[22rem] text-base text-ivory/70">{text}</p>
      <p className="microcopy mt-6">{tag}</p>
    </div>
  );
}

export default function Trust() {
  const reduced = usePrefersReducedMotion();
  const desktop = useIsDesktop();
  const horizontal = desktop && !reduced;
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!horizontal) return;
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      const panels = gsap.utils.toArray<HTMLElement>("[data-tr-panel]");
      const travel = gsap.to(track.current, {
        x: () => -(track.current!.scrollWidth - window.innerWidth),
        ease: "none",
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: () => `+=${track.current!.scrollWidth - window.innerWidth}`,
          pin: true,
          scrub: 0.8, // eased: horizontal travel glides instead of stepping with each wheel notch
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (bar.current) bar.current.style.width = `${Math.max(6, self.progress * 100)}%`;
          },
        },
      });
      // inside each state, the information settles in as the camera arrives
      panels.slice(1).forEach((panel) => {
        gsap.from(panel.querySelectorAll("[data-tr-head], [data-tr-card], [data-tr-step]"), {
          x: 60, opacity: 0, stagger: 0.08, ease: "power2.out",
          scrollTrigger: { trigger: panel, containerAnimation: travel, start: "left 75%", end: "left 25%", scrub: true },
        });
      });
    }, section);
    return () => ctx.revert();
  }, [horizontal]);

  // stable React-owned wrapper: GSAP inserts its pin-spacer inside it (avoids removeChild errors on unmount)
  return (
    <div>
    <section ref={section} id="trust" className={`relative overflow-hidden border-t border-divider/50 bg-charcoal ${horizontal ? "h-[100svh]" : ""}`} aria-labelledby="trust-title">
      {/* subtle graphite grid backdrop */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(to_right,rgba(48,52,60,0.35)_1px,transparent_1px)] [background-size:12.5vw_100%]" aria-hidden />
      <div ref={track} className={`relative ${horizontal ? "flex h-full w-max" : "flex flex-col"}`}>
        {/* intro */}
        <Panel i={0}>
          <div className="grid items-center gap-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="eyebrow mb-6">{trust.eyebrow}</p>
              <h2 id="trust-title" className="text-[clamp(3rem,7.5vw,7rem)] font-semibold leading-[0.95] tracking-[-0.045em]">
                <span className="text-sheen block pb-1">{trust.headline[0]}</span>
                <span className="text-sheen block pb-2">{trust.headline[1]}</span>
              </h2>
              <span className="mt-7 block h-[3px] w-16 rounded-full bg-gradient-to-r from-[#ff8a5e] to-vermilion shadow-[0_0_16px_rgba(233,74,35,0.7)]" aria-hidden />
              <p className="mt-7 text-lg text-ivory/75">{trust.body}</p>
              <p className="microcopy mt-10">{trust.kicker}</p>
            </div>
            <div className="glass hidden w-full max-w-[22rem] justify-self-end rounded-3xl p-7 lg:block" aria-hidden>
              <Label>A request from the web</Label>
              <div className="mt-6 h-2 w-16 rounded bg-ivory/15" />
              <div className="mt-3 h-2 w-48 rounded bg-ivory/10" />
              <div className="mt-2 h-2 w-36 rounded bg-ivory/10" />
              <div className="mt-6 flex justify-end">
                <span className="rounded border border-divider px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">Review</span>
              </div>
            </div>
          </div>
        </Panel>

        <Panel i={1}>
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-20">
            <StepHeading {...trust.steps[0]} tag="Request + review" />
            <RequestCard />
          </div>
        </Panel>

        <Panel i={2}>
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-20">
            <StepHeading {...trust.steps[1]} tag="Request + decision" />
            <div className="relative">
              <div className="absolute -left-10 top-6 hidden w-40 lg:block" aria-hidden>
                <div className="glass rounded-2xl p-4 opacity-50">
                  <Label>Request</Label>
                  <p className="mt-2 text-sm text-ivory/70">{R.title}</p>
                </div>
              </div>
              <div className="relative lg:ml-16"><DecisionCard /></div>
            </div>
          </div>
        </Panel>

        <Panel i={3}>
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-20">
            <StepHeading {...trust.steps[2]} tag="Decision + evidence" />
            <TraceCard />
          </div>
        </Panel>
      </div>

      {horizontal && (
        <div className="pointer-events-none absolute bottom-[4.4rem] left-1/2 h-px w-40 -translate-x-1/2 bg-divider" aria-hidden>
          <div ref={bar} className="h-px bg-vermilion" style={{ width: "6%" }} />
        </div>
      )}
    </section>
    </div>
  );
}
