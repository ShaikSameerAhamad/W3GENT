import type { Metadata } from "next";
import Link from "next/link";
import AppNav from "@/components/app/AppNav";
import AgentPanel from "@/components/app/AgentPanel";

export const metadata: Metadata = {
  title: "W3GENT Studio",
  description: "W3GENT, the agentic web engine. Its own agents run in your browser.",
};

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-charcoal text-ivory">
      <header className="flex items-center justify-between border-b border-divider px-5 py-3">
        <Link href="/" className="flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon-colour-on-dark.svg" alt="" width={24} height={24} />
          <span className="font-semibold tracking-tight">W3GENT</span>
        </Link>
        <span className="font-mono text-xs text-muted">The Agentic Web Engine</span>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:grid-cols-[160px_minmax(0,1fr)_minmax(340px,420px)]">
        <AppNav />
        <main className="min-w-0">{children}</main>
        <AgentPanel />
      </div>
    </div>
  );
}
