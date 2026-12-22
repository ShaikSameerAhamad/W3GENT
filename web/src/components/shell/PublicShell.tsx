// Plain links to the app: a full load gives it the app's own security policy, not this page's stricter one.
import { HOME } from "@/lib/app/routes.js";

// The header of a page anyone can open without a workspace.
export default function PublicShell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-charcoal text-ivory">
      <header className="flex items-center justify-between border-b border-divider px-5 py-3">
        <a href={HOME} className="flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon-colour-on-dark.svg" alt="" width={24} height={24} />
          <span className="font-semibold tracking-tight">W3GENT</span>
        </a>
        <span className="font-mono text-xs text-muted">{label}</span>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-5 py-6">{children}</main>
    </div>
  );
}
