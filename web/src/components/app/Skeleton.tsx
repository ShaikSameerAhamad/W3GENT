// A loading placeholder shaped like what will arrive: lines, rows of a list, count tiles or a chart.
// It holds its place so nothing jumps when the real content replaces it.
type Shape = "lines" | "rows" | "tiles" | "chart";
export default function Skeleton({ lines = 3, className = "", shape = "lines", count }: { lines?: number; className?: string; shape?: Shape; count?: number }) {
  const label = { role: "status", "aria-label": "Loading", "data-testid": "skeleton" } as const;
  if (shape === "rows")
    return (
      <div {...label} className={`u-pn u-rows ${className}`}>
        {Array.from({ length: count ?? 3 }, (_, i) => (
          <div key={i} className="u-r">
            <div className="u-skel size-5 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="u-skel h-3 w-2/5" />
              <div className="u-skel h-2.5 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    );
  if (shape === "tiles")
    return (
      <div {...label} className={`u-pn u-kpi ${className}`} style={{ ["--n" as string]: count ?? 4 }}>
        {Array.from({ length: count ?? 4 }, (_, i) => (
          <div key={i} className="space-y-2.5">
            <div className="u-skel h-3 w-1/2" />
            <div className="u-skel h-7 w-1/3" />
            <div className="u-skel h-2.5 w-2/3" />
          </div>
        ))}
      </div>
    );
  if (shape === "chart")
    return (
      <div {...label} className={`u-pn u-pad ${className}`}>
        <div className="u-skel h-[120px] w-full" />
      </div>
    );
  return (
    <div {...label} className={`space-y-2.5 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="ws-skeleton h-3.5" style={{ width: `${i === lines - 1 && lines > 1 ? 60 : 100}%` }} />
      ))}
    </div>
  );
}
