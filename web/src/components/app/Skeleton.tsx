// A loading placeholder: shimmering lines (or a block) shaped like what will arrive.
export default function Skeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div data-testid="skeleton" role="status" aria-label="Loading" className={`space-y-2.5 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="ws-skeleton h-3.5" style={{ width: `${i === lines - 1 && lines > 1 ? 60 : 100}%` }} />
      ))}
    </div>
  );
}
