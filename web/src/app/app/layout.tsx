import type { Metadata } from "next";
import { Inter } from "next/font/google";
import AppShell from "@/components/shell/AppShell";
import InstallSupport from "@/components/shell/InstallSupport";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "W3GENT",
  description: "W3GENT, the agentic web engine. See who uses your agentic site, and let agents work while you're away.",
};

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={inter.variable}>
      <InstallSupport>
        <AppShell>{children}</AppShell>
      </InstallSupport>
    </div>
  );
}
