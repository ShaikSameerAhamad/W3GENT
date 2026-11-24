"use client";

import { useEffect, useRef } from "react";
import { CTA_LABEL, STUDIO_URL, finalCta } from "@/content/site";
import { registerGsap, usePrefersReducedMotion } from "@/lib/motion";

/** Section 06 — one-button final CTA (handoff p.25): a single glossy stage, one action. */
export default function FinalCta() {
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (reduced) return;
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      gsap.from("[data-cta-panel]", { y: 60, opacity: 0, scale: 0.97, duration: 1.1, ease: "power3.out", scrollTrigger: { trigger: root.current, start: "top 75%" } });
      gsap.from("[data-cta-in]", {
        y: 26, opacity: 0, filter: "blur(6px)", duration: 1, ease: "power3.out", stagger: 0.1,
        scrollTrigger: { trigger: root.current, start: "top 65%" },
      });
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section ref={root} id="launch" className="relative bg-charcoal px-4 py-24 md:px-10 md:py-32" aria-labelledby="cta-title">
      <div data-cta-panel className="glass relative mx-auto max-w-[1280px] overflow-hidden rounded-[36px] px-6 py-24 md:py-32">
        {/* horizon: a glowing arc rising from the bottom edge */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute left-1/2 top-[78%] aspect-square w-[140%] -translate-x-1/2 rounded-full border border-vermilion/30 shadow-[0_-30px_120px_-20px_rgba(233,74,35,0.55),inset_0_30px_80px_-30px_rgba(233,74,35,0.35)]" />
          <div className="absolute left-1/2 top-[84%] aspect-square w-[150%] -translate-x-1/2 rounded-full border border-ivory/[0.06]" />
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(60%_80%_at_50%_100%,rgba(233,74,35,0.28),transparent_70%)]" />
          <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(255,245,228,0.09)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(60%_60%_at_50%_40%,#000,transparent)]" />
        </div>
        <div className="relative mx-auto flex max-w-[1000px] flex-col items-center text-center">
          <h2 id="cta-title" data-cta-in className="text-[clamp(2.6rem,6vw,5.6rem)] font-semibold leading-[1] tracking-[-0.04em]">
            <span className="text-sheen pb-2">{finalCta.headline}</span>
          </h2>
          <p data-cta-in className="mt-6 text-lg text-ivory/65 md:text-xl">{finalCta.body}</p>
          <div data-cta-in className="mt-11">
            <a href={STUDIO_URL} className="btn-primary h-[58px] px-10 text-base">
              {CTA_LABEL}
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none">
                <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </a>
          </div>
          <p data-cta-in className="mt-10 font-mono text-xs uppercase tracking-[0.36em] text-ivory/55">{finalCta.tagline}</p>
        </div>
      </div>
    </section>
  );
}
