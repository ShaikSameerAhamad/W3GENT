"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiJson } from "@/components/app/reuse";

// Health says when the site's network file changed after the owner's kit was made (design §10).
export default function KitDrift({ siteId }: { siteId: string }) {
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    void apiJson(`/api/sites/${siteId}/kit`).then((r) => setChanged(Boolean(r.ok && r.data?.changed)));
  }, [siteId]);
  if (!changed) return null;
  return (
    <div className="ws-panel flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
      <span className="size-2.5 rounded-full bg-warn" aria-hidden="true" />
      <span className="flex-1 text-ink">Your actions changed since you made the kit</span>
      <Link href={`/app/s/${siteId}/actions#kit`} className="ws-ghost">
        Make it again
      </Link>
    </div>
  );
}
