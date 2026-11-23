"use client";

import { useEffect, useRef } from "react";
import { platform } from "@/content/site";
import { registerGsap, usePrefersReducedMotion } from "@/lib/motion";

/**
 * Section 02 — one large editorial product composition (handoff p.07):
 * capabilities across websites  ->  W3GENT  ->  an experience built on your terms.
 * Illustrative only (generic example domains), glass surfaces, flowing connections. No three-card layout,
 * no repetition of the four Superpowers.
 */

// design coordinates of the desktop composition (container keeps this aspect ratio)
const W = 1200, H = 600;
const CHIP = { x: 36, w: 300, h: 78, ys: [108, 226, 344, 462] };
const HUB = { x: 600, y: 300, r: 92 };
const WIN = { x: 846, y: 96, w: 318, h: 408 };
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function Orb({ size = 184 }: { size?: number }) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      {/* outer rings */}
      <div className="absolute -inset-10 rounded-full border border-ivory/[0.06]" />
      <div className="absolute -inset-5 animate-[spin_26s_linear_infinite] rounded-full border border-dashed border-vermilion/25" />
      {/* glow */}
      <div className="absolute -inset-16 rounded-full bg-[radial-gradient(closest-side,rgba(233,74,35,0.35),transparent)] blur-xl" />
      {/* glossy body */}
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background:
            "radial-gradient(120% 120% at 30% 20%, #3a2a24 0%, #1a1412 35%, #0d0b0b 70%), #0d0b0b",
          boxShadow:
            "inset 0 2px 1px rgba(255,255,255,0.18), inset 0 -18px 40px rgba(233,74,35,0.35), inset 0 0 0 1px rgba(255,180,140,0.18), 0 30px 80px -20px rgba(233,74,35,0.55)",
        }}
      />
      {/* specular sweep (soft, broad) */}
      <div className="absolute inset-[6%] rounded-full bg-[radial-gradient(60%_40%_at_35%_18%,rgba(255,255,255,0.28),transparent_70%)]" />
      {/* inner ember ring */}
      <div className="absolute inset-[14%] rounded-full bg-[conic-gradient(from_210deg,rgba(233,74,35,0),rgba(233,74,35,0.55),rgba(255,180,120,0.2),rgba(233,74,35,0))] opacity-70 blur-[2px] animate-[spin_9s_linear_infinite]" />
      <div className="absolute inset-[18%] rounded-full bg-[#0f0c0b] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/icon-colour-on-dark.svg" alt="W3GENT" className="absolute left-1/2 top-1/2 w-[42%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_18px_rgba(233,74,35,0.55)]" />
    </div>
  );
}

function SourceChip({ s }: { s: (typeof platform.sources)[number] }) {
  return (
    <div className="glass flex h-full items-center gap-4 rounded-2xl px-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(160deg,#2a2f38,#14181e)] text-sm font-semibold text-ivory shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
        {s.mono}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-ivory">{s.domain}</span>
        <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-muted">{s.tag}</span>
      </span>
      <span className="h-2 w-2 rounded-full bg-vermilion shadow-[0_0_10px_rgba(233,74,35,0.9)]" aria-hidden />
    </div>
  );
}

function ExperienceWindow() {
  const e = platform.experience;
  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-[22px]">
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/80" />
        <span className="ml-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">{e.title}</span>
      </div>
      <ul className="flex flex-1 flex-col justify-center gap-2.5 p-4">
        {e.rows.map((r, i) => (
          <li key={r.label} data-pl-row className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-vermilion/15 font-mono text-[10px] text-vermilion">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] text-ivory">{r.label}</span>
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted">via {r.via}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t border-white/[0.06] px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.2em] text-ivory/35">Illustrative composition</p>
    </div>
  );
}

export default function Platform() {
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (reduced) return;
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      gsap.from("[data-pl-copy]", {
        y: 34, opacity: 0, filter: "blur(6px)", duration: 1, ease: "power3.out", stagger: 0.1,
        scrollTrigger: { trigger: root.current, start: "top 72%" },
      });
      const tl = gsap.timeline({ scrollTrigger: { trigger: "[data-pl-canvas]", start: "top 72%" } });
      tl.from("[data-pl-canvas]", { y: 60, opacity: 0, scale: 0.97, duration: 1.1, ease: "power3.out" })
        .from("[data-pl-chip]", { x: -40, opacity: 0, duration: 0.7, ease: "power3.out", stagger: 0.09 }, "-=0.6")
        .fromTo("[data-pl-path]", { strokeDashoffset: 420 }, { strokeDashoffset: 0, duration: 1, ease: "power2.inOut", stagger: 0.06 }, "-=0.5")
        .from("[data-pl-hub]", { scale: 0.7, opacity: 0, duration: 0.9, ease: "back.out(1.5)" }, "-=0.9")
        .from("[data-pl-win]", { x: 40, opacity: 0, duration: 0.8, ease: "power3.out" }, "-=0.5")
        .from("[data-pl-row]", { y: 10, opacity: 0, duration: 0.45, stagger: 0.08 }, "-=0.4")
        .from("[data-pl-step]", { y: 16, opacity: 0, duration: 0.6, stagger: 0.1 }, "-=0.5");
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  const paths = CHIP.ys.map((y) => {
    const sx = CHIP.x + CHIP.w, sy = y + CHIP.h / 2, ex = HUB.x - HUB.r - 4, ey = HUB.y + (y + CHIP.h / 2 - HUB.y) * 0.18;
    return `M${sx},${sy} C${sx + 120},${sy} ${ex - 110},${ey} ${ex},${ey}`;
  });
  const out = [-1, 1].map((d) => {
    const sx = HUB.x + HUB.r + 4, sy = HUB.y + d * 14, ex = WIN.x, ey = HUB.y + d * 70;
    return `M${sx},${sy} C${sx + 70},${sy} ${ex - 70},${ey} ${ex},${ey}`;
  });

  return (
    <section ref={root} id="platform" className="relative overflow-hidden bg-charcoal py-28 md:py-36" aria-labelledby="platform-title">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute left-1/2 top-[55%] h-[70vh] w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(233,74,35,0.09),transparent)]" />
        <div className="absolute inset-0 opacity-[0.5] [background-image:radial-gradient(rgba(255,245,228,0.08)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(70%_60%_at_50%_55%,#000,transparent)]" />
      </div>

      <div className="relative mx-auto max-w-[1280px] px-6 md:px-10">
        {/* header */}
        <div className="mx-auto max-w-[760px] text-center">
          <h2 id="platform-title" data-pl-copy className="text-[clamp(2.3rem,4.6vw,4.4rem)] font-semibold leading-[1.02] tracking-[-0.035em]">
            <span className="text-sheen block pb-1">{platform.headline[0]}</span>
            <span className="text-sheen-muted block pb-1">{platform.headline[1]}</span>
          </h2>
          <p data-pl-copy className="mx-auto mt-6 max-w-[34rem] text-base leading-relaxed text-ivory/65 md:text-lg">{platform.body}</p>
        </div>

        {/* composition — desktop */}
        <figure
          data-pl-canvas
          className="glass relative mx-auto mt-16 hidden overflow-hidden rounded-[32px] lg:block"
          style={{ aspectRatio: `${W} / ${H}` }}
          aria-label="Illustration: capabilities from websites connect through W3GENT into an experience you control"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_50%,rgba(233,74,35,0.12),transparent_70%)]" aria-hidden />
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <linearGradient id="pl-in" x1="0" x2="1">
                <stop offset="0%" stopColor="#fff5e4" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#e94a23" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="pl-out" x1="0" x2="1">
                <stop offset="0%" stopColor="#e94a23" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#fff5e4" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            {paths.map((d, i) => (
              <g key={i}>
                <path data-pl-path d={d} fill="none" stroke="url(#pl-in)" strokeWidth="1.4" strokeDasharray="420" />
                {!reduced && <path d={d} fill="none" stroke="#ffb490" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="6 420" className="animate-[flow_3.2s_linear_infinite]" style={{ animationDelay: `${i * 0.5}s` }} />}
              </g>
            ))}
            {out.map((d, i) => (
              <g key={`o${i}`}>
                <path data-pl-path d={d} fill="none" stroke="url(#pl-out)" strokeWidth="1.4" strokeDasharray="420" />
                {!reduced && <path d={d} fill="none" stroke="#ffb490" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="6 420" className="animate-[flow_2.6s_linear_infinite]" style={{ animationDelay: `${1 + i * 0.6}s` }} />}
              </g>
            ))}
          </svg>

          {/* column labels */}
          <p className="microcopy absolute" style={{ left: pct(CHIP.x, W), top: pct(58, H) }}>Across the web</p>
          <p className="microcopy absolute" style={{ left: pct(WIN.x, W), top: pct(58, H) }}>On your terms</p>

          {platform.sources.map((s, i) => (
            <div key={s.domain} data-pl-chip className="absolute" style={{ left: pct(CHIP.x, W), top: pct(CHIP.ys[i], H), width: pct(CHIP.w, W), height: pct(CHIP.h, H) }}>
              <SourceChip s={s} />
            </div>
          ))}

          <div data-pl-hub className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: pct(HUB.x, W), top: pct(HUB.y, H) }}>
            <Orb />
          </div>

          <div data-pl-win className="absolute" style={{ left: pct(WIN.x, W), top: pct(WIN.y, H), width: pct(WIN.w, W), height: pct(WIN.h, H) }}>
            <ExperienceWindow />
          </div>
        </figure>

        {/* composition — mobile / tablet */}
        <figure className="relative mx-auto mt-14 max-w-[520px] lg:hidden" aria-label="Illustration: capabilities from websites connect through W3GENT into an experience you control">
          <p className="microcopy mb-3">Across the web</p>
          <div className="grid grid-cols-2 gap-3">
            {platform.sources.map((s) => (
              <div key={s.domain} className="h-[70px]"><SourceChip s={s} /></div>
            ))}
          </div>
          <div className="relative my-10 flex justify-center">
            <span className="absolute inset-y-[-2.5rem] left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-vermilion/70 to-transparent" aria-hidden />
            <Orb size={140} />
          </div>
          <p className="microcopy mb-3">On your terms</p>
          <div className="h-[380px]"><ExperienceWindow /></div>
        </figure>

        {/* the three verbs of the approved line, as an editorial strip */}
        <ol className="mx-auto mt-14 grid max-w-[1000px] gap-8 border-t border-white/[0.07] pt-10 md:grid-cols-3 md:gap-0">
          {platform.nodes.map((n, i) => (
            <li key={n.id} data-pl-step className={`md:px-8 ${i > 0 ? "md:border-l md:border-white/[0.07]" : ""}`}>
              <span className="font-mono text-[11px] tracking-[0.2em] text-vermilion">0{i + 1}</span>
              <p className="mt-3 text-xl font-semibold tracking-[-0.02em] text-ivory">{n.label}</p>
              <p className="mt-1 text-[15px] text-ivory/55">{n.detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
