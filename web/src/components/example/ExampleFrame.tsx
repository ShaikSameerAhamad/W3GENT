"use client";
// The judge's read-only example: VoltParts' real public dashboard, as W3GENT's server read it. Only
// what that dashboard publishes is shown; nothing here can change the site.
import Link from "next/link";
import type { ReactNode } from "react";
import { useSites } from "@/components/shell/useSites";
import type { ExampleSite } from "@/lib/app/example.js";
import { PageHead } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import Skeleton from "@/components/app/Skeleton";

export default function ExampleFrame({ page, children }: { page: string; children: (x: ExampleSite) => ReactNode }) {
  const { example } = useSites();
  if (example === undefined) return <Skeleton shape="rows" count={4} />;
  if (!example)
    return (
      <Empty
        action={
          <Link href="/app" className="u-b" data-size="sm">
            Go to the Dashboard
          </Link>
        }
      >
        The example isn&apos;t available right now.
      </Empty>
    );
  return (
    <div>
      <PageHead title={example.name} meta={`${page} · ${example.origin.replace(/^https?:\/\//, "")}`}>
        <span className="u-tag">Example · read-only</span>
      </PageHead>
      {children(example)}
    </div>
  );
}
