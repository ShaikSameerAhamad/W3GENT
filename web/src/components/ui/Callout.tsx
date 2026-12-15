import type { ReactNode } from "react";
export default function Callout({ children, className = "", testId }: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <div role="status" data-testid={testId} className={`u-callout flex flex-wrap items-center gap-3 px-4 py-3.5 ${className}`}>
      {children}
    </div>
  );
}
