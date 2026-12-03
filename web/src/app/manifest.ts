import type { MetadataRoute } from "next";

// W3GENT as an installable web app (design 7.15): it opens on the Inbox.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app/inbox",
    name: "W3GENT",
    short_name: "W3GENT",
    description: "Your agents for the open agentic web: watches, alerts and receipts.",
    start_url: "/app/inbox",
    scope: "/",
    display: "standalone",
    background_color: "#0a0d11",
    theme_color: "#0a0d11",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
