import { footer, finalCta } from "@/content/site";

/** Branded closing region: brand + tagline, on-page navigation, optional legal/social (only when real), back to top. */
export default function Footer() {
  const year = new Date().getFullYear();
  const hasExtras = footer.legal.length > 0 || footer.social.length > 0 || footer.contact;
  return (
    <footer className="relative overflow-hidden border-t border-white/[0.06] bg-[#07090c]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-vermilion/50 to-transparent" aria-hidden />
      <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-[70vw] -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(233,74,35,0.12),transparent)]" aria-hidden />

      <div className="relative mx-auto max-w-[1280px] px-6 pb-10 pt-20 md:px-10">
        <div className="grid gap-14 md:grid-cols-[1.4fr_1fr_1fr]">
          {/* brand */}
          <div>
            <span className="flex items-center gap-3" aria-label="W3GENT">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/icon-colour-on-dark.svg" alt="" className="h-8 w-auto" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/wordmark-white.svg" alt="W3GENT" className="h-[18px] w-auto" />
            </span>
            <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.24em] text-vermilion">{footer.tagline}</p>
            <p className="mt-3 max-w-[22rem] text-[15px] leading-relaxed text-ivory/55">{footer.blurb}</p>
            <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.32em] text-ivory/40">{finalCta.tagline}</p>
          </div>

          {/* on-page navigation */}
          <nav aria-label="Footer">
            <p className="microcopy mb-5">Explore</p>
            <ul className="space-y-3">
              {footer.sections.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className="group inline-flex items-center gap-2 text-[15px] text-ivory/70 transition-colors hover:text-ivory">
                    <span className="h-px w-3 bg-ivory/25 transition-all duration-300 group-hover:w-5 group-hover:bg-vermilion" aria-hidden />
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* optional real links + back to top */}
          <div className="flex flex-col justify-between gap-10">
            {hasExtras ? (
              <div className="space-y-6">
                {footer.legal.length > 0 && (
                  <div>
                    <p className="microcopy mb-4">Legal</p>
                    <ul className="space-y-2">{footer.legal.map((l) => <li key={l.href}><a href={l.href} className="text-[15px] text-ivory/70 hover:text-ivory">{l.label}</a></li>)}</ul>
                  </div>
                )}
                {footer.social.length > 0 && (
                  <div>
                    <p className="microcopy mb-4">Follow</p>
                    <ul className="space-y-2">{footer.social.map((l) => <li key={l.href}><a href={l.href} className="text-[15px] text-ivory/70 hover:text-ivory" rel="noopener noreferrer" target="_blank">{l.label}</a></li>)}</ul>
                  </div>
                )}
                {footer.contact && <a href={`mailto:${footer.contact}`} className="text-[15px] text-ivory/70 hover:text-ivory">{footer.contact}</a>}
              </div>
            ) : (
              <div>
                <p className="microcopy mb-4">Built for</p>
                <p className="flex max-w-[16rem] items-start gap-2.5 text-[15px] leading-snug text-ivory/70">
                  <span className="badge-dot mt-2 shrink-0" aria-hidden /> Compatible agent-enabled websites
                </p>
              </div>
            )}
            <a href="#top" className="glass group inline-flex w-fit items-center gap-3 rounded-full py-2.5 pl-5 pr-2.5 text-sm text-ivory/80 transition-colors hover:text-ivory">
              Back to top
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] transition-transform duration-300 group-hover:-translate-y-0.5" aria-hidden>↑</span>
            </a>
          </div>
        </div>

        {/* giant glossy wordmark */}
        <div className="pointer-events-none relative mt-20 select-none" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/wordmark-white.svg" alt="" className="w-full opacity-[0.06]" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#07090c]" />
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-white/[0.06] pt-6 md:flex-row">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted">© {year} W3GENT. All rights reserved.</p>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ivory/35">Connect · Verify · Act</p>
        </div>
      </div>
    </footer>
  );
}
