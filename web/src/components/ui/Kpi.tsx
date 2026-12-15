import Link from "next/link";

export type KpiItem = { label: string; value: string; detail?: string; href?: string; testId?: string };
// Counts in one panel. Each value is passed in already worked out from real records.
export default function Kpi({ items, className = "" }: { items: KpiItem[]; className?: string }) {
  return (
    <div className={`u-pn u-kpi ${className}`} style={{ ["--n" as string]: items.length }}>
      {items.map((k) => {
        const inner = (
          <>
            <div className="u-k">{k.label}</div>
            <div className="u-v" data-testid={k.testId}>{k.value}</div>
            {k.detail ? <div className="u-d">{k.detail}</div> : null}
          </>
        );
        return k.href ? (
          <Link key={k.label} href={k.href}>
            {inner}
          </Link>
        ) : (
          <div key={k.label}>{inner}</div>
        );
      })}
    </div>
  );
}
