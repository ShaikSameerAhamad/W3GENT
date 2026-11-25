"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import CapabilityList from "@/components/app/CapabilityList";
import { ShareCard } from "@/components/app/ShareComposer";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability, type Share } from "@/components/app/reuse";

type SiteRef = { id: string; networkUrl: string; origin: string; networkName: string };

// Capabilities: what each imported site shares, what its provider allows to be reused, and this
// workspace's share links and embeds.
export default function CapabilitiesPage() {
  const { ask, dialog } = useConsent();
  const [sites, setSites] = useState<SiteRef[] | null>(null);
  const [caps, setCaps] = useState<Capability[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const [s, c, sh] = await Promise.all([apiJson("/api/sites"), apiJson("/api/capabilities"), apiJson("/api/shares")]);
    if (!s.ok) return setFailed(true);
    setFailed(false);
    setSites((s.data?.sites as SiteRef[]) ?? []);
    setCaps((c.data?.capabilities as Capability[]) ?? []);
    setShares((sh.data?.shares as Share[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      {dialog}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Capabilities</h1>
        <p className="max-w-2xl text-sm text-muted">
          The actions each site&apos;s bridge shares, and what its provider allows to be reused as a link or an embed. The provider decides in its own public file; W3GENT re-reads it every time a share is made or opened. Reads show the provider&apos;s live data; writes always open the provider&apos;s own window.{" "}
          <Link href="/app/docs#reuse" className="underline">
            How reuse works
          </Link>
        </p>
      </header>
      {failed ? (
        <p role="alert" className="text-sm">
          Backend unavailable. Try again in a moment.
        </p>
      ) : null}
      {sites && !sites.length ? (
        <p className="text-sm">
          No sites yet. <Link href="/app/discover" className="underline">Add a site</Link> first.
        </p>
      ) : null}
      {(sites ?? []).map((s) => (
        <CapabilityList key={s.id} site={s} caps={caps.filter((c) => c.siteId === s.id)} ask={ask} onChanged={() => void load()} />
      ))}
      <section id="shares" className="space-y-3">
        <h2 className="text-lg font-semibold">Your shares</h2>
        {shares.length ? (
          shares.map((s) => <ShareCard key={s.id} share={s} onChanged={() => void load()} />)
        ) : (
          <p className="text-sm text-muted">No shares yet.</p>
        )}
      </section>
    </div>
  );
}
