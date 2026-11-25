"use client";
import { useCallback, useEffect, useState } from "react";
import { ShareCard } from "@/components/app/ShareComposer";
import { apiJson, type Share } from "@/components/app/reuse";

// For a site this workspace verified: every share of its capabilities, made by anyone, with
// counts, Pause and Revoke. Verification adds management; it never overrides the declaration.
export default function SiteSharesPanel({ siteId }: { siteId: string }) {
  const [shares, setShares] = useState<Share[] | null>(null);
  const load = useCallback(async () => {
    const r = await apiJson(`/api/sites/${siteId}/site-shares`);
    setShares(r.ok ? ((r.data?.shares as Share[]) ?? []) : null);
  }, [siteId]);
  useEffect(() => {
    void load();
  }, [load]);
  if (shares === null) return null;
  return (
    <section data-testid="site-shares" className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
      <h2 className="font-semibold">Shares of this site&apos;s capabilities</h2>
      <p className="text-muted">You verified that you run this site, so you can pause or revoke any share of it, whoever made it. Links stay with their makers.</p>
      {shares.length ? (
        shares.map((s) => <ShareCard key={s.id} share={s} preview={false} onChanged={(n) => setShares(shares.map((x) => (x.id === n.id ? { ...n, token: undefined } : x)))} />)
      ) : (
        <p className="text-muted">No one has shared this site&apos;s capabilities on W3GENT.</p>
      )}
    </section>
  );
}
