"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useSites } from "@/components/shell/useSites";
import { frontDoor } from "@/lib/app/front-door.js";
import Onboarding from "@/components/onboarding/Onboarding";
import Skeleton from "@/components/app/Skeleton";

// /app is the front door: your verified site, else your Inbox (watches or receipts), else a site you follow, else
// onboarding. "Add a site" (?add=1) always shows onboarding.
function FrontDoor() {
  const router = useRouter();
  const params = useSearchParams();
  const { sites, lastSiteId } = useSites();
  const [hasWatches, setHasWatches] = useState<boolean | null>(null);
  const [hasReceipts, setHasReceipts] = useState<boolean | null>(null);
  const adding = params.get("add") === "1";
  useEffect(() => {
    fetch("/api/watches", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setHasWatches(Array.isArray(d?.watches) && d.watches.length > 0))
      .catch(() => setHasWatches(false));
    fetch("/api/receipts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setHasReceipts(Array.isArray(d?.receipts) && d.receipts.length > 0))
      .catch(() => setHasReceipts(false));
  }, []);
  const door = sites && hasWatches !== null && hasReceipts !== null ? frontDoor({ sites, lastSiteId, hasWatches, hasReceipts }) : null;
  const target = door?.kind === "site" ? `/app/s/${door.siteId}` : door?.kind === "inbox" ? "/app/inbox" : null;
  useEffect(() => {
    if (!adding && target) router.replace(target);
  }, [adding, target, router]);

  if (adding || door?.kind === "onboarding") return <Onboarding />;
  return (
    <div className="ws-panel mx-auto mt-6 max-w-2xl p-6">
      <Skeleton lines={4} />
    </div>
  );
}

export default function AppHome() {
  return (
    <Suspense fallback={null}>
      <FrontDoor />
    </Suspense>
  );
}
