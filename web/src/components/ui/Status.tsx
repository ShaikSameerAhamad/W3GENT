// A status is a dot and a word, never colour alone.
export type Tone = "ok" | "need" | "warn" | "bad" | "wait" | "idle";
export default function Status({ tone, children, className = "" }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={`u-st ${className}`} data-tone={tone === "idle" ? undefined : tone}>
      {children}
    </span>
  );
}
