import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  title: "W3GENT — The Agentic Web. Under Your Command.",
  description:
    "Turn the capabilities of the agentic web into something extraordinary. Connect, create, and bring new possibilities to life.",
};

export const viewport: Viewport = {
  themeColor: "#0a0d11",
};

// Reading the request headers makes every page render per request, so Next can put the
// middleware's CSP nonce on its scripts (a prerendered page would carry no nonce).
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await headers();
  return (
    <html lang="en" className={`${geist.variable} ${plexMono.variable}`}>
      <head>
        {/* hero globe material maps: fetched in parallel with the JS so the globe appears sooner */}
        <link rel="preload" as="image" href="/textures/globe/marble_albedo.webp" type="image/webp" crossOrigin="anonymous" />
        <link rel="preload" as="image" href="/textures/globe/emission.webp" type="image/webp" crossOrigin="anonymous" />
        <link rel="preload" as="image" href="/textures/globe/micro_normal.webp" type="image/webp" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
