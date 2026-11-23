"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Only sections that work today. Discover, Sites, Capabilities and Watches join when they are built.
const ITEMS = [
  { href: "/app", label: "Overview" },
  { href: "/app/activity", label: "Activity" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/docs", label: "Docs" },
];

export default function AppNav() {
  const path = usePathname();
  return (
    <nav aria-label="W3GENT" className="flex flex-wrap gap-1 lg:flex-col">
      {ITEMS.map((item) => {
        const current = path === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-md px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-vermilion ${
              current ? "bg-surface text-ivory" : "text-muted hover:text-ivory"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
