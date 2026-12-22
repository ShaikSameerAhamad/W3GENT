import type { Metadata } from "next";
import { headers } from "next/headers";
import EmbedView from "@/components/embed/EmbedView";
import WidgetView from "@/components/embed/WidgetView";
import { EMBED_HEADER, decodeView, type EmbedView as View } from "@/server/embed-headers.js";

export const metadata: Metadata = { title: "Capability on W3GENT", robots: { index: false, follow: false } };

// A shared capability, full-page or framed on a host page. The middleware already asked the
// Worker for the share's live view (re-reading the provider's declaration) and set
// frame-ancestors from it; it hands the view over in a request header only it can set.
// This page never touches a workspace: a framed viewer has none.
export default async function EmbedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view: View = decodeView((await headers()).get(EMBED_HEADER)) ?? { status: "unavailable" };
  return (
    <main className="min-h-screen bg-charcoal">
      {view.kind === "widget" ? <WidgetView view={view} token={token} /> : <EmbedView view={view} token={token} />}
    </main>
  );
}
