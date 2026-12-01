"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { CTA_LABEL, STUDIO_URL, DEMO_DASHBOARD_URL, DEMO_LABEL, hero } from "@/content/site";
import { registerGsap, usePrefersReducedMotion } from "@/lib/motion";
import { loading } from "@/lib/loading";

// three.js globe loads after first paint (copy + CTA render immediately)
const HeroGlobe = dynamic(() => import("./HeroGlobe"), { ssr: false });

export default function Hero() {
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLElement>(null);
  const copy = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) return;
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      // entrance plays as the intro loader lifts
      const intro = gsap.from("[data-hero-in]", { y: 30, opacity: 0, filter: "blur(8px)", duration: 1.2, ease: "power3.out", stagger: 0.12, delay: 0.15, paused: true });
      loading.onReveal(() => intro.play());
      // copy lifts away as the visitor starts scrolling; the globe itself stays stable (handoff: locked position)
      gsap.to(copy.current, {
        yPercent: -22, opacity: 0, ease: "none",
        scrollTrigger: { trigger: root.current, start: "top top", end: "60% top", scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section ref={root} id="top" className="relative h-[100svh] min-h-[720px] overflow-hidden bg-charcoal" aria-labelledby="hero-title">
      {/* ambient light: warm haze from the globe, faint cool sky */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute left-1/2 top-[38%] h-[90vh] w-[120vw] -translate-x-1/2 rounded-[100%] bg-[radial-gradient(closest-side,rgba(233,74,35,0.16),transparent_70%)]" />
        <div className="absolute inset-x-0 top-0 h-[45%] bg-[radial-gradient(60%_80%_at_50%_0%,rgba(140,160,200,0.07),transparent_70%)]" />
      </div>

      <HeroGlobe reducedMotion={reduced} />

      {/* copy sits centred in the open space above the globe horizon */}
      <div ref={copy} className="relative z-10 mx-auto flex h-[66%] max-w-[1100px] flex-col items-center justify-center px-6 pt-14 text-center">
        <h1 id="hero-title" data-hero-in className="text-[clamp(2.6rem,5.6vw,5.4rem)] font-semibold leading-[0.98] tracking-[-0.04em]">
          <span className="text-sheen block pb-1">{hero.headline[0]}</span>
          <span className="text-sheen-vermilion block pb-2">{hero.headline[1]}</span>
        </h1>
        <p data-hero-in className="mt-7 max-w-[36rem] text-base leading-relaxed text-ivory/70 md:text-[19px]">
          {hero.body}
        </p>
        <div data-hero-in className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <a href={STUDIO_URL} className="btn-primary h-[52px] px-8 text-[15px]">
            {CTA_LABEL}
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none">
              <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </a>
          {DEMO_DASHBOARD_URL ? (
            <a href={DEMO_DASHBOARD_URL} className="text-[15px] text-ivory/75 underline-offset-4 transition-colors hover:text-ivory hover:underline">
              {DEMO_LABEL}
            </a>
          ) : null}
        </div>
      </div>

      {/* scroll cue */}
      <a
        href="#platform"
        className="group absolute bottom-7 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-3 text-ivory/60 transition-colors hover:text-ivory"
        aria-label="Scroll to the platform section"
      >
        <span className="font-mono text-[10px] uppercase tracking-[0.3em]">Scroll</span>
        <span className="relative block h-10 w-px overflow-hidden bg-ivory/15" aria-hidden>
          <span className="absolute inset-x-0 top-0 h-4 animate-[cue_2.2s_cubic-bezier(0.6,0,0.2,1)_infinite] bg-gradient-to-b from-transparent via-ivory to-transparent" />
        </span>
      </a>

      {/* soft floor so the cropped globe melts into the next section */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-b from-transparent via-charcoal/60 to-charcoal" />
    </section>
  );
}
