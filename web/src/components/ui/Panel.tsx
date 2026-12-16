import Link from "next/link";
import type { ReactNode } from "react";

export function Panel({ children, className = "", as: As = "div", ...rest }: { children: ReactNode; className?: string; as?: "div" | "section" | "ul" } & Record<string, unknown>) {
  return (
    <As {...rest} className={`u-pn ${className}`}>
      {children}
    </As>
  );
}

// A list inside a panel, rows split by hairlines.
export function Rows({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div role={label ? "list" : undefined} aria-label={label} className={`u-pn u-rows ${className}`}>
      {children}
    </div>
  );
}

type RowProps = { lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; href?: string; onClick?: () => void; className?: string; testId?: string };
export function Row({ lead, title, sub, end, href, onClick, className = "", testId }: RowProps) {
  const body = (
    <>
      {lead}
      <div className="min-w-0 flex-1">
        <div className="u-t truncate">{title}</div>
        {sub ? <div className="u-sub truncate">{sub}</div> : null}
      </div>
      {end ? <div className="u-end">{end}</div> : null}
    </>
  );
  if (href)
    return (
      <Link href={href} className={`u-r ${className}`} data-testid={testId}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={`u-r w-full text-left ${className}`} data-testid={testId}>
        {body}
      </button>
    );
  return (
    <div className={`u-r ${className}`} data-testid={testId}>
      {body}
    </div>
  );
}

export function SectionHead({ title, count, children }: { title: ReactNode; count?: ReactNode; children?: ReactNode }) {
  return (
    <div className="u-sh">
      <h2 className="u-h2">
        {title}
        {count !== undefined ? <span className="ml-1.5 font-medium text-faint">{count}</span> : null}
      </h2>
      {children}
    </div>
  );
}

export function PageHead({ title, meta, children }: { title: ReactNode; meta?: ReactNode; children?: ReactNode }) {
  return (
    <div className="u-ph">
      <div>
        <h1 className="u-h1">{title}</h1>
        {meta ? <div className="u-meta">{meta}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}
