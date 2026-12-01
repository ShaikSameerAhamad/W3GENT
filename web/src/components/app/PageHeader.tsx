import HelpLink from "@/components/app/HelpLink";

// The header every workspace page outside a site shares: a title, one line of intro, an optional
// "?" to the matching Docs section and room for the page's own action.
export default function PageHeader({ title, intro, help, children }: { title: string; intro?: string; help?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end gap-3 px-1 pt-1">
      <div className="min-w-0 flex-1 basis-72">
        <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-ink">
          {title} {help ? <HelpLink anchor={help} /> : null}
        </h1>
        {intro ? <p className="mt-0.5 max-w-2xl text-[13px] leading-relaxed text-dim">{intro}</p> : null}
      </div>
      {children}
    </header>
  );
}
