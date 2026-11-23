"use client";

import { useEffect, useId, useRef, useState } from "react";
import { faq } from "@/content/site";
import { registerGsap, usePrefersReducedMotion } from "@/lib/motion";

/**
 * Section 05 — editorial two-column FAQ (handoff p.23): five questions, one open at a time,
 * smooth expansion, thin dividers, no CTA inside. Mobile: heading stacks above full-width questions.
 */
export default function Faq() {
  const [open, setOpen] = useState(0);
  const uid = useId();
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (reduced) return;
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      gsap.from("[data-faq-in]", {
        y: 24, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.07,
        scrollTrigger: { trigger: root.current, start: "top 72%" },
      });
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section ref={root} id="faq" className="border-t border-divider/50 bg-charcoal py-28 md:py-40" aria-labelledby="faq-title">
      <div className="mx-auto grid max-w-[1200px] gap-14 px-6 md:px-10 lg:grid-cols-[5fr_7fr] lg:gap-20">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <h2 id="faq-title" data-faq-in className="text-[clamp(2.25rem,3.9vw,3.75rem)] font-semibold leading-[1.03] tracking-[-0.03em]">
            <span className="text-sheen block pb-1">{faq.headline[0]}</span>
            <span className="text-sheen-muted block pb-1">{faq.headline[1]}</span>
          </h2>
          <p data-faq-in className="mt-6 text-ivory/65">{faq.body}</p>
        </div>

        <ul className="glass divide-y divide-white/[0.06] rounded-3xl px-2 md:px-4">
          {faq.items.map((item, i) => {
            const isOpen = open === i;
            const btn = `${uid}-q${i}`, panel = `${uid}-a${i}`;
            return (
              <li key={item.q} data-faq-in className={`rounded-2xl px-4 transition-colors duration-500 md:px-5 ${isOpen ? "bg-white/[0.025]" : ""}`}>
                <h3>
                  <button
                    id={btn}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panel}
                    onClick={() => setOpen(isOpen ? -1 : i)}
                    className="group flex w-full items-center justify-between gap-6 py-6 text-left text-[17px] font-medium md:text-lg"
                  >
                    <span className="transition-colors group-hover:text-ivory">{item.q}</span>
                    <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${isOpen ? "bg-vermilion/15" : "bg-white/[0.04]"}`} aria-hidden><span className="relative h-4 w-4">
                      <span className="absolute left-0 top-1/2 h-[1.5px] w-4 -translate-y-1/2 bg-vermilion" />
                      <span className={`absolute left-1/2 top-0 h-4 w-[1.5px] -translate-x-1/2 bg-vermilion transition-transform duration-300 ${isOpen ? "scale-y-0" : "scale-y-100"}`} />
                    </span></span>
                  </button>
                </h3>
                <div
                  id={panel}
                  role="region"
                  aria-labelledby={btn}
                  className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                >
                  <div className="overflow-hidden">
                    <p className="max-w-[38rem] pb-6 pr-10 text-[15px] leading-relaxed text-ivory/65">{item.a}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
