"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSites } from "@/components/shell/useSites";
import Skeleton from "@/components/app/Skeleton";

// A page that moved into the site area: it sends old links to the same place for the last opened
// site (keeping any #section), or to `fallback` when there is no site yet.
export default function MovedTo({ section, fallback }: { section: string; fallback: string }) {
  const router = useRouter();
  const { sites, lastSiteId } = useSites();
  useEffect(() => {
    if (!sites) return;
    const id = sites.some((s) => s.id === lastSiteId) ? lastSiteId : sites[0]?.id;
    const hash = typeof location !== "undefined" ? location.hash : "";
    router.replace(id ? `/app/s/${id}/${section}${hash}` : fallback);
  }, [sites, lastSiteId, section, fallback, router]);
  return <Skeleton lines={3} className="mt-6" />;
}
