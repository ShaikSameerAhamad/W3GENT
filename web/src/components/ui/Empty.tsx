import type { ReactNode } from "react";
import { Button } from "./Button";

// What a section says when it has nothing yet: one plain sentence, and at most one way forward.
export function Empty({ children, action, testId }: { children: ReactNode; action?: ReactNode; testId?: string }) {
  return (
    <div className="u-pn u-empty flex flex-wrap items-center gap-3" data-testid={testId}>
      <span className="flex-1">{children}</span>
      {action}
    </div>
  );
}

// A section that couldn't load: says what failed and offers Retry. Never shows a stale or made-up value.
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="u-pn u-err u-empty flex flex-wrap items-center gap-3" data-testid="load-error">
      <span className="flex-1">Couldn&apos;t reach {what}. Check your connection and try again.</span>
      <Button size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
