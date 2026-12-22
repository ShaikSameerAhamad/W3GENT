"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { SiteProvider, useSite } from "@/components/site/SiteProvider";

function Gate({ children }: { children: React.ReactNode }) {
  const { detail } = useSite();
  if (detail === "missing")
    return (
      <div className="ws-panel mx-auto mt-10 max-w-md space-y-3 p-6 text-center">
        <h1 className="text-lg font-semibold">This site isn&apos;t in your workspace</h1>
        <p className="text-sm text-dim">It may have been removed, or it was added in another browser.</p>
        <Link href="/app/add-site" className="ws-btn">
          Add a site
        </Link>
      </div>
    );
  if (detail === "error")
    return (
      <div role="alert" className="ws-panel mx-auto mt-10 max-w-md p-6 text-center text-sm text-dim">
        This site couldn&apos;t be loaded right now. Try again in a moment.
      </div>
    );
  return <>{children}</>;
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const { siteId } = useParams<{ siteId: string }>();
  return (
    <SiteProvider id={siteId}>
      <Gate>{children}</Gate>
    </SiteProvider>
  );
}
